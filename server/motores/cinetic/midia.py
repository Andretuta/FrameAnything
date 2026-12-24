"""Entradas locais da montagem e mixagem sincronizada pelo mapa de cortes."""
import json
import math
import subprocess as sp
from pathlib import Path

import numpy as np
from PIL import Image
import stage

DEMUX = {".mp4": "mov", ".m4a": "mov", ".webm": "matroska", ".wav": "wav",
         ".aac": "aac", ".mp3": "mp3", ".ogg": "ogg", ".flac": "flac"}
IMAGENS = {".jpg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def entrada(caminho):
    # O nome é gerado pelo servidor. Nenhum manifesto, rede ou arquivo externo.
    demux = DEMUX[caminho.suffix]
    return ["-protocol_whitelist", "file", "-f", demux,
            *(["-enable_drefs", "0", "-use_absolute_path", "0"] if demux == "mov" else []),
            "-i", str(caminho)]


def inspecionar(pasta, item):
    id_ = item["id"]
    caminho = (pasta / item["nome"]).resolve(strict=True)
    if caminho.parent != pasta or caminho.stem != id_ or not caminho.is_file():
        raise ValueError("MIDIA")
    info = {"tipo": item["tipo"], "caminho": caminho, "audio": False}
    if item["tipo"] == "imagem":
        with Image.open(caminho, formats=[IMAGENS[caminho.suffix]]) as img:
            if img.width * img.height > 48_000_000 or getattr(img, "is_animated", False):
                raise ValueError("IMAGEM")
            img.verify()
        return info
    probe = json.loads(sp.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_type,codec_name,width,height,duration,color_transfer:stream_disposition=attached_pic:format=duration",
        "-of", "json", *entrada(caminho)
    ], timeout=30))
    streams = probe.get("streams", [])
    duracao = float(probe["format"].get("duration") or 0)
    video = next((s for s in streams if s["codec_type"] == "video" and
                  not s.get("disposition", {}).get("attached_pic")), None)
    info["audio"] = any(s["codec_type"] == "audio" for s in streams)
    if (item["tipo"] == "video") != bool(video) or (not video and not info["audio"]):
        raise ValueError("MIDIA")
    if not math.isfinite(duracao) or duracao <= 0:
        raise ValueError("DURACAO")
    if video:
        if video.get("color_transfer") in ("arib-std-b67", "smpte2084"):
            raise ValueError("HDR")
        if video.get("codec_name") not in ("h264", "vp8", "vp9", "av1", "hevc") or not (
                0 < video.get("width", 0) * video.get("height", 0) <= 33_554_432):
            raise ValueError("VIDEO")
    info["duracao"] = duracao
    return info


def trecho(info, inicio, n, volume):
    """Mesma repetição da prévia. Seleciona a primeira faixa de som do clipe."""
    periodo = max(1, round(info["duracao"] * stage.RATE))
    ponto = round(inicio * stage.RATE) % periodo
    repete = n + ponto > periodo
    # Repetir no domínio de amostras evita acumular o preenchimento do AAC a
    # cada volta de um clipe curto. Uma volta ocupa, no máximo, o trecho pedido.
    bloco = min(n, periodo - ponto)
    if repete and periodo > n:
        return np.concatenate((trecho(info, ponto / stage.RATE, bloco, volume),
                               trecho(info, 0, n - bloco, volume)))
    total = periodo if repete else n
    posicao = 0 if repete else ponto / stage.RATE
    audio = sp.check_output([
        "ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-xerror", "-threads", "2",
        "-ss", str(posicao), *entrada(info["caminho"]),
        "-map", "0:a:0", "-vn", "-t", str(total / stage.RATE),
        "-af", "aresample=48000:async=1:first_pts=0", "-ar", str(stage.RATE),
        "-ac", "2", "-f", "f32le", "pipe:1"
    ], timeout=max(45, math.ceil(n / stage.RATE)))
    dados = np.frombuffer(audio, dtype="<f4").reshape(-1, 2)
    if not np.isfinite(dados).all():
        raise ValueError("AUDIO")
    onda = np.zeros((total, 2), dtype="f4")
    onda[:len(dados)] = dados[:total] * (volume / 100)
    if not repete:
        return onda
    return np.resize(np.roll(onda, -ponto, axis=0), (n, 2))


def entrada_sonora(nivel):
    # Mesmo oscilador e envelope de sonsEstudio.js. A fase é a integral da frequência.
    t = np.arange(round(.15 * stage.RATE)) / stage.RATE
    k = math.log(110 / 430) / .14
    fase = 430 * np.expm1(k * np.minimum(t, .14)) / k + np.maximum(t - .14, 0) * 110
    pico = .0012 * nivel
    ganho = np.where(t <= .008, pico * t / .008,
                     pico * (.00003 / pico) ** np.clip((t - .008) / .132, 0, 1))
    return (np.sin(2 * math.pi * fase) * ganho).astype("f4")[:, None]


def mixar(m, arquivos, cortes, quadros, sem_som, conferir):
    fps = m["fps"]
    n = round(quadros * stage.RATE / fps)
    trilha = m.get("trilha")
    nivel = m.get("visual", {}).get("efeitosSonoros", 0)
    vol = m.get("volumeTrilha", 65)
    cama = np.zeros((n, 2), dtype="f4")
    if sem_som:
        return cama, [], True
    if trilha and vol:
        cama = trecho(arquivos[trilha["id"]], 0, n, vol)
    for c, de, ate in zip(m["cenas"], cortes, [*cortes[1:], quadros], strict=True):
        conferir()
        if c.get("som") == "mudo" or not c.get("volume", 100):
            continue
        arq = c["segundo"] if c.get("som") == "segundo" and c["fonte"] == "dupla" else c["arquivo"]
        if not arq or not arquivos[arq["id"]]["audio"]:
            continue
        a, b = round(de * stage.RATE / fps), round(ate * stage.RATE / fps)
        parte = trecho(arquivos[arq["id"]], c["inicio"], b-a, c.get("volume", 100))
        stage._fade(parte, .003, .003)
        cama[a:b] += parte
    notas = []
    if nivel:
        nota = entrada_sonora(nivel)
        notas = [(frame, nota) for frame in cortes]
    return cama, notas, not notas and not np.any(cama)
