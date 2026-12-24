"""Gera e relê .tar.gz e .deb. Só manipula os bytes, sem iniciar Linux."""
from contextlib import contextmanager
import gzip
import hashlib
import io
from pathlib import Path, PurePosixPath
import tarfile

from lancadores import BASE, VERSAO

EXECUTAVEIS = frozenset({
    "AdStudio", "app/runtime/bin/node", "app/runtime/bin/ffmpeg", "app/runtime/bin/ffprobe",
    "app/runtime/python/bin/python3.13", "app/runtime/codex/bin/codex",
    "app/runtime/python/lib/python3.13/site-packages/playwright/driver/node",
    "app/runtime/codex/bin/codex-code-mode-host", "app/runtime/codex/codex-path/rg",
    "app/runtime/codex/codex-resources/bwrap",
})


def itens(pasta, instalado):
    prefixo = "./opt/adstudio/" if instalado else "AdStudio/"
    obrigatorios = set(EXECUTAVEIS)
    saida = {}
    for arq in sorted(pasta.rglob("*")):
        if not arq.is_file():
            continue
        nome = arq.relative_to(pasta).as_posix()
        if nome in obrigatorios:
            obrigatorios.remove(nome)
            with arq.open("rb") as entrada:
                inicio = entrada.read(20)
                if nome == "AdStudio":
                    if not inicio.startswith(b"#!/bin/sh\n"):
                        raise ValueError("Formato inválido no iniciador")
                elif not (inicio.startswith(b"\x7fELF\x02\x01") and inicio[18:20] == b"\x3e\0"):
                    raise ValueError("Arquivo fora da arquitetura x86-64: " + nome)
        elif arq.suffix in (".dll", ".exe", ".pyd", ".cmd"):
            raise ValueError("Item exclusivo do Windows: " + nome)
        saida[prefixo + nome] = arq, (0o755 if nome in EXECUTAVEIS else 0o644)
    if obrigatorios:
        raise ValueError("Faltam programas: " + str(obrigatorios))
    if instalado:
        saida[prefixo+"instalado.txt"] = b"AdStudioLocal-1\n", 0o644
        desktop = (BASE/"linux/adstudio.desktop").read_text("utf8").replace("\r\n", "\n").encode()
        saida["./usr/share/applications/adstudio.desktop"] = desktop, 0o644
        saida["./usr/share/icons/hicolor/scalable/apps/adstudio.svg"] = pasta/"app/marca.svg", 0o644
        saida["./usr/share/doc/adstudio-local/copyright"] = pasta/"app/LICENSE.md", 0o644
    return saida


def tamanho(origem):
    return len(origem) if isinstance(origem, bytes) else origem.stat().st_size


def abrir(origem):
    return io.BytesIO(origem) if isinstance(origem, bytes) else origem.open("rb")


def empacotar(destino, itens):
    with gzip.GzipFile(filename="", fileobj=destino, mode="wb", compresslevel=2, mtime=0) as gz:
        with tarfile.open(mode="w|", fileobj=gz, format=tarfile.GNU_FORMAT, bufsize=1024*1024) as pacote:
            pastas = set()
            for nome, (origem, modo) in itens.items():
                partes = nome.split("/")
                for i in range(1, len(partes)):
                    prefixo = "/".join(partes[:i])
                    if prefixo == "." or prefixo in pastas:
                        continue
                    pasta = tarfile.TarInfo(prefixo + "/")
                    pasta.type, pasta.mode = tarfile.DIRTYPE, 0o755
                    pacote.addfile(pasta)
                    pastas.add(prefixo)
                ficha = tarfile.TarInfo(nome)
                ficha.mode, ficha.size = modo, tamanho(origem)
                with abrir(origem) as f:
                    pacote.addfile(ficha, f)


@contextmanager
def membro_ar(saida, nome):
    # Cabeçalho ar de 60 bytes. A medida é inserida após a compactação
    # para evitar outra cópia das bibliotecas de GPU no disco de compilação.
    inicio = saida.tell()
    saida.write(b" " * 60)
    yield
    fim = saida.tell()
    n = fim - inicio - 60
    linha = f"{nome:<16}{0:<12}{0:<6}{0:<6}{'100644':<8}{n:<10}`\n".encode("ascii")
    if len(linha) != 60:
        raise ValueError("Membro maior que o permitido pelo ar")
    saida.seek(inicio)
    saida.write(linha)
    saida.seek(fim)
    if n % 2:
        saida.write(b"\n")


