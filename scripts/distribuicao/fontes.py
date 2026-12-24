"""Cache de dependências de compilação. Nunca executa o que baixa."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest
from http.client import IncompleteRead, RemoteDisconnected
import json
from pathlib import Path
import socket
from tempfile import NamedTemporaryFile
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, unquote
from urllib.request import urlopen, Request
import argparse
import shutil

FONTES = json.loads(Path(__file__).with_name("dependencias.json").read_text("utf-8"))
OFICIAIS = {"files.pythonhosted.org", "www.python.org", "github.com", "nodejs.org", "registry.npmjs.org",
            "raw.githubusercontent.com"}


def falha_transitoria(erro):
    if isinstance(erro, HTTPError):
        return erro.code in (408, 500, 502, 503, 504)
    if isinstance(erro, URLError):
        erro = erro.reason
    return (isinstance(erro, (TimeoutError, ConnectionResetError, ConnectionAbortedError, IncompleteRead, RemoteDisconnected))
            or isinstance(erro, socket.gaierror) and erro.errno == socket.EAI_AGAIN)


def baixar_arquivo(url, destino):
    # Reinicie do byte zero só em falha de transporte. A assinatura é conferida
    # fora deste laço e uma divergência nunca dispara outro download.
    for tentativa in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "FrameAnything-build/1.1"}), timeout=60) as resposta:
                if urlsplit(resposta.geturl()).scheme != "https":
                    raise ValueError("Transporte inválido")
                shutil.copyfileobj(resposta, destino, 1024*1024)
                return
        except (OSError, IncompleteRead) as erro:
            if isinstance(erro, HTTPError):
                erro.close()
            if tentativa == 2 or not falha_transitoria(erro):
                raise
            destino.seek(0)
            destino.truncate()
            sleep(2 ** tentativa)


def obter(chave, cache):
    item = FONTES[chave]
    url = item["url"]
    destino = urlsplit(url)
    if destino.scheme != "https" or destino.hostname not in OFICIAIS:
        raise ValueError("Origem inválida")
    nome = item.get("nome", Path(unquote(destino.path)).name)
    if Path(nome).name != nome or nome in ("", ".", "..") or ":" in nome or "\\" in nome:
        raise ValueError("Nome de pacote inválido")
    pasta = cache.resolve()
    pasta.mkdir(parents=True, exist_ok=True)
    arq = pasta/nome
    alg = "sha512" if "sha512" in item else "sha256"

    def conferir(p):
        with p.open("rb") as f:
            if file_digest(f, alg).hexdigest() != item[alg]:
                raise ValueError("Assinatura de conteúdo incorreta em "+nome)

    if arq.exists():
        conferir(arq)
        return arq
    if shutil.disk_usage(pasta).free < 1_500_000_000:
        raise OSError("Reserve ao menos 1,5 GB além do cache.")
    with NamedTemporaryFile(dir=pasta, delete=False) as tmp:
        novo = Path(tmp.name)
        try:
            baixar_arquivo(url, tmp)
            tmp.close()
            conferir(novo)
            novo.replace(arq)
        finally:
            tmp.close()
            novo.unlink(missing_ok=True)
    return arq


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("--so", choices=["linux", "win32"])
    parser.add_argument("--cuda", action="store_true")
    args = parser.parse_args()

    def baixar(k):
        try:
            p = obter(k, args.cache)
            print(k, p.stat().st_size, flush=True)
            return True
        except Exception as e:
            print(k, "falha", type(e).__name__, getattr(e,"code",""), flush=True)
            return False
    with ThreadPoolExecutor(3) as pool:
        resultados = list(pool.map(baixar,[k for k in FONTES if (not args.so or k.endswith(("-"+args.so, "-todos")))
                           and (args.cuda or not k.startswith("wheel-nvidia-"))]))
    if not all(resultados):
        raise SystemExit(1)
