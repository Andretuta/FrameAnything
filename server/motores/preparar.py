"""Instalador local dos motores opcionais. As únicas entradas são o catálogo do app e a ação da tela."""
import base64
import concurrent.futures
from contextlib import contextmanager
import errno
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile

PASTA = Path(__file__).resolve().parent
sys.path.insert(0, str(PASTA / "cinetic"))
import isolamento
CATALOGO = json.loads((PASTA / "opcionais.json").read_text("utf8"))
NPM = json.loads((PASTA / "hyperframes.lock.json").read_text("utf8"))
MIB = 1024 * 1024


class Falha(Exception):
    pass


def conferir(ok, motivo="integridade"):
    if not ok:
        raise Falha(motivo)


def arquivos(motor, so):
    item = CATALOGO[motor]
    if motor == "raea":
        v = item["versao"]
        nome = "windows-x86_64.zip" if so == "win32" else "linux-x86_64.tar.gz"
        url = f"https://github.com/shinyobjectz/raea/releases/download/v{v}/raea-{v}-{nome}"
        yield "", url, bytes.fromhex(item[so]["sha256"]), item[so]["bytes"]
        return
    for pasta, (versao, sha, *alvo) in NPM.items():
        if alvo and so not in alvo:
            continue
        nome = pasta.split("node_modules/")[-1]
        url = f"https://registry.npmjs.org/{nome}/-/{nome.split('/')[-1]}-{versao}.tgz"
        yield "node_modules/" + pasta, url, base64.b64decode(sha, validate=True), 0


