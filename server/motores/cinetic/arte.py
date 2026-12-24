"""Adaptadores da arte vetorial. Somente dados de geometria chegam ao código fixo.
Nenhum projeto, roteiro, anexo, caminho ou instrução do chat entra na composição.
"""
import base64
import hashlib
import json
import math
import os
import re
import shutil
import subprocess as sp
import sys
import tempfile
import time
from bisect import bisect_right
from contextlib import contextmanager, ExitStack, suppress
from pathlib import Path

import psutil
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import preparar as catalogo
import cena3d
import isolamento

LADO = 1000
MAX_FORMAS = 96  # o mesmo teto de interface/src/studio/programaVisual.js
COR = re.compile(r"#[0-9A-Fa-f]{6}")
HF = {
    "runtime.js": ("hyperframe.runtime.iife.js", "7fb227d2e9ae195dc6f9124c8079d747d6873ccb40eb1c45bfdf73a7e69f3f41"),
    "gsap.js": ("vendor/npm/gsap@3.15.0/dist/gsap.min.js", "92bb9a96476f983d212a2bc4f54c889039c1696dd4461d40a736860938570fbb"),
}
# Orçamento de cada cena. O pico medido com 160 peças, o máximo aceito, foi de 0,8 GB.
MEMORIA = 4_000_000_000
ESPERA_QUADRO = 60
# Teto dos quadros guardados, e também a folga que o disco mantém livre.
TETO_CENAS = 1_000_000_000
# Mudou o adaptador, muda o nome: quadros de uma versão antiga do estúdio nunca voltam.
ADAPTADOR = hashlib.sha256(Path(__file__).read_bytes() + Path(cena3d.__file__).read_bytes()).hexdigest()


def exigir(ok):
    if not ok:
        raise ValueError("MOTOR_CENA")


def numero(x, a, b):
    exigir(type(x) in (int, float) and math.isfinite(x) and a <= x <= b)
    return x


def projetar(programa, fundo, n, fps):
    # Reprojetar, mesmo após o validador JS. O arquivo TSX só admite
    # nomes de campos fixos, números finitos e cores hexadecimais.
    exigir(COR.fullmatch(fundo) and fps in (24, 30, 60) and type(n) is int and 0 < n <= 180*fps)
    exigir(set(programa) == {"v", "formas"} and type(programa["v"]) is int and programa["v"] == 1)
    exigir(type(programa["formas"]) is list and 1 <= len(programa["formas"]) <= MAX_FORMAS)
    itens = []
    for f in programa["formas"]:
        tipo = f["tipo"]
        exigir(COR.fullmatch(f["cor"]))
        campos = {"disco": {"raio"}, "anel": {"raio", "espessura"},
                  "retangulo": {"largura", "altura"}, "poligono": {"pontos"}}
        exigir(tipo in campos and set(f) == campos[tipo] | {"tipo", "cor", "chaves"})
        if tipo == "poligono":
            exigir(type(f["pontos"]) is list and 3 <= len(f["pontos"]) <= 16)
            for par in f["pontos"]:
                exigir(type(par) is list and len(par) == 2)
                for x in par:
                    numero(x, -500, 500)
            forma = ["polygon", {"points": " ".join(f"{x},{y}" for x, y in f["pontos"]), "fill": f["cor"]}]
        elif tipo == "retangulo":
            w, h = (numero(f[k], 1, 1000) for k in ("largura","altura"))
            forma = ["rect", {"width":w, "height":h, "x":-w/2, "y":-h/2, "fill":f["cor"]}]
        else:
            tinta = ({"fill":f["cor"]} if tipo == "disco" else
                     {"fill":"none", "stroke":f["cor"], "strokeWidth":numero(f["espessura"],1,100)})
            forma = ["circle", {"r":numero(f["raio"], 1, 500), **tinta}]
        chaves = []
        exigir(type(f["chaves"]) is list and 1 <= len(f["chaves"]) <= 16)
        for c in f["chaves"]:
            exigir(set(c) == {"t","x","y","graus","escala","alpha"})
            t = numero(c["t"], 0, 1000)
            exigir(type(t) is int and (t > chaves[-1][0] if chaves else t == 0))
            chaves.append([t, numero(c["x"], -1000, 1000), numero(c["y"], -1000, 1000),
                           numero(c["graus"], -3600, 3600), numero(c["escala"], .01, 4), numero(c["alpha"], 0, 1)])
        itens.append([*forma, chaves])
    return {"itens":itens, "fundo":fundo, "n":n, "fps":fps}


