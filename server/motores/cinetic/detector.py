"""PP-OCRv4 local, sem saída de texto ou de imagens. Executado sob TravaGPU."""
from collections import OrderedDict
import hashlib
import math
from pathlib import Path
import re
import sys
import unicodedata

import numpy as np
from PIL import Image
from pixels import preparar_rgb, regioes_nativas

RECURSOS = Path(__file__).resolve().parents[3] / "recursos" / "protecao"
MODELOS = {"det": "d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9",
           "rec": "48fc40f24f6d2a207a2b1091d3437eb3cc3eb6b676dc3ef9c37384005483683b"}
PROVEDOR = "DmlExecutionProvider" if sys.platform == "win32" else "CUDAExecutionProvider"
LOTE = 8


def dependencias():
    try:
        sys.path.insert(0, str(RECURSOS / "runtime"))
        import onnxruntime as ort
        ort.disable_telemetry_events()
        if ort.__version__ != "1.24.4" or PROVEDOR not in ort.get_available_providers():
            raise RuntimeError("OCR_GPU")
        modelos = {}
        for tipo, resumo in MODELOS.items():
            b = (RECURSOS / "modelos" / ("ch_PP-OCRv4_" + tipo + "_infer.onnx")).read_bytes()
            if hashlib.sha256(b).hexdigest() != resumo:
                raise ValueError("OCR_MODELO")
            modelos[tipo] = b
        return ort, modelos
    except (OSError, ImportError) as erro:
        raise RuntimeError("OCR_MODELO") from erro


def sessao(ort, dados):
    op = ort.SessionOptions()
    op.enable_mem_pattern = False
    op.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    op.log_severity_level = 3
    op.intra_op_num_threads = 1
    op.inter_op_num_threads = 1
    s = ort.InferenceSession(dados, sess_options=op, providers=[PROVEDOR])
    s.disable_fallback()
    if s.get_providers()[0] != PROVEDOR:
        raise RuntimeError("OCR_GPU")
    return s


def componentes_numpy(mascara):
    """Retângulos de segmentos conexos. Bordas direita e inferior exclusivas."""
    h, w = mascara.shape
    bordas = np.flatnonzero(np.diff(np.pad(mascara, ((0, 0), (1, 1))), axis=1))
    if len(bordas) > 240_000:
        raise ValueError("OCR_INCERTO")
    grupos, anterior = [], []
    linha = -2
    for a, b in bordas.reshape(-1, 2).tolist():
        y, l = divmod(a, w + 1)
        r = b % (w + 1)
        if y != linha:
            anterior = atual if y == linha + 1 else []
            linha, atual, primeiro = y, [], 0
        while primeiro < len(anterior) and anterior[primeiro][1] < l:
            primeiro += 1
        pai = None
        for i in range(primeiro, len(anterior)):
            x0, _, idx = anterior[i]
            if x0 > r:
                break
            while grupos[idx][4] != idx:
                idx = grupos[idx][4]
            if pai is None:
                pai = idx
            elif pai != idx:
                g = grupos[idx]
                g[4] = pai
                raiz = grupos[pai]
                raiz[0], raiz[1], raiz[2] = min(raiz[0], g[0]), min(raiz[1], g[1]), max(raiz[2], g[2])
        if pai is None:
            pai = len(grupos)
            grupos.append([l, y, r, y + 1, pai])
        else:
            g = grupos[pai]
            g[0], g[2], g[3] = min(g[0], l), max(g[2], r), y + 1
        atual.append((l, r, pai))
    return [(l, t, r, b) for i, (l, t, r, b, raiz) in enumerate(grupos)
            if i == raiz and r-l >= 3 and b-t >= 2 and (r-l)*(b-t) >= 10]


_regioes = regioes_nativas()


def componentes(mascara):
    if (_regioes is None or mascara.dtype != np.bool_ or mascara.ndim != 2 or
            min(mascara.shape) < 1 or max(mascara.shape) > 4096):
        return componentes_numpy(mascara)
    # Uma recusa por ruído é definitiva, inclusive com a biblioteca ativa.
    return _regioes(np.ascontiguousarray(mascara))


def agrupar(caixas):
    """Juntar DDD, prefixos e números partidos na mesma linha antes de ler."""
    if len(caixas) > 450:
        raise ValueError("OCR_INCERTO")
    linhas = []
    for l, t, r, b in sorted(caixas):
        for i, (x, y, fim, z) in enumerate(linhas):
            h = max(b-t, z-y)
            if (l-fim <= h*3.5 and abs(t+b-y-z) <= h*.85 and
                    min(b-t, z-y)*3 >= h and min(b, z) > max(t, y)):
                linhas[i] = (x, min(t, y), max(fim, r), max(z, b))
                break
        else:
            linhas.append((l, t, r, b))
    return linhas


def suspeita(texto, confianca, final=False):
    """Nunca devolver os caracteres. Na origem a regra é deliberadamente ampla."""
    frase = unicodedata.normalize("NFKC", texto).upper()
    digitos = sum(c.isdecimal() for c in frase)
    if digitos >= 7:
        return True
    parecido = re.sub(r"[ .:/()–—_\-]", "", frase)
    if digitos >= 2 and re.search(r"[\dOQIL|SBZ]{7,}", parecido):
        return True
    if final:
        return False
    if not texto.strip() or confianca < .82:
        return True
    if re.fullmatch(r"\s*(?:R\s*)?\$\s*\d{1,3}(?:[. ]\d{3})?[,\.]\d\d\s*", frase):
        return False
    return (digitos >= 3 or ("+" in frase and digitos > 0)
            or (digitos and confianca < .94) or bool(re.search(r"\(\s*\d\d\s*\)", frase)))


