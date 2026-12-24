"""Captura de revisão: até 5 quadros reais da prévia do editor, só para cenas de arte.
Entrada JSON privada na primeira linha. Os quadros saem em JPEG pelo stdout e nunca
são gravados em disco. Nenhuma mídia, arquivo externo ou rede entra na página.
"""
import base64
import io
import json
import os
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
PASTA = Path.cwd().resolve()
os.environ["PANDORA_DADOS"] = str(PASTA)
sys.path[:0] = [str(BASE), str(BASE.parents[2])]
FORMATOS = {"9:16": (1080, 1920), "4:5": (1080, 1350), "16:9": (1920, 1080)}
LADO = 720
LIMITE = 200 * 1024
pai = None
fase = "iniciando"


def evento(etapa, **dados):
    global fase
    fase = etapa
    print(json.dumps(dict(etapa=etapa, **dados), allow_nan=False), flush=True)


def conferir():
    if (PASTA / ".cancelar").exists() or pai is None or not pai.is_running():
        raise InterruptedError("CANCELADO")


def validar(pedido):
    # A camada JS já confere com as regras do editor. Aqui só a fronteira mínima:
    # arte pura, sem arquivo de mídia em nenhuma cena, e até 5 quadros inteiros.
    frames, video = pedido.get("frames"), pedido.get("video")
    if (type(frames) is not list or not 1 <= len(frames) <= 5 or
            any(type(f) is not int or f < 0 for f in frames)):
        raise ValueError("QUADRO")
    m = video.get("montagem") if type(video) is dict else None
    if (type(m) is not dict or m.get("formato") not in FORMATOS or type(m.get("cenas")) is not list or
            not m["cenas"] or m.get("trilha") or
            any(type(c) is not dict or c.get("fonte") != "arte" or c.get("arquivo") or c.get("segundo")
                for c in m["cenas"])):
        raise ValueError("CENA")
    return video, frames


def jpeg(png):
    """PNG da tela → base64 JPEG puro, maior lado 720 px, até 200 KiB, sem EXIF."""
    from PIL import Image
    with Image.open(io.BytesIO(png)) as bruta:
        imagem = bruta.convert("RGB")
    # Tela de cor única: página sem pintura, contexto perdido ou cena apagada.
    if all(b - a < 4 for a, b in imagem.getextrema()):
        raise ValueError("VAZIO")
    imagem.thumbnail((LADO, LADO), Image.Resampling.LANCZOS)
    for qualidade in (85, 75, 62, 50, 38):
        saida = io.BytesIO()
        imagem.save(saida, "JPEG", quality=qualidade, optimize=True)
        if saida.tell() <= LIMITE:
            return base64.b64encode(saida.getvalue()).decode("ascii")
    raise ValueError("CAPTURA")


def capturar(pedido):
    global pai
    import psutil
    from pandora.nucleo.util import TravaGPU
    from composicao import ORIGEM, navegador, servir

    pai = psutil.Process().parent()
    video, frames = validar(pedido)
    dist = Path(pedido["dist"]).resolve()
    if not (dist / "quadro.html").is_file():
        raise RuntimeError("INTERFACE")
    largura, altura = FORMATOS[video["montagem"]["formato"]]
    evento("esperando_placa")
    with TravaGPU("FrameAnything · captura de revisão"):
        conferir()
        evento("capturando")
        with navegador() as browser:
            contexto = browser.new_context(viewport={"width": largura, "height": altura},
                                           device_scale_factor=1, locale="pt-BR", service_workers="block")
            try:
                # Mesmo roteador do gravador: só quadro.html e o pacote local; o resto aborta.
                contexto.route("**/*", lambda r: servir(dist, r))
                pagina = contexto.new_page()
                pagina.set_default_timeout(20000)
                pagina.goto(ORIGEM + "/quadro.html", wait_until="load")
                placa = pagina.evaluate("""() => {
                  const gl = document.createElement("canvas").getContext("webgl2");
                  const ext = gl?.getExtension("WEBGL_debug_renderer_info");
                  const chip = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
                  gl?.getExtension("WEBGL_lose_context")?.loseContext();
                  return chip;
                }""")
                if not placa:
                    raise RuntimeError("WEBGL")
                if not re.search("NVIDIA", placa, re.I) or re.search("swiftshader|llvmpipe|software", placa, re.I):
                    raise RuntimeError("GPU")
                plano = pagina.evaluate("v => window.composicao.revisar(v)", video)
                if any(f >= plano["quadros"] for f in frames):
                    raise ValueError("QUADRO")
                devtools = contexto.new_cdp_session(pagina)
                for i, frame in enumerate(frames):
                    conferir()
                    if pagina.evaluate("f => window.composicao.mostrar(f, null)", frame) != []:
                        raise ValueError("CENA")
                    tela = devtools.send("Page.captureScreenshot", {
                        "format": "png", "fromSurface": True, "captureBeyondViewport": False})
                    evento("quadro", indice=i, jpeg=jpeg(base64.b64decode(tela["data"])))
            finally:
                contexto.close()
    evento("pronto")


if __name__ == "__main__":
    try:
        capturar(json.loads(sys.stdin.buffer.readline(2_000_000)))
    except Exception as erro:
        # Nunca transmitir textos de exceção: podem conter roteiro ou caminhos.
        causa = str(erro)
        codigo = causa if causa.isupper() and causa.isidentifier() and len(causa) <= 24 else (
            {"iniciando": "DEPENDENCIAS", "esperando_placa": "GPU"}.get(fase, "CAPTURA"))
        if type(erro).__module__.startswith("playwright"):
            codigo = next((c for c in ("WEBGL", "TEMPO", "FONTE", "TAMANHO", "CENA", "QUADRO", "ESBOCO")
                           if c in causa), "CHROME" if fase == "capturando" else "CAPTURA")
        evento("erro", codigo=codigo)
        sys.exit(1)