# Mesma interpolação linear por quadro do editor, sem reduzir o ângulo a uma volta.
TRANSFORMAR = """
function transformar(chaves, frame) {
  const t = arte.n === 1 ? 0 : 1000*frame/(arte.n-1);
  const k = chaves.findIndex(p=>p[0]>t);
  const a = chaves[k<0 ? chaves.length-1 : k-1], b=k<0 ? a : chaves[k];
  const u = a===b ? 0 : (t-a[0])/(b[0]-a[0]);
  const valor = i=>a[i]+(b[i]-a[i])*u;
  return {opacity:valor(5),transform:"translate("+(500+valor(1))+" "+(500+valor(2))+") rotate("+valor(3)+") scale("+valor(4)+")"};
}
"""
# O RAEA 0.2.0 pode repetir uma forma durante uma mudança de ângulo quase
# simétrica. Uma régua binária torna o instante inequívoco e verificável.
# Esta margem de 8 px fica abaixo do recorte visível de 1000 x 1000.
RAEA = """
import React from "react";
import { AbsoluteFill, Composition, registerRoot, useCurrentFrame } from "raea";
function Arte() {
  const frame=useCurrentFrame();
  return <AbsoluteFill style={{backgroundColor:arte.fundo}}>
    <svg width={1000} height={1008} viewBox="0 0 1000 1008">
      {arte.itens.map(([tipo,atributos,chaves],i)=>
        <g key={i} {...transformar(chaves,frame)}>{React.createElement(tipo,atributos)}</g>)}
      {Array.from({length:14},(_,k)=><rect key={"m"+k} x={k*8} y={1000}
        width={8} height={8} fill={((frame+1) & (1<<k)) ? "#ffffff" : "#000000"}/>)}
    </svg>
  </AbsoluteFill>;
}
registerRoot(()=><Composition id="fa" component={Arte} width={1000} height={1008} fps={arte.fps} durationInFrames={arte.n}/>);
"""
PAGINA = """<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>body{margin:0;overflow:hidden}main,svg{display:block;width:1000px;height:1000px}</style>
<main data-composition-id="fa" data-start="0" data-duration="@SEG@" data-width="1000" data-height="1000" data-fps="@FPS@">
<svg class="clip" id="quadro" viewBox="0 0 1000 1000" data-track-index="0" data-start="0" data-duration="@SEG@"></svg>
</main><script src="gsap.js"></script><script src="arte.js"></script><script src="runtime.js"></script>"""
HYPER = """
const svg=document.getElementById("quadro");
svg.style.backgroundColor=arte.fundo;
const grupos=arte.itens.map(([tipo,atributos])=>{
  const g=document.createElementNS(svg.namespaceURI,"g"), el=document.createElementNS(svg.namespaceURI,tipo);
  for (const [k,v] of Object.entries(atributos)) el.setAttribute(k==="strokeWidth"?"stroke-width":k,v);
  g.append(el);svg.append(g);return g;
});
const clock={quadro:0}, tl=gsap.timeline({paused:true});
tl.to(clock,{quadro:arte.n,duration:arte.n/arte.fps,ease:"none"},0);
window.__timelines={fa:tl};
window.irAoQuadro=i=>{
  window.__player.renderSeek(i/arte.fps);
  if(Math.round(clock.quadro)!==i) throw Error("HYPERFRAMES");
  grupos.forEach((g,k)=>{
    const a=transformar(arte.itens[k][2],Math.round(clock.quadro));
    g.setAttribute("transform",a.transform);g.setAttribute("opacity",a.opacity);
  });
  return svg.getBoundingClientRect().width===1000 && getComputedStyle(svg).visibility==="visible";
};
"""


