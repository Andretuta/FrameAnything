"""Monta dependências privadas do aplicativo. Não instala nada no sistema."""
import argparse
from contextlib import contextmanager
import hashlib
from pathlib import Path
import json
import os
import sys
import tempfile
from urllib.request import urlopen
import zipfile

BASE = Path(__file__).resolve().parents[1] / "recursos" / "protecao"
RAPID = "971d7d5f223a7a808662229df1ef69893809d8457d834e6373d3854bc1782cbf"
DML = {
    "311": "96642a787e5a6f33bf043521c0f06eb1eb663f6b830e5862a2026d03f9c90543",
    "312": "f2ecb68b7b7b259d2ef3112ae760149f9b5a1e7c0fbb73d539da6250a648a614",
    "313": "2f1031cb2281e5b27cca9efe0b9399317c7286e4d226f7a79d4ab79bbd94d19e",
    "314": "51d86bb949488e572b00422f344990a4a81d982416d73b6c0e4ced2bcd423d19",
}
CUDA = {
    "311": "c2a698659271c28220b3f56fe9b63f70eae3b3c36afa544201bf750b929a36dc",
    "312": "eb0e38f0c1ef3b76ae0081c8e51eed20dd8925aa916f0fc6f9b8b17d05610e99",
    "313": "bbdaa73f9055fb2a177425edbed651a1843a6239f9d5430e284f4e5f65440a33",
    "314": "af9dd7ef92d94c75e5523cf070e180f3d8cdbb2fc007dcea97ba71b03e3b96d6",
}


@contextmanager
def pacote(nome, versao, resumo, cache):
    if cache:
        for item in cache.glob(nome.replace("-", "_") + "-" + versao + "-*.whl"):
            with item.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != resumo:
                    continue
                f.seek(0)
                with zipfile.ZipFile(f) as arquivo:
                    yield arquivo
                return
    with urlopen("https://pypi.org/pypi/" + nome + "/" + versao + "/json", timeout=30) as resposta:
        meta = next((x for x in json.load(resposta)["urls"] if x["digests"]["sha256"] == resumo), None)
    if not meta or not meta["url"].startswith("https://files.pythonhosted.org/"):
        raise ValueError("Origem inesperada")
    # A edição CUDA já supera 250 MB. Ler por blocos evita truncamento e
    # mantém o consumo de memória baixo mesmo sem cache no primeiro preparo.
    tamanho = meta.get("size")
    if type(tamanho) is not int or not 0 < tamanho <= 512 * 1024**2:
        raise ValueError("Tamanho inesperado da dependência.")
    with tempfile.TemporaryFile() as f:
        hash_arquivo = hashlib.sha256()
        with urlopen(meta["url"], timeout=90) as resposta:
            while parte := resposta.read(1024 * 1024):
                if f.tell() + len(parte) > tamanho:
                    raise ValueError("A dependência excedeu o tamanho informado.")
                hash_arquivo.update(parte)
                f.write(parte)
        if f.tell() != tamanho or hash_arquivo.hexdigest() != resumo:
            raise ValueError("A dependência diverge da versão conferida.")
        f.seek(0)
        with zipfile.ZipFile(f) as arquivo:
            yield arquivo


def preparar(destino, sistema, py, cache):
    windows = sistema == "win32"
    ort = "onnxruntime-directml" if windows else "onnxruntime-gpu"
    sha = (DML if windows else CUDA)[py]
    destino.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destino) as tmp:
        with pacote("rapidocr-onnxruntime", "1.4.4", RAPID, cache) as z:
            for tipo in ("det", "rec"):
                nome = f"ch_PP-OCRv4_{tipo}_infer.onnx"
                dados = z.read("rapidocr_onnxruntime/models/" + nome)
                p = Path(tmp) / "modelos" / nome
                p.parent.mkdir(exist_ok=True)
                p.write_bytes(dados)
        with pacote(ort, "1.24.4", sha, cache) as z:
            for f in z.namelist():
                if f.startswith("onnxruntime/") and not f.startswith(("onnxruntime/tools/", "onnxruntime/quantization/",
                        "onnxruntime/transformers/", "onnxruntime/datasets/", "onnxruntime/backend/")):
                    z.extract(f, Path(tmp) / "runtime")
        for nome in ("modelos", "runtime"):
            pasta = destino / nome
            if pasta.exists():
                for novo in (Path(tmp) / nome).rglob("*"):
                    if novo.is_file():
                        anterior = pasta / novo.relative_to(Path(tmp) / nome)
                        if not anterior.is_file() or novo.read_bytes() != anterior.read_bytes():
                            raise ValueError("Existe outra versão. Use uma nova pasta de empacotamento.")
            else:
                os.rename(Path(tmp) / nome, pasta)
    print("Proteção preparada para", sistema, "CPython", py, ort, "1.24.4")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--destino", type=Path, default=BASE)
    parser.add_argument("--sistema", choices=["linux", "win32"], default=sys.platform)
    parser.add_argument("--py", choices=list(DML), default="%d%d" % sys.version_info[:2])
    parser.add_argument("--cache", type=Path)
    args = parser.parse_args()
    preparar(args.destino, args.sistema, args.py, args.cache)
