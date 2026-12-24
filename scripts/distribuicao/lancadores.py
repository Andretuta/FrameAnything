"""Prepara ícones, instruções e iniciadores para os dois estágios de teste."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory

from montar import VERSAO, validar

BASE = Path(__file__).resolve().parent
VERSAO_PUBLICA = VERSAO + "-preview"
PREFIXO = "FrameAnything-" + VERSAO_PUBLICA


def preparar(pasta, so):
    validar(pasta)
    app = pasta / "app"
    win = so == "win32"
    if not (app / ("runtime/bin/node.exe" if win else "runtime/bin/node")).is_file():
        raise ValueError("O estágio não corresponde ao sistema escolhido.")
    if (pasta/"instalado.txt").exists():
        raise ValueError("Escolha um estágio original, sem dados ou instalação.")
    leiame = (BASE / "LEIA-ME.txt").read_text("utf-8").rstrip() + "\n"
    (pasta/"LEIA-ME.txt").write_text(leiame, "utf-8", newline="\r\n" if win else "\n")
    if win:
        iniciar_windows(pasta)
    else:
        texto = (BASE/"linux/AdStudio").read_text("utf-8").rstrip() + "\n"
        (pasta/"AdStudio").write_text(texto, "utf-8", newline="\n")
    validar(pasta)


def compilar(cwd, arquivo, destino, *opcoes):
    compilador = Path(os.environ["WINDIR"])/"Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    # /out vem antes de todo arquivo .cs: o compilador cria outro programa com os que vierem antes dele.
    subprocess.run([compilador, "/nologo", "/codepage:65001", "/optimize+", "/platform:x64", "/out:" + str(destino),
                    "/r:System.Drawing.dll", *opcoes, BASE/"windows"/arquivo],
                   cwd=cwd, check=True)


def iniciar_windows(pasta):
    with TemporaryDirectory() as d:
        temp = Path(d)
        ico = temp/"marca.ico"
        exe = temp/"gerar-icone.exe"
        compilar(d, "Icone.cs", exe)
        subprocess.run([exe, ico], cwd=temp, check=True)
        versao = temp/"versao.cs"
        versao.write_text(f'[assembly: System.Reflection.AssemblyVersion("{VERSAO}.0")]\n', "ascii")
        compilar(d, "AdStudio.cs", pasta/"AdStudio.exe", "/target:winexe",
                 "/r:System.Windows.Forms.dll", "/win32icon:"+str(ico), versao)


def instalar_windows(pasta, destino, nsis):
    if destino.exists():
        raise FileExistsError(destino)
    with TemporaryDirectory() as d:
        temp = Path(d)
        ico = temp/"marca.ico"
        exe = temp/"gerar-icone.exe"
        compilar(d, "Icone.cs", exe)
        subprocess.run([exe, ico], cwd=temp, check=True)
        arquivos = sorted(pasta.rglob("*"), key=lambda p: len(p.parts), reverse=True)
        tamanho = sum(p.stat().st_size for p in arquivos if p.is_file())
        linhas = []
        for p in arquivos:
            caminho = str(p.relative_to(pasta))
            if not caminho.isascii() or any(c in caminho for c in '*?$"\n\r'):
                raise ValueError("Item não esperado no instalador.")
            linhas.append(('Delete' if p.is_file() else 'RMDir') + ' "$INSTDIR\\' + caminho + '"')
        remocao = temp/"desinstalar.nsh"
        remocao.write_text("\n".join(linhas) + "\n", encoding="ascii")
        subprocess.run([nsis, "/V2", "/INPUTCHARSET", "UTF8", "/DICONE="+str(ico),
                        "/DORIGEM="+str(pasta), "/DSAIDA="+str(destino),
                        "/DREMOCAO="+str(remocao), "/DVERSAO="+VERSAO,
                        "/DTAMANHO="+str((tamanho+1023)//1024), BASE/"windows/instalar.nsi"],
                       check=True, cwd=temp)
    if not destino.is_file() or destino.stat().st_size < 1_000_000:
        raise ValueError("O compilador não produziu o instalador.")
