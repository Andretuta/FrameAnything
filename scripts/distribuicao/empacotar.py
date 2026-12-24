"""Gera pacotes de avaliação em uma pasta local, sem publicar ou instalar."""
import argparse
from hashlib import file_digest
from pathlib import Path
import re
import shutil
import sys
from zipfile import ZipFile, ZIP_DEFLATED

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lancadores import PREFIXO, instalar_windows, preparar
from montar import resumo, validar
from assinaturas import windows_options, sign_windows
import arquivos_linux as linux


def ler_somas(pasta):
    arquivo = pasta / "SHA256SUMS.txt"
    if arquivo.is_symlink():
        raise ValueError("O manifesto de integridade deve ser um arquivo local.")
    if not arquivo.exists():
        return {}
    somas = {}
    for linha in arquivo.read_text(encoding="utf-8").splitlines():
        par = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9][A-Za-z0-9._+-]*)", linha)
        if not par or par[2] in somas:
            raise ValueError("Manifesto de integridade inválido ou duplicado.")
        somas[par[2]] = par[1]
    return somas


def concluir_pacote(tmp, saida):
    """Atualiza o mesmo manifesto nas passagens de Windows e Linux."""
    digest = resumo(tmp)
    lista = saida.parent / "SHA256SUMS.txt"
    if lista.with_suffix(".txt.asc").exists() or lista.with_suffix(".txt.asc").is_symlink():
        raise FileExistsError("The signed release is sealed. Use a fresh output folder.")
    trava = lista.with_suffix(".txt.tmp")
    # Somente quem criou o temporário pode substituí-lo ou removê-lo.
    arquivo = trava.open("x", encoding="utf-8", newline="\n")
    try:
        with arquivo:
            somas = ler_somas(saida.parent)
            if saida.exists() or saida.is_symlink() or saida.name in somas:
                raise FileExistsError("Nome de pacote já utilizado: " + saida.name)
            somas[saida.name] = digest
            for nome in sorted(somas):
                print(somas[nome], nome, sep="  ", file=arquivo)
        tmp.rename(saida)
        trava.replace(lista)
    except BaseException:
        trava.unlink(missing_ok=True)
        raise
    return digest


def conferir_soma(arquivo):
    esperado = ler_somas(arquivo.parent).get(arquivo.name)
    if not esperado or arquivo.is_symlink() or not arquivo.is_file() or resumo(arquivo) != esperado:
        raise ValueError("Falha de integridade do pacote: " + arquivo.name)


def zip_windows(arquivo, pasta):
    itens = {"AdStudio/" + p.relative_to(pasta).as_posix(): p for p in sorted(pasta.rglob("*")) if p.is_file()}
    with ZipFile(arquivo, mode="x", compression=ZIP_DEFLATED, compresslevel=3) as z:
        for nome, p in itens.items():
            z.write(p, nome)
    with ZipFile(arquivo) as z:
        if len(z.namelist()) != len(itens) or set(z.namelist()) != set(itens):
            raise ValueError("Itens diferentes do estágio no ZIP")
        for nome, ref in itens.items():
            with z.open(nome) as conteudo:
                if file_digest(conteudo, "sha256").hexdigest() != resumo(ref):
                    raise ValueError("Falha de verificação em " + nome)


def gerar(args):
    win = args.so == "win32"
    signing = windows_options(args.signtool, args.thumbprint, args.timestamp)
    if signing and not win:
        raise ValueError("Sign Linux checksums after all packages have been built.")
    diretorio = args.destino.resolve()
    origem = args.estagio.resolve()/"AdStudio"
    if diretorio.is_relative_to(origem):
        raise ValueError("Separe a pasta de distribuição do estágio.")
    if win and args.tipo != "portatil" and (not args.nsis or not args.nsis.is_file()):
        raise ValueError("Indique o compilador makensis.exe com --nsis.")
    diretorio.mkdir(exist_ok=True, parents=True)
    preparar(origem, args.so)
    if win:
        sign_windows(signing, origem/"AdStudio.exe")
        if not signing:
            print("Unsigned test build. Do not distribute as a signed installer.", flush=True)
    # Nunca compactar uma execução anterior, o cache de compilação ou o código privado.
    permitidos = {"app", "LEIA-ME.txt", "AdStudio.exe" if win else "AdStudio"}
    if set(p.name for p in origem.iterdir()) != permitidos:
        raise ValueError("Itens inesperados na raiz do estágio.")
    validar(origem)
    nome = PREFIXO + ("-Windows-x64" if win else "-Linux-amd64")
    for instalado in (False, True):
        if args.tipo != "ambos" and (args.tipo == "instalador") != instalado:
            continue
        if win:
            suf = "-Setup.exe" if instalado else "-Portable.zip"
        else:
            suf = ".deb" if instalado else "-Portable.tar.gz"
        saida = diretorio/(nome+suf)
        tmp = diretorio/("em-construcao-" + saida.name)
        if saida.exists() or tmp.exists():
            raise FileExistsError("Destino já ocupado: " + saida.name)
        if shutil.disk_usage(diretorio).free < (850 if win else 2500)*1024**2:
            raise OSError("Espaço insuficiente para construir " + saida.name)
        print("Gerando", saida.name, flush=True)
        try:
            if win and instalado:
                instalar_windows(origem, tmp, args.nsis.resolve())
                sign_windows(signing, tmp)
            elif win:
                zip_windows(tmp, origem)
            else:
                itens = linux.itens(origem, instalado)
                linux.gerar(tmp, itens, instalado)
                print("Conferindo", len(itens), "arquivos", flush=True)
                linux.conferir(tmp, itens, instalado)
            digest = concluir_pacote(tmp, saida)
        finally:
            # tmp é um arquivo exclusivo desta construção na pasta indicada.
            tmp.unlink(missing_ok=True)
        print("Pronto:", saida.name, saida.stat().st_size, digest, flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--estagio", type=Path, required=True)
    cli.add_argument("--destino", type=Path, required=True)
    cli.add_argument("--nsis", type=Path)
    cli.add_argument("--signtool", type=Path, help="Absolute path to the Windows SDK SignTool")
    cli.add_argument("--thumbprint", help="Windows code signing certificate in CurrentUser/My")
    cli.add_argument("--timestamp", help="HTTPS RFC 3161 timestamp server")
    cli.add_argument("--so", choices=["linux", "win32"], required=True)
    cli.add_argument("--tipo", choices=["ambos", "portatil", "instalador"], default="ambos")
    gerar(cli.parse_args())
