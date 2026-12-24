"""Composição em uma página isolada, na GPU. Nunca abre uma aba de uso pessoal."""
import base64
import io
import os
import re
import sys
from contextlib import contextmanager
from urllib.parse import urlsplit

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ORIGEM = "https://quadro.invalid"
TIPOS = {"css": "text/css", "js": "text/javascript", "html": "text/html",
         "woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "svg": "image/svg+xml"}


@contextmanager
def navegador():
    with sync_playwright() as pw:
        incluido = os.environ.get("ESTUDIO_NAVEGADOR")
        browser = pw.chromium.launch(
            channel=None if incluido else "chrome", executable_path=incluido,
            chromium_sandbox=True, headless=True, timeout=30000,
            args=["--enable-gpu", *(["--use-angle=d3d11"] if sys.platform == "win32" else []),
                  "--disable-software-rasterizer",
                  "--disable-background-networking", "--disable-component-update",
                  "--disable-background-timer-throttling", "--mute-audio", "--disable-extensions",
                  "--force-color-profile=srgb", "--no-first-run"])
        try:
            gpu = browser.new_browser_cdp_session().send("SystemInfo.getInfo")["gpu"]["featureStatus"]
            if any(not gpu.get(k, "").startswith("enabled") for k in ("gpu_compositing", "rasterization")):
                raise RuntimeError("GPU")
            yield browser
        finally:
            browser.close()


def servir(raiz, rota):
    # Não há servidor HTTP no trabalhador. O Chrome recebe apenas o pacote do
    # compositor. Imagens e vídeos são Blobs escolhidos por ID em outro canal.
    u = urlsplit(rota.request.url)
    nome = u.path[1:]
    if (u.scheme != "https" or u.netloc != "quadro.invalid" or
            not re.fullmatch(r"quadro\.html|assets/[\w.-]+\.(?:css|js|woff2?|ttf|svg)", nome)):
        rota.abort()
        return
    caminho = (raiz / nome).resolve()
    if not caminho.is_relative_to(raiz) or not caminho.is_file():
        rota.abort()
        return
    rota.fulfill(path=caminho, content_type=TIPOS[caminho.suffix[1:]])


@contextmanager
def palco(browser, raiz, video, arquivos, largura, altura, protecao=None, externas=None, conferir=None):
    contexto = browser.new_context(viewport={"width": largura, "height": altura},
                                    device_scale_factor=1, locale="pt-BR", service_workers="block")
    leitores = {}
    try:
        contexto.route("**/*", lambda r: servir(raiz, r))
        pagina = contexto.new_page()
        pagina.set_default_timeout(20000)
        pagina.goto(ORIGEM + "/quadro.html", wait_until="load")
        placa = pagina.evaluate("""() => {
          const gl = document.createElement("canvas").getContext("webgl2");
          const ext = gl?.getExtension("WEBGL_debug_renderer_info");
          if (!ext) return "";
          const chip = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          gl.getExtension("WEBGL_lose_context")?.loseContext();
          return chip;
        }""")
        if not re.search("NVIDIA", placa, re.I) or re.search("swiftshader|llvmpipe|software", placa, re.I):
            raise RuntimeError("GPU")
        privadas = protecao.privadas if protecao else {}
        if privadas and os.environ.get("ESTUDIO_LEITURA_GPU") == "1":
            from leitura import abrir, ha_memoria
            from pixels import png_coberto
            elegiveis = privadas if ha_memoria(video["montagem"]["cenas"]) else {}
            for k, tipo in elegiveis.items():
                conferir()
                if tipo == "video":
                    leitor = abrir(arquivos[k]["caminho"],video["montagem"]["fps"])
                    if leitor:
                        leitores[k] = leitor
        # No modo sequencial o original privado permanece no processo de proteção.
        visuais = {k: str(info["caminho"]) for k, info in arquivos.items()
                   if info["tipo"] != "audio" and k not in leitores}
        if visuais:
            pagina.locator("#fontes").set_input_files(list(visuais.values()))
        plano = pagina.evaluate("([v,ids,p,l]) => window.composicao.preparar(v,ids,p,l)",
                                [video, list(visuais), privadas, list(leitores)])
        devtools = contexto.new_cdp_session(pagina)

        def cena(_t, i):
            arte = externas(i) if externas else None
            quadros = pagina.evaluate("([i,arte]) => window.composicao.mostrar(i,arte)", [i,arte])
            if protecao:
                if leitores:
                    ativas = {q["id"] for q in quadros}
                    for k, leitor in leitores.items():
                        if k not in ativas:
                            leitor.fechar()
                    for q in quadros:
                        if q["id"] in leitores:
                            q["rgb"] = leitores[q["id"]].quadro(q["tempo"], conferir)
                faixas = protecao.cobrir(i, quadros)
                for quadro, item in zip(quadros, faixas, strict=True):
                    if "rgb" in quadro:
                        dados = png_coberto(quadro["rgb"], item["faixas"])
                        item["png"] = base64.b64encode(dados).decode("ascii")
                if faixas and pagina.evaluate("([i,p]) => window.composicao.cobrir(i,p)", [i, faixas]) != i:
                    raise ValueError("PROTECAO")
            elif quadros != []:
                raise ValueError("PROTECAO")
            captura = devtools.send("Page.captureScreenshot", {
                "format": "png", "fromSurface": True, "optimizeForSpeed": True,
                "captureBeyondViewport": False
            })
            with Image.open(io.BytesIO(base64.b64decode(captura["data"]))) as imagem:
                return np.asarray(imagem.convert("RGB"))

        yield plano, cena
    finally:
        for leitor in leitores.values():
            leitor.fechar()
        contexto.close()