def ampliar(caixa, w, h, fator_x, fator_y):
    l, t, r, b = caixa
    sx = math.ceil((b-t)*fator_x) + 2
    sy = math.ceil((b-t)*fator_y) + 2
    return max(0, l-sx), max(0, t-sy), min(w, r+sx), min(h, b+sy)


class Detector:
    def __init__(self):
        ort, modelos = dependencias()
        try:
            self.det = sessao(ort, modelos["det"])
            self.rec = sessao(ort, modelos["rec"])
        except Exception as erro:
            raise RuntimeError("OCR_GPU") from erro
        self.alfabeto = [""] + self.rec.get_modelmeta().custom_metadata_map["character"].splitlines() + [" "]
        if len(self.alfabeto) != 6625:
            raise ValueError("OCR_MODELO")
        self.cache = OrderedDict()

    def preparar(self, conferir):
        # O DirectML pode compilar kernels na primeira inferência de cada forma.
        # Faça isso ainda na preparação, antes de reservar o Chrome e o NVENC
        # ou iniciar o limite de tempo por quadro. Só dados sintéticos, sem cache.
        if PROVEDOR != "DmlExecutionProvider":
            return
        for tamanho in ((736, 1280), (1280, 736)):
            conferir()
            self.localizar(Image.new("RGB", tamanho))
        conferir()
        list(self._ler(np.zeros((LOTE, 3, 48, 320), np.float32), 1))
        conferir()

    def localizar(self, imagem):
        w, h = imagem.size
        if min(w, h) < 64 or max(w, h) / min(w, h) > 4.5:
            raise ValueError("OCR_INCERTO")
        # Mesma forma entre quadros para evitar recompilar a rede no DirectML.
        dw, dh = (736, 1280) if h >= w else (1280, 736)
        tw, th = min(dw, round(dh*w/h)), min(dh, round(dw*h/w))
        pixels = np.asarray(imagem if imagem.size==(tw, th) else imagem.resize((tw, th), Image.Resampling.BILINEAR))
        lote = np.zeros((1, 3, dh, dw), dtype=np.float32)
        preparar_rgb(pixels, lote)
        mapa = self.det.run(None, {"x": lote})[0][0, 0]
        if mapa.shape != (dh, dw) or not np.isfinite(mapa).all():
            raise ValueError("OCR_INCERTO")
        caixas = agrupar(componentes(mapa[:th, :tw] > .12))
        if len(caixas) > 128:
            raise ValueError("OCR_INCERTO")
        return [(int(x*w/tw), int(y*h/th), math.ceil(r*w/tw), math.ceil(b*h/th)) for x, y, r, b in caixas]

    def _ler(self, lote, n):
        saida = self.rec.run(None, {"x": lote})[0][:n]
        if saida.ndim != 3 or saida.shape[-1] != len(self.alfabeto) or not np.isfinite(saida).all():
            raise ValueError("OCR_INCERTO")
        for probs, indices in zip(saida, saida.argmax(axis=2), strict=True):
            conservar = np.flatnonzero((indices != 0) & np.r_[True, indices[1:] != indices[:-1]])
            texto = "".join(self.alfabeto[i] for i in indices[conservar])
            certeza = float(probs[conservar, indices[conservar]].mean()) if len(conservar) else 0
            yield suspeita(texto, certeza), suspeita(texto, certeza, final=True)

    def analisar(self, imagem, *, todo_texto=False, final=False):
        caixas = self.localizar(imagem)
        w, h = imagem.size
        ocultar = []
        pendentes = []
        for caixa in caixas:
            l, t, r, b = caixa
            ampla = ampliar(caixa, w, h, 1.9, .86)
            if todo_texto:
                ocultar.append((0, ampla[1], w, ampla[3]))
                continue
            recorte = imagem.crop(ampliar(caixa, w, h, .46, .52))
            if b-t > (r-l)*1.55:
                recorte = recorte.transpose(Image.Transpose.ROTATE_90)
            largura = min(320, max(2, round(48*recorte.width/recorte.height)))
            rgb = np.asarray(recorte.resize((largura, 48), Image.Resampling.BILINEAR))
            chave = hashlib.sha256(rgb).digest()
            if chave in self.cache:
                self.cache.move_to_end(chave)
                if self.cache[chave][int(final)]:
                    ocultar.append(ampla)
            else:
                pendentes.append((ampla, chave, rgb))
        for i in range(0, len(pendentes), LOTE):
            grupo = pendentes[i:i+LOTE]
            lote = np.zeros((LOTE, 3, 48, 320), np.float32)
            for j, (_, _, rgb) in enumerate(grupo):
                lote[j, :, :, :rgb.shape[1]] = rgb[:, :, ::-1].transpose(2, 0, 1)
                parte = lote[j, :, :, :rgb.shape[1]]
                parte /= 127.5
                parte -= 1
            for (ampla, chave, _), risco in zip(grupo, self._ler(lote, len(grupo)), strict=True):
                if risco[int(final)]:
                    ocultar.append(ampla)
                self.cache[chave] = risco
                if len(self.cache) > 2048:
                    self.cache.popitem(last=False)
        return len(caixas), ocultar
