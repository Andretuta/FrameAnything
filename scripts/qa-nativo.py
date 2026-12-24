"""Compila o módulo de pixels num diretório descartável e exige a implementação Rust no teste."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

RAIZ = Path(__file__).resolve().parents[1]


def testar(pasta):
    windows = sys.platform == "win32"
    if not windows and sys.platform != "linux":
        raise RuntimeError("A verificação nativa requer Windows ou Linux.")
    nativo = pasta / "recursos/protecao/nativo"
    motor = pasta / "server/motores/cinetic"
    for destino in (nativo, motor, pasta / "scripts"):
        destino.mkdir(parents=True)
    for nome in ("pixels.py", "detector.py", "protecao.py"):
        shutil.copyfile(RAIZ / "server/motores/cinetic" / nome, motor / nome)
    alvo = pasta / "scripts/testar-protecao.py"
    shutil.copyfile(RAIZ / "scripts/testar-protecao.py", alvo)

    # O núcleo é no_std e não tem ponto de entrada. Não demanda Cargo nem pacotes externos.
    libdir = Path(subprocess.check_output(["rustc", "--print", "target-libdir"], text=True).strip())
    linker = libdir.parent / "bin" / ("rust-lld.exe" if windows else "rust-lld")
    objeto = pasta / "pixels.o"
    subprocess.run(["rustc", "--edition=2021", "--crate-type=lib", "--emit=obj",
                    "-C", "opt-level=3", "-C", "panic=abort", "-C", "relocation-model=pic",
                    RAIZ / "nativo/texto.rs", "-o", objeto], check=True, cwd=pasta)
    destino = nativo / ("texto.dll" if windows else "libtexto.so")
    flags = (["-flavor", "link", "/dll", "/noentry", "/nodefaultlib", "/export:preparar_rgb_v1", "/export:regioes_v1", "/export:cobrir_png_v1",
              "/out:" + str(destino)] if windows else
             ["-flavor", "gnu", "-shared", "--no-undefined", "-z", "noexecstack", "-o", destino])
    subprocess.run([linker, *flags, objeto], check=True, cwd=pasta)
    # O filho libera a DLL antes de limpar a pasta no Windows.
    subprocess.run([sys.executable, "-I", "-B", "-X", "utf8", alvo, "--exigir-nativo"],
                   cwd=pasta, check=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="frameanything-rust-") as temp:
        testar(Path(temp))