def arquivos_hf(base, conferir_sha=True):
    pasta = base / "node_modules/hyperframes/dist"
    saida = {}
    for nome, (arquivo, sha) in HF.items():
        alvo = pasta / arquivo
        exigir(alvo.resolve().is_relative_to(base.resolve()) and alvo.stat().st_size < 16_000_000)
        dados = alvo.read_bytes()
        if conferir_sha:
            exigir(hashlib.sha256(dados).hexdigest() == sha)
        saida[nome] = dados
    return saida


def script(arte):
    return "const arte=" + json.dumps(arte, allow_nan=False, separators=(",", ":")) + ";\n" + TRANSFORMAR


def memoria_em_uso(processo):
    total = 0
    for p in (processo, *processo.children(recursive=True)):
        with suppress(psutil.Error):
            total += p.memory_info().rss
    return total


def render_hf(browser, arquivos, arte, saida, conferir, so=None, andamento=lambda i: None):
    origem = "https://arte.invalid/"
    pagina = PAGINA.replace("@SEG@", str(arte["n"]/arte["fps"])).replace("@FPS@",str(arte["fps"]))
    recursos = {**arquivos, "index.html":pagina, "arte.js":script(arte)+HYPER}
    def servir(rota):
        url = rota.request.url
        if not url.startswith(origem) or url[len(origem):] not in recursos:
            return rota.abort()
        nome = url[len(origem):]
        rota.fulfill(body=recursos[nome], content_type="text/html" if nome=="index.html" else "text/javascript")
    ctx = browser.new_context(viewport={"width":LADO,"height":LADO}, offline=True, service_workers="block")
    try:
        ctx.route("**/*", servir)
        pg = ctx.new_page()
        pg.set_default_timeout(15_000)
        pg.goto(origem + "index.html")
        pg.wait_for_function("window.__renderReady && window.__playerReady && !!window.__player?.renderSeek")
        cdp = ctx.new_cdp_session(pg)
        for i in range(arte["n"]) if so is None else (so,):
            conferir()
            andamento(i)
            if i % 30 == 0:
                if shutil.disk_usage(saida).free < 350_000_000:
                    raise OSError("ESPACO")
                if memoria_em_uso(psutil.Process()) > MEMORIA:
                    raise MemoryError("MEMORIA")
            exigir(pg.evaluate("i=>window.irAoQuadro(i)",i))
            png = cdp.send("Page.captureScreenshot",{"format":"png","optimizeForSpeed":True})["data"]
            (saida / f"frame-{i:05d}.png").write_bytes(base64.b64decode(png, validate=True))
    finally:
        ctx.close()


def vigiar(proc, pasta, log, conferir, limite, quadros=None, andamento=lambda i: None):
    """Espera o RAEA sem deixar que ele passe do tempo, da memória ou do disco da cena."""
    limite += time.monotonic()
    feitos = 0
    try:
        while proc.poll() is None:
            conferir()
            agora = time.monotonic()
            prontos = sum(1 for _ in quadros.iterdir()) if quadros and quadros.is_dir() else 0
            if prontos > feitos:
                feitos, parado = prontos, agora + ESPERA_QUADRO
                andamento(feitos)
            if agora > (min(limite, parado) if feitos else limite) or log.tell() > 4_000_000:
                raise RuntimeError("RAEA")
            with suppress(psutil.Error):
                if memoria_em_uso(psutil.Process(proc.pid)) > MEMORIA:
                    raise MemoryError("MEMORIA")
            if shutil.disk_usage(pasta).free < 350_000_000:
                raise OSError("ESPACO")
            time.sleep(.15)
        log.seek(0)
        saida = log.read(4_000_001).lower()
        if proc.returncode or len(saida) > 4_000_000 or any(x in saida for x in
                [b"swiftshader", b"llvmpipe", b"lavapipe", b"software rasterizer"]):
            raise RuntimeError("RAEA")
    finally:
        if proc.poll() is None:
            try:
                for filho in psutil.Process(proc.pid).children(recursive=True):
                    with suppress(psutil.NoSuchProcess):
                        filho.kill()
            finally:
                proc.kill()
                proc.wait(timeout=10)


