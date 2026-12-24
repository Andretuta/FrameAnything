"""Verifica a prévia em pastas descartáveis, sem login ou instalação para o usuário."""
import argparse
from pathlib import Path
import os
import subprocess as sp
import sys
import tempfile
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lancadores import PREFIXO
from montar import validar, resumo
from dependencias import RAIZ, seguro
from empacotar import conferir_soma


def executar(programa, *args, prazo=120, esperado=0):
    op = sp.STARTUPINFO()
    op.dwFlags |= sp.STARTF_USESHOWWINDOW
    op.wShowWindow = sp.SW_HIDE
    r = sp.run([programa, *args], cwd=RAIZ, startupinfo=op, timeout=prazo,
               creationflags=sp.CREATE_NO_WINDOW, stdout=sp.PIPE, stderr=sp.STDOUT)
    if r.stdout:
        print(r.stdout.decode("utf-8", errors="replace")[-1750:], flush=True)
    if r.returncode != esperado:
        raise RuntimeError(f"{programa.name} terminou com código {r.returncode} (esperado {esperado}).")


def conferir(pasta, manifesto, instalado):
    if pasta.is_symlink() or pasta.is_junction() or pasta.resolve() != pasta.absolute():
        raise ValueError("Pasta de teste inesperada.")
    extra = {"instalado.txt", "Desinstalar.exe"} if instalado else set()
    achados = {p.relative_to(pasta).as_posix() for p in pasta.rglob("*") if p.is_file()}
    if achados != set(manifesto) | extra:
        raise ValueError("Itens divergentes: " + str(sorted(achados ^ (set(manifesto) | extra))[:5]))
    for nome, esperado in manifesto.items():
        item = pasta/nome
        if item.is_symlink() or not item.resolve().is_relative_to(pasta) or resumo(item) != esperado:
            raise ValueError("Arquivo divergente: " + nome)
    print(len(manifesto), "arquivos conferidos por SHA-256", flush=True)


def exercitar(pasta, instalado, grupos):
    app = pasta/"app"
    executar(pasta/"AdStudio.exe", "--validar")
    print("Iniciador OK", flush=True)
    opcoes = [] if instalado else ["--portatil-teste"]
    if grupos:
        opcoes.append("--grupos")
    executar(app/"runtime/bin/node.exe", app/"verificar.mjs", app, *opcoes, prazo=950)


def testar(args):
    if os.name != "nt":
        raise RuntimeError("Use uma máquina Windows x64 para este teste.")
    estagio = args.estagio.resolve()/"AdStudio"
    validar(estagio)
    manifesto = {p.relative_to(estagio).as_posix(): resumo(p) for p in estagio.rglob("*") if p.is_file()}
    prefixo = str(args.destino.resolve()/(PREFIXO + "-Windows-x64-"))
    if args.tipo != "instalador":
        conferir_soma(Path(prefixo + "Portable.zip"))
        with tempfile.TemporaryDirectory(prefix="Teste portátil ") as temporaria:
            p = Path(temporaria).resolve()
            with ZipFile(prefixo + "Portable.zip") as z:
                for nome in z.namelist():
                    seguro(p, nome)
                z.extractall(p)
            conferir(p/"AdStudio", manifesto, False)
            exercitar(p/"AdStudio", False, args.grupos)
            print("Portátil OK", flush=True)
    if args.tipo != "portatil":
        with tempfile.TemporaryDirectory(prefix="Teste de instalação ") as temporaria:
            p = Path(temporaria).resolve()/"Aplicativo"
            exe = Path(prefixo+"Setup.exe")
            conferir_soma(exe)
            # O NSIS exige /D como argumento final e sem aspas, mesmo com espaços.
            # Use uma linha literal com o caminho resolvido, sem shell.
            def nsis(programa, argumentos, esperado=0):
                op = sp.STARTUPINFO()
                op.dwFlags |= sp.STARTF_USESHOWWINDOW
                op.wShowWindow = sp.SW_HIDE
                r = sp.run(f'"{programa}" {argumentos}', executable=programa,
                           startupinfo=op, timeout=240, cwd=temporaria, creationflags=sp.CREATE_NO_WINDOW)
                if r.returncode != esperado:
                    raise RuntimeError(f"{programa.name} retornou {r.returncode}, esperado {esperado}.")

            if p.exists() or p.parent != Path(temporaria).resolve():
                raise ValueError("Destino inesperado.")
            longa = p.parent/("PastaComprida"*10)
            nsis(exe, "/S /TESTE /D="+str(longa), 6)
            if longa.exists():
                raise ValueError("O instalador iniciou em um caminho comprido demais.")
            outra = p.parent/"Meus documentos"
            outra.mkdir()
            pessoal = outra/"amostra.txt"
            pessoal.write_text("preservar", encoding="utf8")
            nsis(exe, "/S /TESTE /D="+str(outra), 4)
            if list(outra.iterdir()) != [pessoal] or pessoal.read_text("utf8") != "preservar":
                raise ValueError("O instalador gravou em uma pasta já ocupada.")
            nsis(exe, "/S /TESTE /D="+str(p))
            conferir(p, manifesto, True)
            nsis(exe, "/S /TESTE /D="+str(p), 4)
            exercitar(p, True, args.grupos)
            marcador = p/"app/arquivo pessoal de teste.txt"
            marcador.write_text("preservar", encoding="utf8")
            nsis(p/"Desinstalar.exe", "/S _?="+str(p))
            ficam = {item for item in p.rglob("*") if item.is_file()}
            if ficam != {marcador, p/"Desinstalar.exe"} or marcador.read_text("utf8") != "preservar":
                raise ValueError("O desinstalador não preservou o arquivo de teste ou deixou resíduos.")
            (p/"instalado.txt").write_text("AdStudioLocal-1", encoding="ascii")
            for nome in ("app/dist/assets/nova.js", "app.anterior/app/server.js", "app.troca/estado.json",
                         "app.new-1/server.js", "app.backup/pessoal.txt"):
                (p/nome).parent.mkdir(parents=True, exist_ok=True)
                (p/nome).write_text("{}", encoding="utf8")
            import _winapi  # só existe no Windows
            _winapi.CreateJunction(str(outra), str(p/"app.anterior/atalho"))
            nsis(p/"Desinstalar.exe", "/S _?="+str(p))
            if {i.name for i in p.iterdir()} != {"Desinstalar.exe", "app.backup"}:
                raise ValueError("O desinstalador deixou restos de uma atualização pelo botão ou apagou uma pasta pessoal.")
            if not (p/"app.backup/pessoal.txt").is_file() or pessoal.read_text("utf8") != "preservar":
                raise ValueError("O desinstalador apagou um arquivo pessoal.")
            print("Instalação, caminho longo, pasta ocupada, bloqueio de sobrescrita, remoção seletiva e remoção após atualização OK", flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--estagio", required=True, type=Path)
    cli.add_argument("--destino", required=True, type=Path)
    cli.add_argument("--tipo", choices=["portatil", "instalador", "ambos"], default="ambos")
    cli.add_argument("--grupos", action="store_true")
    testar(cli.parse_args())
