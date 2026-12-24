"""Varre telas sintéticas conhecidas pelo mesmo caminho de proteção da gravação.

Requer os modelos e a placa local. Não abre o navegador, não consulta a
campanha e não usa números das mídias pessoais. O teste de pixels do MP4 é
separado, em qa_grupos.py.
"""
import base64
from itertools import product
import io
import os
from pathlib import Path
import sys
import tempfile
from time import perf_counter

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAIZ = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(RAIZ/"server/motores/cinetic"), str(RAIZ/"scripts"), str(RAIZ)]

from protecao import Protecao
from qa_grupos import tela

FORMATOS = (
    "+55 (11) 90000-0000", "11900000000", "(11) 90000 0000", "11 90000.0000",
    "+55 11 90000-0000", "11  90000   0000", "1190000-0000",
)
FONTES = (("arial.ttf", "segoeui.ttf", "calibri.ttf") if os.name == "nt"
          else ("DejaVuSans.ttf", "DejaVuSerif.ttf", "DejaVuSansMono.ttf"))
TAMANHOS = (14, 18, 22, 28, 34)


def exemplo(claro, tamanho, estilo, j):
    imagem = tela(luz=claro, txt=None)
    fonte = ImageFont.truetype(FONTES[estilo], tamanho)
    caneta = ImageDraw.Draw(imagem)
    posicao = (92, 300 if j % 2 else 1100)
    paleta = ("#075e54", "#23304a", "#506a6a") if claro else ("#28d09c", "#e2cd78", "#c3dbed")
    # Verdade de referência obtida do desenho antes de aplicar o desfoque.
    caixa = caneta.textbbox(posicao, FORMATOS[j], font=fonte, anchor="lt")
    caneta.text(posicao, FORMATOS[j], font=fonte, fill=paleta[estilo], anchor="lt")
    if estilo == 1:
        imagem = imagem.filter(ImageFilter.GaussianBlur(.68))
    if estilo == 2:
        jpeg = io.BytesIO()
        imagem.save(jpeg, "JPEG", quality=58)
        jpeg.seek(0)
        with Image.open(jpeg) as foto:
            imagem = foto.convert("RGB")
    buf = io.BytesIO()
    imagem.save(buf, "PNG", compress_level=1)
    return {"id": "tela", "png": base64.b64encode(buf.getvalue()).decode("ascii")}, caixa


def executar():
    fonte = {"id": "tela", "tipo": "imagem", "protegido": True}
    pedido = {
        "protecao": {"modo": "numeros", "lacre": "teste"},
        "plano": {"mapa": [{"frame": 0}]},
        "video": {"montagem": {"cenas": [{"fonte": "grupo", "arquivo": fonte}]}},
    }
    prot = Protecao(pedido, {"tela": fonte})
    prot.detector.preparar(lambda: None)
    inicio = perf_counter()
    erros = []
    total = precos = cupons = integrais = 0
    for caso in product((True, False), TAMANHOS, range(len(FONTES)), range(len(FORMATOS))):
        quadro, (_, topo, _, fim) = exemplo(*caso)
        # Sem favorecimento por máscaras do quadro anterior.
        prot.reiniciar()
        bandas = prot.cobrir(0, [quadro])[0]["faixas"]
        total += 1
        integrais += prot.sem_leitura
        if not any(t <= topo and b >= fim for t, b in bandas):
            erros.append(caso)
        precos += int(all(t >= 260 or b <= 235 for t, b in bandas))
        cupons += int(all(t >= 883 or b <= 860 for t, b in bandas))
    print(f"{total} telas em {perf_counter()-inicio:.2f} s. Falhas de cobertura: {len(erros)}. "
          f"Sem leitura: {integrais}. Preços e cupons sem sobreposição: {precos} e {cupons}.")
    if erros or integrais or precos != total or cupons != total:
        raise AssertionError(f"Revise a cobertura, a leitura e os exemplos. Casos sem cobertura: {erros[:10]}")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as pasta:
        os.environ["PANDORA_DADOS"] = pasta
        from pandora.nucleo.util import TravaGPU
        with TravaGPU("AdStudio · proteção de telas sintéticas"):
            executar()