class Redirecionar(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        destino = urllib.parse.urlsplit(newurl)
        conferir(destino.scheme == "https" and destino.netloc in {
            "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"})
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def baixar(origem, destino, limite, progresso=None):
    """Continua `destino` com HTTP Range conferido; qualquer resposta inexata recomeça do zero.
    O arquivo só é aberto como pacote depois da verificação do conteúdo inteiro."""
    for _ in range(2):
        inicio = destino.stat().st_size if destino.exists() else 0
        cabecalhos = {"User-Agent": "FrameAnything-Engines"}
        if 0 < inicio < limite:
            cabecalhos["Range"] = f"bytes={inicio}-"
        else:
            inicio = 0
        try:
            resposta = urllib.request.build_opener(Redirecionar).open(
                urllib.request.Request(origem, headers=cabecalhos), timeout=45)
        except urllib.error.HTTPError as e:
            if e.code != 416 or not inicio:
                raise
            destino.unlink()
            continue
        with resposta:
            faixa = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", resposta.headers.get("Content-Range") or "")
            if resposta.status == 200:
                # Sem faixa pedida ou ignorada pelo servidor: chega o arquivo inteiro.
                inicio, total = 0, int(resposta.headers.get("Content-Length") or 0) or None
            elif (resposta.status == 206 and inicio and faixa and int(faixa[1]) == inicio
                  and int(faixa[2]) + 1 == int(faixa[3]) <= limite):
                total = int(faixa[3])
            else:
                resposta.close()
                destino.unlink(missing_ok=True)
                conferir(inicio)  # 206 sem faixa pedida ou status inesperado.
                continue
            restante = limite - inicio
            ultimo = -1
            with abrir_cache(destino, inicio) as f:
                conferir(f.tell() == inicio)
                while bloco := resposta.read(MIB):
                    restante -= len(bloco)
                    conferir(restante >= 0)
                    f.write(bloco)
                    if progresso:
                        porcento = min(99, (limite-restante)*100 // limite)
                        if porcento != ultimo:
                            progresso(porcento)
                            ultimo = porcento
            recebido = destino.stat().st_size
            if total and recebido < total:
                raise ConnectionError("download interrompido")  # O trecho fica para a próxima tentativa.
            conferir(total is None or recebido == total)
            return
    raise Falha("integridade")


def abrir_cache(arquivo, anexar):
    # Nunca segue atalhos nem escreve num arquivo com outro nome apontando para ele.
    conferir(not arquivo.is_symlink())
    modo = os.O_WRONLY | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    fd = os.open(arquivo, modo | (os.O_APPEND if anexar else 0), 0o600)
    info = os.fstat(fd)
    if not (stat.S_ISREG(info.st_mode) and info.st_nlink == 1):
        os.close(fd)
        raise Falha("integridade")
    # Truncar só depois de comprovar que o descritor é exclusivo do cache.
    arquivo = os.fdopen(fd, "ab" if anexar else "wb")
    if not anexar:
        try:
            arquivo.truncate(0)
        except OSError:
            arquivo.close()
            raise
    return arquivo


def remover(p):
    """Apaga uma entrada sem seguir links: o alvo de um atalho nunca é tocado."""
    if p.is_symlink() or p.is_junction():
        try:
            p.unlink()
        except OSError:
            os.rmdir(p)
    elif p.is_dir():
        shutil.rmtree(p)
    elif p.exists():
        p.unlink()


def cache(pasta, alvos):
    """Pasta persistente de downloads. Só fica o que pertence aos alvos atuais e cabe no limite."""
    pasta_cache = pasta / ".baixados"
    if pasta_cache.is_symlink() or pasta_cache.is_junction() or (pasta_cache.exists() and not pasta_cache.is_dir()):
        remover(pasta_cache)
    pasta_cache.mkdir(mode=0o700, exist_ok=True)
    confirmar_pasta(pasta_cache)
    limites = {}
    for local, _, esperado, tamanho in alvos:
        nome = hashlib.sha256(local.encode() + esperado).hexdigest()
        limites[nome] = limites[nome + ".parte"] = tamanho or 64 * MIB
    ocupado = 0
    for entrada in pasta_cache.iterdir():
        info = entrada.lstat()
        if (entrada.name in limites and stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                and info.st_size <= limites[entrada.name]):
            ocupado += info.st_size
        else:
            remover(entrada)
    return pasta_cache, ocupado


def digest(arquivo, algoritmo="sha256"):
    with arquivo.open("rb") as f:
        return hashlib.file_digest(f, algoritmo).digest()


def saida(base, nome, pacote):
    prefixo = "package/" if pacote else "raea/"
    conferir(nome.startswith(prefixo))
    partes = nome[len(prefixo):].split("/")
    for p in partes:
        conferir(p and not p.endswith((" ", ".")) and not re.search(r'[\\:\x00-\x1f]', p)
                 and not re.fullmatch(r'(?i)(?:con|aux|nul|prn|com\d|lpt\d)(?:\..*)?', p))
    return base.joinpath(*partes)


def extrair(arquivo, base, pacote, zipado):
    saldo = 256 * MIB if pacote else 1200 * MIB

    def copiar(caminho, tamanho, modo, abrir):
        nonlocal saldo
        conferir(0 <= tamanho <= saldo)
        saldo -= tamanho
        f = saida(base, caminho, pacote)
        f.parent.mkdir(parents=True, exist_ok=True)
        with abrir() as leitura, f.open("xb") as gravar:
            shutil.copyfileobj(leitura, gravar, MIB)
        if os.name == "posix" and modo & 0o111:
            f.chmod(0o755)

    if zipado:
        with zipfile.ZipFile(arquivo) as z:
            for m in z.infolist():
                conferir(not stat.S_ISLNK(m.external_attr >> 16))
                if not m.is_dir():
                    copiar(m.filename, m.file_size, 0, lambda: z.open(m))
    else:
        with tarfile.open(arquivo, "r:gz") as t:
            for m in t:
                if m.isdir():
                    continue
                # O SDK Linux inclui dois atalhos npm. O verificador não os utiliza.
                if not pacote and m.issym() and m.name in {
                    "raea/share/raea/sdk/react/js/node_modules/.bin/" + n for n in ("acorn", "bevy-react")
                }:
                    continue
                conferir(m.isfile())
                copiar(m.name, m.size, m.mode, lambda: t.extractfile(m))


def arvore(pasta):
    """Confere todos os nomes e conteúdos contra a soma distribuída com o Studio."""
    h = hashlib.sha256()
    for atual, dirs, files in pasta.walk(on_error=lambda e: conferir(False)):
        for nome in dirs + files:
            f = atual / nome
            conferir(not f.is_symlink() and not f.is_junction())
        dirs.sort()
        for nome in sorted(files):
            f = atual / nome
            conferir(f.is_file())
            h.update(f.relative_to(pasta).as_posix().encode("utf8") + b"\0" + digest(f))
    return h.hexdigest()


def montar(motor, so, base, pasta_cache, obter=baixar, progresso=lambda n: None, alvos=None):
    alvos = alvos or list(arquivos(motor, so))
    pacote = motor == "hyperframes"

    def valido(arquivo, esperado, tamanho):
        return ((not tamanho or arquivo.stat().st_size == tamanho)
                and digest(arquivo, "sha512" if pacote else "sha256") == esperado)

    def preparar(alvo):
        local, url, esperado, tamanho = alvo
        # Uma dependência pode aparecer na raiz e em duas subpastas na mesma versão.
        pronto = pasta_cache / hashlib.sha256(local.encode() + esperado).hexdigest()
        parte = pronto.with_name(pronto.name + ".parte")
        # Bytes guardados de outra tentativa valem só depois de conferidos de novo.
        if pronto.exists() and not valido(pronto, esperado, tamanho):
            remover(pronto)
        if not pronto.exists():
            retomou = parte.exists()
            def receber():
                if not pacote and obter is baixar:
                    baixar(url, parte, tamanho, progresso)
                else:
                    obter(url, parte, tamanho or 64 * MIB)
            receber()
            if retomou and not valido(parte, esperado, tamanho):
                # O trecho antigo pode estar corrompido: uma única volta do zero.
                remover(parte)
                receber()
            if not valido(parte, esperado, tamanho):
                remover(parte)
                raise Falha("integridade")
            os.replace(parte, pronto)
        extrair(pronto, base / local, pacote, url.endswith(".zip"))

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for n, _ in enumerate(executor.map(preparar, alvos), 1):
            progresso(n * 100 // len(alvos))

def ambiente(pasta):
    outros = {k: v for k, v in os.environ.items() if k.upper() in {
        "PATH", "PATHEXT", "WINDIR", "SYSTEMROOT", "SYSTEMDRIVE", "COMSPEC", "PROGRAMFILES",
        "PROGRAMFILES(X86)", "NUMBER_OF_PROCESSORS", "HYPERFRAMES_BROWSER_PATH"
    }}
    outros.update({k: str(pasta) for k in ("HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TMP",
                                          "TEMP", "TMPDIR", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME")})
    outros.update(HYPERFRAMES_NO_TELEMETRY="1", HYPERFRAMES_NO_UPDATE_CHECK="1", DO_NOT_TRACK="1",
                  NO_COLOR="1", CI="1", RAEA_NO_TELEMETRY="1", ORT_DISABLE_TELEMETRY="1")
    # No Windows o primeiro quadro em DirectX 12 pode ficar preso no preparo do driver.
    outros["WGPU_BACKEND"] = "vulkan"
    # O RAEA não diz em que placa desenhou. Sem o driver simulado do Linux, ele falha em vez de usar o processador.
    outros["VK_LOADER_DRIVERS_DISABLE"] = "*lvp*"
    outros["RUST_LOG"] = "info"
    return outros


def executar(comando, pasta):
    try:
        return subprocess.run(comando, shell=False, cwd=pasta, env=ambiente(pasta), timeout=90,
                              stdin=subprocess.DEVNULL, capture_output=True,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired) as e:
        raise Falha("iniciar") from e


def examinar(motor, so, base, pasta, node, info):
    confirmar_pasta(base)
    anunciar("integridade")
    conferir(arvore(base) == info[so]["arvore"])
    anunciar("verificando")
    hf = motor == "hyperframes"
    cmd = ([node, base / "node_modules/hyperframes/bin/hyperframes.mjs"] if hf else
           [base / "bin" / ("raea.exe" if so == "win32" else "raea")])
    v = executar([*cmd, "--version"], pasta)
    conferir(v.returncode == 0, "iniciar")
    conferir(v.stdout.decode("utf8", "replace").strip() == info["versao"])
    if hf:
        resultado = executar([*cmd, "doctor", "--json"], pasta)
        try:
            dados = json.loads(resultado.stdout)
            exigidos = {i["name"] for i in dados["checks"] if i["ok"] is True}
        except (ValueError, KeyError, TypeError):
            raise Falha("diagnostico") from None
        conferir("Chrome" in exigidos, "navegador")
        conferir({"FFmpeg", "FFprobe"} <= exigidos, "ffmpeg")
        if resultado.returncode != 0 or dados.get("ok") is not True:
            conferir(not any(i["name"] == "Memory" and i["ok"] is False for i in dados["checks"]), "memoria")
        conferir(resultado.returncode == 0 and dados.get("ok") is True and "Node.js" in exigidos, "diagnostico")
    else:
        try:
            isolamento.liberar(base)
            prova = pasta / "isolamento"
            prova.mkdir()
            isolamento.provar(prova, ambiente(prova))
        except (OSError, subprocess.TimeoutExpired) as e:
            # Sem isolamento o motor não é ativado. Os projetos seguem com o Cinetic.
            raise Falha("isolamento") from e
        testar_quadro(cmd, pasta, base)


def confirmar_pasta(p):
    conferir(p.is_dir() and not p.is_symlink() and not p.is_junction())


def anunciar(etapa, percentual=0):
    print(json.dumps({"etapa": etapa, "percentual": percentual}), flush=True)


@contextmanager
def reservar(pasta):
    """A versão portátil e a instalada compartilham a pasta de cada motor."""
    trava = pasta / ".preparo.lock"
    conferir(not trava.is_symlink() and not trava.is_junction())
    fd = os.open(trava, os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0), 0o600)
    try:
        info = os.fstat(fd)
        conferir(stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
        try:
            if sys.platform == "win32":
                import msvcrt
                msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            if exc.errno in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
                raise Falha("ocupado") from exc
            raise
        yield
    finally:
        # Não apagar nem truncar. O sistema libera o bloqueio inclusive após uma queda.
        os.close(fd)


def preparar(raiz, motor, acao, node, so=sys.platform, obter=baixar):
    conferir(motor in CATALOGO and so in ("linux", "win32") and acao in ("instalar", "verificar", "voltar"))
    raiz.mkdir(mode=0o700, parents=True, exist_ok=True)
    confirmar_pasta(raiz)
    pasta = raiz / motor
    pasta.mkdir(mode=0o700, exist_ok=True)
    confirmar_pasta(pasta)
    with reservar(pasta):
        _preparar(pasta, motor, acao, node, so, obter)


def _preparar(pasta, motor, acao, node, so, obter):
    atual = CATALOGO[motor]
    conhecidas = {info["versao"]: info for info in (atual, *atual.get("anteriores", []))}
    marcador = pasta / "ativa.json"
    antes = {}
    if marcador.exists():
        conferir(marcador.is_file() and not marcador.is_symlink() and marcador.stat().st_size <= 512)
        antes = json.loads(marcador.read_text("utf8"))
        conferir(isinstance(antes, dict) and (acao == "instalar" or antes.get("versao") in conhecidas))
    for sobra in pasta.glob(".preparo-*"):
        try:
            remover(sobra)
        except OSError:
            pass  # Uma sobra presa por outro programa não impede usar o motor.
    chave = {"verificar": "versao", "voltar": "anterior"}.get(acao)
    alvo = antes.get(chave) if chave else atual["versao"]
    conferir(alvo in conhecidas, "ausente")
    info = conhecidas[alvo]
    destino = pasta / alvo
    substituir = False
    if acao == "instalar" and destino.exists():
        confirmar_pasta(destino)
        substituir = arvore(destino) != info[so]["arvore"]
    instalar = acao == "instalar" and (not destino.exists() or substituir)
    guardado = 0
    if instalar:
        alvos = list(arquivos(motor, so))
        pasta_cache, guardado = cache(pasta, alvos)
    # O que já foi recebido numa tentativa anterior não precisa caber de novo.
    conferir(shutil.disk_usage(pasta).free + guardado >= (info["reserva"] if instalar else 64 * MIB), "espaco")
    with tempfile.TemporaryDirectory(prefix=".preparo-", dir=pasta, ignore_cleanup_errors=True) as tmp:
        stage = Path(tmp)
        teste = stage / "teste"
        teste.mkdir()
        base = destino
        if instalar:
            anunciar("retomando" if guardado else "baixando")
            base = stage / "arquivos"
            base.mkdir()
            montar(motor, so, base, pasta_cache, obter,
                   lambda p: anunciar("retomando" if guardado else "baixando", p), alvos)
        conferir(base.exists(), "ausente")
        examinar(motor, so, base, teste, node, info)
        if instalar:
            # A instalação anterior continua ativa se o download ou a prova falhar.
            if substituir:
                descartada = stage / "descartada"
                destino.rename(descartada)
                try:
                    base.rename(destino)
                except BaseException:
                    descartada.rename(destino)
                    raise
            else:
                base.rename(destino)
        if acao != "verificar":
            registro = {"versao": alvo}
            anterior = antes.get("versao") if antes.get("versao") != alvo else antes.get("anterior")
            if anterior in conhecidas and anterior != alvo:
                registro["anterior"] = anterior
            novo = stage / "ativa.json"
            novo.write_text(json.dumps(registro), encoding="utf8")
            os.replace(novo, marcador)
    if acao == "instalar":
        remover(pasta / ".baixados")
    anunciar("verificado", 100)


def testar_quadro(cmd, pasta, base):
    # Composição fixa de controle. Nunca lê cenas, textos, mídia ou TSX do usuário.
    from PIL import Image
    anunciar("quadro")
    (pasta / "control.tsx").write_text("""import { AbsoluteFill, Composition, registerRoot } from "raea";
const Test = () => <AbsoluteFill style={{backgroundColor:"#101820",justifyContent:"center",alignItems:"center"}}>
  <div style={{width:64,height:64,backgroundColor:"#ff9038"}} /></AbsoluteFill>;
registerRoot(() => <Composition id="control" width={320} height={180} fps={30} durationInFrames={30} component={Test}/>);""",
                                        encoding="utf8")
    ret = executar([*cmd, "bundle", "control.tsx", "--composition-bundle", "-o", "control.js"], pasta)
    conferir(ret.returncode == 0 and (pasta / "control.js").is_file(), "iniciar")
    try:
        isolamento.liberar(pasta, escrita=True)
        codigo, saida = isolamento.executar([*cmd, "render", "--bundle", "control.js", "--lite", "--frame", "0",
                                             "-o", "proof.png"], pasta, ambiente(pasta), [base], 240)
    except isolamento.Recusado as e:
        raise Falha("isolamento") from e
    except subprocess.TimeoutExpired as e:
        raise Falha("gpu") from e
    conferir(codigo == 0 and (pasta / "proof.png").is_file(), "gpu")
    log = saida.lower()
    conferir(not any(s in log for s in (b"llvmpipe", b"lavapipe", b"swiftshader", b"software rasterizer")), "gpu")
    with Image.open(pasta / "proof.png") as img:
        conferir(img.format == "PNG" and img.size == (320, 180), "gpu")
        rgb = img.convert("RGB")
        for xy, cor in [((160, 90), (255, 144, 56)), ((10, 10), (16, 24, 32))]:
            conferir(max(abs(a-b) for a, b in zip(rgb.getpixel(xy), cor)) <= 3, "gpu")


if __name__ == "__main__":
    try:
        preparar(Path(sys.argv[1]), *sys.argv[2:5])
    except Exception as exc:
        if isinstance(exc, Falha):
            motivo = str(exc)
        elif isinstance(exc, (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException)):
            motivo = "rede"
        elif isinstance(exc, OSError) and exc.errno == errno.ENOSPC:
            motivo = "espaco"
        elif isinstance(exc, (zipfile.BadZipFile, tarfile.TarError)):
            motivo = "integridade"
        elif isinstance(exc, (ImportError, AttributeError)):
            motivo = "ambiente"
        else:
            motivo = "arquivos"
        print(json.dumps({"falha": motivo}))
        sys.exit(1)