def modelo_raea(base, tridimensional, pasta, env, conferir):
    """Empacota o desenho fixo do estúdio, uma vez por versão. Nenhum dado da cena entra aqui."""
    codigo = "const arte=globalThis.__fa_arte;\n" + (cena3d.TSX if tridimensional else TRANSFORMAR + RAEA)
    guarda = base.parent / ".modelos"
    pronto = guarda / (hashlib.sha256((base.name + "\0" + codigo).encode()).hexdigest() + ".js")
    with suppress(OSError, ValueError, catalogo.Falha):
        catalogo.confirmar_pasta(guarda)
        soma, js = pronto.read_text("utf8").split("\n", 1)
        if soma == "//" + hashlib.sha256(js.encode()).hexdigest():
            return js
    (pasta / "modelo.tsx").write_text(codigo, encoding="utf8")
    exe = base / "bin" / ("raea.exe" if sys.platform == "win32" else "raea")
    with tempfile.TemporaryFile(dir=pasta) as log:
        # O empacotador só lê o arquivo acima. Ele roda antes de a cena existir na pasta.
        proc = sp.Popen([exe, "bundle", "modelo.tsx", "--composition-bundle", "-o", "modelo.js"], cwd=pasta, env=env,
                        stdin=sp.DEVNULL, stdout=log, stderr=sp.STDOUT,
                        creationflags=getattr(sp, "CREATE_NO_WINDOW", 0))
        vigiar(proc, pasta, log, conferir, 120)
    js = (pasta / "modelo.js").read_text("utf8")
    # Guardar é opcional: sem espaço ou sem permissão, a próxima gravação empacota de novo.
    with suppress(OSError):
        guarda.mkdir(exist_ok=True)
        novo = pasta / "guardar.js"
        novo.write_text("//" + hashlib.sha256(js.encode()).hexdigest() + "\n" + js, encoding="utf8", newline="\n")
        shutil.move(novo, pronto)
    return js


def render_raea(base, arte, pasta, conferir, so=None, andamento=lambda i: None):
    # O RAEA só interpreta o desenho fixo do estúdio com números e cores validados. Nunca recebe o
    # nome de um projeto, guias importados ou texto da pessoa, e desenha isolado do resto do PC.
    env = catalogo.ambiente(pasta)
    env.pop("HYPERFRAMES_BROWSER_PATH", None)
    js = modelo_raea(base, "cena3d" in arte, pasta, env, conferir)
    (pasta / "arte.js").write_text("globalThis.__fa_arte=" + json.dumps(arte, allow_nan=False, separators=(",", ":"))
                                   + ";\n" + js, encoding="utf8")
    exe = base / "bin" / ("raea.exe" if sys.platform == "win32" else "raea")
    quadros = pasta / "quadros"
    alvo = ["-o", "quadros"]
    if so is not None:
        quadros.mkdir()
        alvo = ["--frame", str(so), "-o", f"quadros/frame-{so:05d}.png"]
    with tempfile.TemporaryFile(dir=pasta) as log:
        try:
            isolamento.liberar(pasta, escrita=True)
            # O RAEA desenha tudo e ainda assim recusa peças que se atravessam. Aqui isso é escolha da arte.
            proc = isolamento.abrir([exe, "render", "--bundle", "arte.js", "--lite", *alvo,
                                     "--despite", "clips", "sobreposicao intencional"], pasta, env, log, [base])
        except isolamento.Recusado as exc:
            raise RuntimeError("ISOLAMENTO") from exc
        vigiar(proc, pasta, log, conferir, 120 + (arte["n"] if so is None else 1) * .75, quadros, andamento)


