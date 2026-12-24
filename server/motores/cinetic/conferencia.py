"""Só libera o conjunto depois de reabrir, decodificar e medir os arquivos finais."""
import json
import math
import struct
import subprocess as sp

import numpy as np
from PIL import Image

import stage


def indice_no_inicio(arquivo):
    limite = arquivo.stat().st_size
    with arquivo.open("rb") as fonte:
        while fonte.tell() + 8 <= limite:
            inicio = fonte.tell()
            tamanho, tipo = struct.unpack(">I4s", fonte.read(8))
            if tamanho == 1:
                tamanho, = struct.unpack(">Q", fonte.read(8))
            if tamanho < 8 or inicio + tamanho > limite or tipo == b"mdat":
                return False
            if tipo == b"moov":
                return True
            fonte.seek(inicio + tamanho)
    return False


def medir(arquivo, segundos):
    scan = sp.run(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-xerror",
                   "-i", str(arquivo), "-map", "0:a:0", "-vn", "-filter_threads", "2",
                   "-af", "loudnorm=I=-14:TP=-1.8:LRA=10:print_format=json",
                   "-f", "null", "-"], stderr=sp.PIPE, check=True,
                  timeout=max(60, math.ceil(segundos)))
    log = scan.stderr.decode(errors="replace")
    stats = json.loads(log[log.rindex("{"):log.rindex("}")+1])
    nivel, pico = float(stats["input_i"]), float(stats["input_tp"])
    if nivel == pico == -math.inf:
        return None, None
    if not all(map(math.isfinite, (nivel, pico))):
        raise ValueError("NIVEL")
    return nivel, pico


def miniatura(imagem):
    return np.asarray(Image.fromarray(imagem).resize((128, 128), Image.Resampling.BOX))


def comparar(arquivo, referencias, segundos):
    # Decodifica a faixa inteira na placa. Lê os cortes e amostras da composição
    # depois de H.264 e conversão de cores. Não basta um arquivo de tamanho > 0.
    posicoes = sorted(referencias)
    selecionar = "+".join("eq(n\\," + str(i) + ")" for i in posicoes)
    dados = sp.check_output([
        "ffmpeg", "-hide_banner", "-v", "error", "-nostdin", "-xerror",
        "-hwaccel", "cuda", "-hwaccel_output_format", "cuda", "-i", str(arquivo),
        "-map", "0:v:0", "-an", "-filter_threads", "2",
        "-vf", "hwdownload,format=nv12,select=" + selecionar + ",scale=128:128:in_color_matrix=bt709:flags=area",
        "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"
    ], timeout=max(60, math.ceil(segundos*2)))
    quadros = np.frombuffer(dados, dtype=np.uint8).reshape(len(posicoes), 128, 128, 3)
    erros = [np.mean(np.abs(rgb.astype(np.int16)-referencias[i])) for rgb, i in zip(quadros, posicoes)]
    if max(erros) > 9:
        raise ValueError("IMAGEM_FINAL")
    return round(float(max(erros)), 3)


def conferir_mp4(arquivo, largura, altura, fps, quadros, referencias, silencio):
    segundos = quadros / fps
    if not indice_no_inicio(arquivo):
        raise ValueError("ARQUIVO")
    stage._check_picture(arquivo, segundos, fps)
    streams = json.loads(sp.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,profile,codec_type,pix_fmt,color_space,color_range,width,height,channels,sample_rate,duration,nb_frames",
        "-of", "json", str(arquivo)
    ], timeout=30))["streams"]
    v, a = streams
    if (v["codec_name"], v["width"], v["height"], v["pix_fmt"], v["color_space"],
        v["color_range"], int(v["nb_frames"])) != ("h264", largura, altura, "yuv420p", "bt709", "tv", quadros):
        raise ValueError("IMAGEM_FINAL")
    if (a["codec_name"], a["channels"], int(a["sample_rate"])) != ("aac", 2, stage.RATE):
        raise ValueError("SOM_FINAL")
    if abs(float(a["duration"]) - segundos) > .024:
        raise ValueError("SINCRONIA")
    erro = comparar(arquivo, referencias, segundos)
    lufs, pico = medir(arquivo, segundos)
    if silencio != (lufs is None):
        raise ValueError("SOM_FINAL")
    if not silencio and (abs(lufs + 14) > .5 or pico >= -1):
        raise ValueError("NIVEL")
    return {"largura": largura, "altura": altura, "fps": fps, "quadros": quadros,
            "segundos": segundos, "lufs": lufs, "pico": pico, "som": not silencio,
            "amostras": len(referencias), "erroMaximo": erro, "bytes": arquivo.stat().st_size}
