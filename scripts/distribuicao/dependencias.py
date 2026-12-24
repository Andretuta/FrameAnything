"""Monta somente o ambiente de execução. Não usa npm install, pip ou scripts de terceiros."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tarfile
import zipfile

from fontes import FONTES, obter

RAIZ = Path(__file__).resolve().parents[2]


def seguro(pasta, nome):
    partes = PurePosixPath(nome).parts
    if not partes or nome.startswith("/") or "\\" in nome or ":" in nome or ".." in partes:
        raise ValueError("Nome de arquivo inválido no pacote")
    p = pasta.joinpath(*partes)
    if not p.resolve().is_relative_to(pasta.resolve()):
        raise ValueError("Destino fora do pacote")
    return p


def copiar(pasta, nome, origem):
    destino = seguro(pasta, nome)
    destino.parent.mkdir(parents=True, exist_ok=True)
    with destino.open("xb") as f:
        shutil.copyfileobj(origem, f, 1024 * 1024)


def extrair(arquivo, pasta, selecionar):
    if arquivo.suffix in (".whl", ".zip"):
        with zipfile.ZipFile(arquivo) as z:
            for item in z.infolist():
                if item.is_dir():
                    continue
                destino = selecionar(item.filename)
                if destino:
                    with z.open(item) as entrada:
                        copiar(pasta, destino, entrada)
        return
    with tarfile.open(arquivo, "r|*") as t:
        for item in t:
            if not item.isfile():
                continue
            destino = selecionar(item.name)
            if destino:
                with t.extractfile(item) as entrada:
                    copiar(pasta, destino, entrada)


def modulos(lock):
    def achar(raiz, nome):
        pasta = PurePosixPath(raiz)
        for pai in [pasta, *pasta.parents]:
            if pai.name != "node_modules":
                caminho = (pai / "node_modules" / nome).as_posix()
                if caminho in lock:
                    return caminho
        raise ValueError("Dependência ausente no lock: " + nome)

    fila = [achar("", p) for p in ["express", "@modelcontextprotocol/sdk", "@primno/dpapi", "ajv"]]
    nomes = set()
    while fila:
        chave = fila.pop()
        if chave in nomes:
            continue
        nomes.add(chave)
        pkg = lock[chave]
        for dep in {*pkg.get("dependencies", {}), *pkg.get("peerDependencies", {})}:
            if not pkg.get("peerDependenciesMeta", {}).get(dep, {}).get("optional"):
                fila.append(achar(chave, dep))
    return sorted(nomes)


def dependencias_node(cache, pasta, so):
    lock = json.loads((RAIZ/"package-lock.json").read_text("utf-8"))["packages"]
    chaves = modulos(lock)
    def npm(chave):
        meta = lock[chave]
        url = meta["resolved"]
        alg, b64 = meta["integrity"].split("-", 1)
        if alg != "sha512" or not url.startswith("https://registry.npmjs.org/"):
            raise ValueError("Confira a origem de " + chave)
        hs = base64.b64decode(b64, validate=True).hex()
        # Diferentes níveis da árvore podem usar o mesmo pacote.
        tag = "npm-" + hs
        FONTES[tag] = {"url": url, alg: hs, "nome": tag + ".tgz"}
        return obter(tag, cache/"npm")
    def selecionar(n):
        if not n.startswith("package/"):
            return None
        rel = n[len("package/"):]
        if rel.startswith(("tests/", "test/", "coverage/", "node_modules/", "docs/", "examples/", ".github/")):
            return None
        if rel.startswith("prebuilds/") and (so != "win32" or not rel.startswith("prebuilds/win32-x64/")):
            return None
        if rel.endswith((".map", ".d.ts", ".d.cts", ".d.mts")):
            return None
        return rel
    entradas = {}
    for chave in chaves:
        entradas[lock[chave]["integrity"]] = chave
    with ThreadPoolExecutor(5) as pool:
        fontes = dict(zip(entradas, pool.map(npm, entradas.values())))
    creditos = []
    for chave in chaves:
        meta = lock[chave]
        extrair(fontes[meta["integrity"]], seguro(pasta, chave), selecionar)
        creditos.append({k: meta.get(k) for k in ("version", "license", "resolved", "integrity")} | {"modulo": chave})
    (pasta/"licencas/modulos.json").write_text(json.dumps(creditos, indent=2), "utf8")
    print("Módulos de produção validados:", len(chaves), flush=True)


def arquivo_codex(n):
    item = PurePosixPath(n)
    if n.startswith("package/vendor/") and len(item.parts) > 3:
        rel = "/".join(item.parts[3:])
        # As funções de voz do CLI são opcionais. O estúdio usa seu próprio áudio.
        if not rel.startswith("codex-resources/voice/") and "voice-host" not in rel:
            return "codex/" + rel
    if n == "package/README.md":
        return "licencas/Codex-README.md"


def ambiente(cache, pasta, so):
    win = so == "win32"
    ext = ".exe" if win else ""
    site = "python/Lib/site-packages/" if win else "python/lib/python3.13/site-packages/"
    def selecionar(tipo, n):
        item = PurePosixPath(n)
        if "__pycache__" in item.parts or n.endswith((".pyc", ".pyo")):
            return None
        if tipo == "python":
            if win:
                return "python/" + n
            if n == "python/bin/python3.13" or (n.startswith("python/lib/") and "/site-packages/" not in n):
                return n
        elif tipo == "node":
            if n.split("/", 1)[-1] in ("node.exe", "bin/node"):
                return "bin/node" + ext
            if item.name == "LICENSE" and len(item.parts) == 2:
                return "licencas/node-LICENSE"
        elif tipo == "ffmpeg":
            if item.name in ("ffmpeg" + ext, "ffprobe" + ext):
                return "bin/" + item.name
            if item.name.upper().startswith(("LICENSE", "COPYING", "BUILD", "README")):
                return "licencas/ffmpeg/" + item.name
        elif tipo == "codex":
            return arquivo_codex(n)
        elif tipo.startswith("wheel-nvidia-"):
            if re.search(r"/lib/[\w.-]+\.so[\d.]*$", n):
                return "cuda/" + item.name
            if "LICENSE" in item.name.upper() or "NOTICE" in item.name.upper():
                return "licencas/" + tipo + "/" + item.name
        elif tipo.startswith("wheel-"):
            if n.endswith((".pyc", ".pyo", ".cmd")) or "/tests/" in n or n.startswith("tests/"):
                return None
            if ".data/" in n:
                return None
            return site + n
    for chave in sorted(k for k in FONTES if k.endswith("-" + so)):
        tipo = chave.removesuffix("-" + so)
        fonte = obter(chave, cache)
        if "-cp313t-" in fonte.name:
            raise ValueError("O Python empacotado exige ABI estável ou cp313 convencional")
        extrair(fonte, pasta, lambda n: selecionar(tipo, n))
        print("Preparado", chave, flush=True)
    if win:
        (pasta/"python/python313._pth").write_bytes(b"python313.zip\n.\nLib/site-packages\nimport site\n")
    for k in ("aviso-codex-todos", "licenca-codex-todos"):
        caminho = obter(k, cache)
        shutil.copyfile(caminho, pasta/"licencas"/caminho.name)
    versoes = {k: v for k, v in FONTES.items() if k.endswith(("-" + so, "-todos"))}
    (pasta/"licencas/dependencias.json").write_text(json.dumps(versoes, indent=2), "utf8")
    for f in ("ffmpeg", "ffprobe", "node"):
        if not (pasta/"bin"/(f+ext)).is_file():
            raise ValueError("Falta o binário " + f)
    if not (pasta/"codex/bin"/("codex"+ext)).is_file():
        raise ValueError("Falta o Codex")
    if not win:
        for nome in ("libcudnn.so.9", "libcublas.so.12", "libnvrtc-builtins.so.12.9", "libnvrtc.so.12"):
            if not (pasta/"cuda"/nome).is_file():
                raise ValueError("Componente CUDA ausente: " + nome)