def pasta_ativa(raiz, motor, versao, travas):
    exigir(motor in ("raea","hyperframes"))
    atual = catalogo.CATALOGO[motor]
    info = next((x for x in (atual, *atual.get("anteriores", [])) if x.get("versao") == versao), None)
    exigir(info is not None)
    pasta = raiz / motor
    base = pasta / versao
    for p in (raiz, pasta, base):
        catalogo.confirmar_pasta(p)
    travas.enter_context(catalogo.reservar(pasta))
    marca = pasta / "ativa.json"
    exigir(marca.is_file() and not marca.is_symlink() and marca.stat().st_size <= 512)
    exigir(json.loads(marca.read_bytes()).get("versao") == versao)
    if motor == "raea" or versao != atual["versao"]:
        # O executável carrega bibliotecas vizinhas; versões anteriores conferem a árvore inteira.
        exigir(catalogo.arvore(base) == info[sys.platform]["arvore"])
    return base


def validar_arquivos(saida, n, conferir, motor, so=None):
    catalogo.confirmar_pasta(saida)
    quais = range(n) if so is None else (so,)
    exigir(sum(1 for _ in saida.glob("*.png")) == len(quais))
    for i in quais:
        conferir()
        alvo = saida / f"frame-{i:05d}.png"
        exigir(alvo.is_file() and not alvo.is_symlink() and alvo.stat().st_nlink == 1 and alvo.stat().st_size < 6_000_000)
        with Image.open(alvo, formats=["PNG"]) as imagem:
            exigir(imagem.size == (LADO, LADO + (8 if motor == "raea" else 0)))
            imagem.verify()
        if motor == "raea":
            with Image.open(alvo, formats=["PNG"]) as imagem:
                for k in range(14):
                    pixel = imagem.getpixel((8*k+4, LADO+4))
                    exigir(isinstance(pixel,tuple) and len(pixel)>=3)
                    exigir(all(c >= 240 if (i+1) & (1 << k) else c <= 15 for c in pixel[:3]))


def guardar_quadros(prontas, quadros):
    total = 0
    for nome, pasta in quadros.items():
        # O reaproveitamento é opcional: erro de disco aqui não muda o resultado da gravação.
        with suppress(OSError):
            tamanho = sum(f.stat().st_size for f in pasta.iterdir())
            if total + tamanho <= TETO_CENAS and shutil.disk_usage(prontas).free >= TETO_CENAS:
                os.replace(pasta, prontas / nome)
                total += tamanho


