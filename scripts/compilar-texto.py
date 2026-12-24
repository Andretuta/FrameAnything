"""Compilação opcional para mantenedores. Não exige Cargo, registro ou rede."""
from pathlib import Path
import argparse
import subprocess as sp
import sys
import tempfile
import shutil

raiz = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--destino",type=Path,default=raiz/"recursos"/"protecao"/"nativo")
parser.add_argument("--linux-sysroot", type=Path, help="Biblioteca padrão do mesmo rustc para x86_64-unknown-linux-gnu")
args = parser.parse_args()
destino = args.destino.resolve()
destino.mkdir(parents=True, exist_ok=True)
windows = sys.platform == "win32" and args.linux_sysroot is None
nome = "texto.dll" if windows else "libtexto.so"
with tempfile.TemporaryDirectory() as tmp:
    obj = Path(tmp) / "texto.o"
    opcoes = ["--target", "x86_64-unknown-linux-gnu", "--sysroot", str(args.linux_sysroot)] if args.linux_sysroot else []
    sp.run(["rustc", *opcoes, "--edition=2021", "--emit=obj", "--crate-type=lib", "-O",
            "-C", "panic=abort", "-C", "relocation-model=pic",
            "-o", str(obj), str(raiz/"nativo"/"texto.rs")], check=True)
    if sys.platform == "win32":
        rust = Path(sp.check_output(["rustc","--print","sysroot"], text=True).strip())
        lld = rust/"lib"/"rustlib"/"x86_64-pc-windows-msvc"/"bin"/"rust-lld.exe"
    if windows:
        sp.run([str(lld), "-flavor", "link", "/dll", "/noentry", "/nodefaultlib", "/Brepro",
                "/export:preparar_rgb_v1", "/export:regioes_v1", "/export:cobrir_png_v1", "/out:"+nome, str(obj)], cwd=tmp, check=True)
    elif sys.platform == "win32":
        sp.run([str(lld), "-flavor", "gnu", "-shared", "-z", "defs", "-z", "noexecstack",
                "-o", nome, str(obj)], cwd=tmp, check=True)
    else:
        sp.run(["cc","-shared","-nostdlib","-Wl,-z,defs,-z,noexecstack","-o",nome,str(obj)], cwd=tmp, check=True)
    # Publica somente uma biblioteca completa. Se outro processo estiver usando
    # a DLL no Windows, a versão ativa permanece intacta.
    with tempfile.TemporaryDirectory(dir=destino) as etapa:
        pronto = Path(etapa)/nome
        shutil.copyfile(Path(tmp)/nome, pronto)
        pronto.replace(destino/nome)
    print(nome, (destino/nome).stat().st_size, "bytes")