def controle(itens):
    kib = sum((tamanho(f)+1023)//1024 for f, _ in itens.values())
    texto = f"""Package: adstudio-local
Version: {VERSAO}~previa1
Architecture: amd64
Section: video
Priority: optional
Maintainer: FrameAnything <adstudio@localhost.invalid>
Installed-Size: {kib}
Depends: libc6 (>= 2.28), libstdc++6, libgcc-s1, libgomp1, libatomic1, zlib1g, libsecret-tools, xdg-utils, chromium | chromium-browser | google-chrome-stable | microsoft-edge-stable
Description: FrameAnything local video studio
 Write scripts, edit scenes and export video locally. Preview release.
 Includes Node, Codex, Python, FFmpeg and phone number protection.
 Export requires a supported NVIDIA GPU, drivers and hardware acceleration.
"""
    return {"./control": (texto.encode("utf8"), 0o644)}


def gerar(arquivo, lista, instalado):
    with arquivo.open("xb") as f:
        if not instalado:
            empacotar(f, lista)
            return
        f.write(b"!<arch>\n")
        with membro_ar(f, "debian-binary"):
            f.write(b"2.0\n")
        with membro_ar(f, "control.tar.gz"):
            empacotar(f, controle(lista))
        with membro_ar(f, "data.tar.gz"):
            empacotar(f, lista)


def validar_tar(origem, itens):
    vistos = set()
    with gzip.GzipFile(fileobj=origem, mode="rb") as gz:
        with tarfile.open(mode="r|", fileobj=gz, bufsize=1024*1024) as leitor:
            for m in leitor:
                if m.uid or m.gid or m.name.startswith("/") or ".." in PurePosixPath(m.name).parts:
                    raise ValueError(m.name)
                if m.isdir() and m.mode == 0o755:
                    continue
                if not m.isfile() or m.name not in itens or m.name in vistos:
                    raise ValueError("Entrada inesperada: "+m.name)
                ref, modo = itens[m.name]
                if m.mode != modo or m.size != tamanho(ref):
                    raise ValueError("Metadados inválidos: "+m.name)
                with abrir(ref) as a, leitor.extractfile(m) as b:
                    # O objeto de extração por fluxo não suporta seek.
                    dig = hashlib.sha256()
                    while parte := b.read(1024*1024):
                        dig.update(parte)
                    if hashlib.file_digest(a, "sha256").digest() != dig.digest():
                        raise ValueError("Conteúdo divergente: "+m.name)
                vistos.add(m.name)
        if gz.read().strip(b"\0") or len(vistos) != len(itens):
            raise ValueError("Conteúdo adicional ou faltante no tar")


class Trecho:
    """Limita o descompactador ao membro ar, deixando de fora o byte de alinhamento."""
    def __init__(self, arquivo, tamanho):
        self.arquivo, self.saldo = arquivo, tamanho

    def read(self, n=-1):
        buf = self.arquivo.read(self.saldo if n < 0 else min(n, self.saldo))
        self.saldo -= len(buf)
        return buf


def conferir(arquivo, lista, instalado):
    with arquivo.open("rb") as f:
        if not instalado:
            validar_tar(f, lista)
            return
        if f.read(8) != b"!<arch>\n":
            raise ValueError("Cabeçalho deb inválido")
        for nome in ("debian-binary", "control.tar.gz", "data.tar.gz"):
            dados = f.read(60)
            if dados[:16].strip() != nome.encode() or dados[58:60] != b"`\n":
                raise ValueError("Membro deb inválido")
            n = int(dados[48:58])
            inicio = f.tell()
            if nome == "debian-binary":
                if n != 4 or f.read(n) != b"2.0\n":
                    raise ValueError("Versão deb inválida")
            elif nome == "control.tar.gz":
                if n > 128*1024:
                    raise ValueError("Controle maior que o previsto")
                validar_tar(io.BytesIO(f.read(n)), controle(lista))
            else:
                if inicio + n + n%2 != arquivo.stat().st_size:
                    raise ValueError("Tamanho incorreto no deb")
                validar_tar(Trecho(f, n), lista)
            f.seek(inicio+n)
            if n%2 and f.read(1) != b"\n":
                raise ValueError("Separador inválido")
        if f.read(1):
            raise ValueError("Dados não previstos após o deb")
