"""Pré-processamento idêntico com a biblioteca opcional ou apenas com NumPy."""
import ctypes
import os
from pathlib import Path
import sys

import numpy as np

MEDIA = np.array([.485, .456, .406], np.float32) * 255
FATOR = 1 / (np.array([.229, .224, .225], np.float32) * 255)


def numpy_rgb(pixels, lote):
    h, w = pixels.shape[:2]
    for i in range(3):
        plano = lote[0, i, :h, :w]
        np.subtract(pixels[:, :, 2-i], MEDIA[i], out=plano, dtype=np.float32)
        plano *= FATOR[i]


def _biblioteca():
    if os.environ.get("ESTUDIO_QA_NUMPY") == "1":
        raise OSError("Referência NumPy")
    nome = "texto.dll" if sys.platform == "win32" else "libtexto.so"
    biblioteca = Path(__file__).resolve().parents[3] / "recursos" / "protecao" / "nativo" / nome
    return ctypes.CDLL(str(biblioteca))


def nativo():
    try:
        func = _biblioteca().preparar_rgb_v1
        func.argtypes = [ctypes.c_void_p, ctypes.c_size_t]*2 + [ctypes.c_size_t]*4
        func.restype = ctypes.c_int

        def converter(rgb, lote):
            if (rgb.ndim != 3 or rgb.shape[2] != 3 or not rgb.flags.c_contiguous or rgb.dtype != np.uint8 or
                    lote.ndim != 4 or lote.shape[:2] != (1, 3) or lote.dtype != np.float32 or
                    not lote.flags.c_contiguous or not lote.flags.writeable or np.shares_memory(rgb, lote)):
                raise ValueError("PROTECAO")
            if func(rgb.ctypes.data, rgb.nbytes, lote.ctypes.data, lote.size,
                    rgb.shape[1], rgb.shape[0], lote.shape[3], lote.shape[2]) != 1:
                raise ValueError("PROTECAO")

        # Uma versão incompatível, ausente ou imprecisa usa o caminho portátil.
        padrao = np.arange(3*257*2, dtype=np.uint8).reshape(2, 257, 3)
        ref = np.zeros((1, 3, 3, 288), dtype=np.float32)
        teste = np.zeros_like(ref)
        numpy_rgb(padrao, ref)
        converter(padrao, teste)
        if np.array_equal(ref, teste):
            return converter
    except (OSError, AttributeError, ValueError):
        pass
    return None


preparar_rgb = nativo() or numpy_rgb


def regioes_nativas():
    """Valida a segunda operação separadamente. DLLs antigas ainda servem para RGB."""
    try:
        func = _biblioteca().regioes_v1
        func.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_size_t,
                         ctypes.c_void_p, ctypes.c_size_t]
        func.restype = ctypes.c_int

        def localizar(mascara):
            if (mascara.ndim != 2 or mascara.dtype != np.bool_ or not mascara.flags.c_contiguous
                    or not 1 <= min(mascara.shape) <= max(mascara.shape) <= 4096):
                raise ValueError("PROTECAO")
            h, w = mascara.shape
            linha = (w + 1) // 2
            limite = min(120_000, linha * h)
            blocos = np.empty((limite + 2 * linha, 5), dtype=np.uint32)
            n = func(mascara.ctypes.data, mascara.nbytes, w, h, blocos.ctypes.data, blocos.size)
            if not 0 <= n <= limite:
                raise ValueError("OCR_INCERTO")
            return list(map(tuple, blocos[:n, :4].tolist()))

        teste = np.zeros((13, 29), dtype=bool)
        teste[:3, :4] = teste[:3, 7:10] = teste[3:6, 4:7] = teste[8:, 20:] = True
        if localizar(teste) == [(0, 0, 10, 6), (20, 8, 29, 13)]:
            return localizar
    except (OSError, AttributeError, ValueError):
        pass
    return None


def filtro_nativo():
    try:
        f = _biblioteca().cobrir_png_v1
        f.argtypes = [ctypes.c_void_p, ctypes.c_size_t]*2 + [ctypes.c_size_t]*2 + [ctypes.c_void_p, ctypes.c_size_t]
        f.restype = ctypes.c_int

        def filtrar(rgb, faixas):
            h, w = rgb.shape[:2]
            pares = np.asarray(faixas, dtype=np.uint32)
            linhas = np.empty((h, 1 + 3*w), np.uint8)
            if f(rgb.ctypes.data, rgb.nbytes, linhas.ctypes.data, linhas.nbytes, w, h,
                 pares.ctypes.data, len(faixas)) != 1:
                raise ValueError("PROTECAO")
            return linhas

        teste = np.arange(27, dtype=np.uint8).reshape(3,3,3)
        if filtrar(teste, [[1,2]]).tolist() == [
            [1,0,1,2,3,3,3,3,3,3], [0,34,41,47,34,41,47,34,41,47], [1,18,19,20,3,3,3,3,3,3]]:
            return filtrar
    except (OSError, AttributeError, ValueError):
        pass
    return None


_filtrar = filtro_nativo()


def png_coberto(rgb, faixas):
    """A página recebe apenas a cópia protegida. Nenhum arquivo intermediário."""
    import struct
    import zlib
    if (rgb.ndim != 3 or rgb.shape[2] != 3 or rgb.dtype != np.uint8 or
            not rgb.flags.c_contiguous or not 1 <= min(rgb.shape[:2]) <= max(rgb.shape[:2]) <= 2160):
        raise ValueError("PROTECAO")
    h, w = rgb.shape[:2]
    anterior = 0
    for de, ate in faixas:
        if type(de) is not int or type(ate) is not int or not anterior <= de < ate <= h:
            raise ValueError("PROTECAO")
        anterior = ate
    if not _filtrar:
        import io
        from PIL import Image
        copia = rgb.copy()
        for de, ate in faixas:
            copia[de:ate] = (34,41,47)
        arquivo = io.BytesIO()
        Image.fromarray(copia).save(arquivo, format="PNG", compress_level=1)
        return arquivo.getvalue()

    def bloco(tipo, dados):
        corpo = tipo + dados
        return struct.pack(">I", len(dados)) + corpo + struct.pack(">I", zlib.crc32(corpo))

    cabecalho = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    comprimido = zlib.compress(_filtrar(rgb, faixas), 1)
    return (b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", cabecalho) +
            bloco(b"IDAT", comprimido) + bloco(b"IEND", b""))