@contextmanager
def arte_das_cenas(browser, pedido, conferir, andamento=lambda i=None: None):
    escolhas = pedido.get("motoresCena")
    if not escolhas:
        yield None
        return
    raiz = Path(pedido["pastaMotores"])
    plano = pedido["plano"]
    montagem = pedido["video"]["montagem"]
    cortes = [item["frame"] for item in plano["mapa"]] + [plano["quadros"]]
    fundo = (montagem.get("visual") or {}).get("fundo", "#131a2b")
    arquivos = {}
    guardar = {}  # nome -> quadros que voltam para `prontas` no fim
    quadro = pedido.get("quadro")  # Um instante só: não usa nem guarda quadros de outras gravações.
    prontas = None if quadro is not None else Path(pedido["pastaCenas"])
    try:
        if prontas:
            prontas.mkdir(exist_ok=True)
            catalogo.confirmar_pasta(prontas)
    except (OSError, catalogo.Falha):
        prontas = None  # Uma junção ou um arquivo no lugar só desliga o reaproveitamento.
    # Um quadro preso por outro programa não pode derrubar a gravação na limpeza final.
    with tempfile.TemporaryDirectory(dir=os.environ["TEMP"],prefix="vetores-",ignore_cleanup_errors=True) as tmp:
        cenas = {}
        for escolha in escolhas:
            conferir()
            motor, versao = escolha["motor"], escolha["versao"]
            indice = escolha["cena"] - 1
            exigir(0 <= indice < len(cortes)-1 and indice not in cenas)
            cena = montagem["cenas"][indice]
            exigir(cena["fonte"]=="arte" and not cena.get("arquivo") and not cena.get("segundo"))
            n = cortes[indice+1] - cortes[indice]
            programa = cena["composicao"]
            if programa["v"] == 2:
                exigir(motor == "raea" and programa["escolha"]["versao"] == versao)
                arte = cena3d.projetar(programa, fundo, n, montagem["fps"])
            else:
                arte = projetar(programa, fundo, n, montagem["fps"])
            nome = json.dumps([ADAPTADOR, motor, versao, arte], sort_keys=True)
            cenas[indice] = (motor, versao, arte, n, hashlib.sha256(nome.encode()).hexdigest(), Path(tmp) / str(indice))
        try:
            # Mover em vez de ler no lugar: o servidor pode apagar `prontas` durante a gravação.
            for *_, nome, pasta in cenas.values():
                pasta.mkdir()
                if prontas:
                    with suppress(OSError):
                        os.replace(prontas / nome, pasta / "prontos")
                        guardar[nome] = pasta / "prontos"
            if prontas:
                with suppress(OSError):
                    for sobra in list(prontas.iterdir()):
                        with suppress(OSError):
                            catalogo.remover(sobra)
            with ExitStack() as travas:
                bases = {}
                for indice, (motor, versao, arte, n, nome, pasta) in cenas.items():
                    conferir()
                    prontos, saida = pasta / "prontos", pasta / "quadros"
                    so = None if quadro is None else quadro - cortes[indice]
                    exigir(so is None or 0 <= so < n)
                    andamento()
                    if prontos.exists():
                        try:
                            validar_arquivos(prontos, n, conferir, motor)
                        except InterruptedError:
                            raise
                        except Exception:
                            del guardar[nome]  # Sem apagar: outro programa pode estar segurando o quadro.
                        else:
                            arquivos[indice] = prontos
                            continue
                    if shutil.disk_usage(pasta).free < 350_000_000 + (n if so is None else 1)*180_000:
                        raise OSError("ESPACO")
                    try:
                        if motor not in bases:
                            base = pasta_ativa(raiz, motor, versao, travas)
                            bases[motor] = arquivos_hf(base, versao == catalogo.CATALOGO["hyperframes"]["versao"]) if motor=="hyperframes" else base
                        if motor=="hyperframes":
                            saida.mkdir()
                            render_hf(browser, bases[motor], arte, saida, conferir, so, andamento)
                        else:
                            render_raea(bases[motor], arte, pasta, conferir, so, andamento)
                        validar_arquivos(saida, n, conferir, motor, so)
                    except (InterruptedError, OSError, MemoryError):
                        raise
                    except Exception as exc:
                        raise RuntimeError("ISOLAMENTO" if str(exc) == "ISOLAMENTO" else motor.upper()) from exc
                    arquivos[indice] = guardar[nome] = saida

            # O mesmo conjunto de quadros imutáveis serve para todos os formatos.
            def ler(i):
                indice = bisect_right(cortes, i)-1
                if indice not in arquivos:
                    return None
                alvo = arquivos[indice] / f"frame-{i-cortes[indice]:05d}.png"
                return "data:image/png;base64," + base64.b64encode(alvo.read_bytes()).decode("ascii")

            yield ler
        finally:
            if prontas:
                guardar_quadros(prontas, guardar)
