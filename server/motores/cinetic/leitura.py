"""Leitura CUDA contínua de MP4 privado cujo relógio pode ser provado antes da gravação."""
from fractions import Fraction
import json
import math
import subprocess as sp

import numpy as np
import psutil

from midia import entrada


def perfil(dados, fps):
    """Rejeição aqui conserva o leitor original. Depois de iniciar, um erro bloqueia a saída."""
    if fps not in (24, 30, 60) or len(dados["streams"]) != 1:
        return None
    s = dados["streams"][0]
    w, h = s["width"], s["height"]
    n = int(s["nb_frames"])
    if (s["codec_name"] != "h264" or s["pix_fmt"] != "yuv420p" or s["field_order"] != "progressive"
            or not (0 < min(w,h) and 720 <= max(w,h) <= 2160) or w%2 or h%2
            or s.get("sample_aspect_ratio", "1:1") != "1:1"
            or s.get("color_space", "bt709") != "bt709" or s.get("color_range", "tv") != "tv"
            or s.get("color_transfer", "bt709") != "bt709" or s.get("color_primaries", "bt709") != "bt709"
            or s.get("side_data_list") or s.get("disposition", {}).get("attached_pic")
            or Fraction(s["start_time"]) or not 0 < n <= fps*180
            or Fraction(s["avg_frame_rate"]) != fps or Fraction(s["r_frame_rate"]) != fps
            or abs(Fraction(s["duration"]) - Fraction(n,fps)) > Fraction(1,10**6)
            or abs(Fraction(dados["format"]["duration"]) - Fraction(n,fps)) > Fraction(1,10**6)):
        return None
    # Os pacotes podem vir em ordem de decodificação. Conferir a apresentação
    # inteira evita confiar apenas na média ou confundir um corte com uma lacuna.
    passo = 1 / (Fraction(s["time_base"]) * fps)
    pacotes = dados["packets"]
    if (passo <= 0 or passo.denominator != 1 or len(pacotes) != n
            or any(p["duration"] != passo for p in pacotes)
            or sorted(p["pts"] for p in pacotes) != [i*int(passo) for i in range(n)]):
        return None
    return w, h, n


def ha_memoria(cenas):
    # Reserva para a cópia de trabalho do decodificador e para o compositor.
    # A fonte de uma tela dupla pode ocupar dois decodificadores em paralelo.
    simultaneas = 2 if any(c["fonte"]=="dupla" for c in cenas) else 1
    return psutil.virtual_memory().available >= (512 + simultaneas*1024)*1024**2


def abrir(caminho, fps):
    if caminho.suffix != ".mp4":
        return None
    try:
        campos = ("stream=width,height,codec_name,pix_fmt,sample_aspect_ratio,color_space,color_range,"
                  "color_transfer,color_primaries,field_order,time_base,r_frame_rate,avg_frame_rate,start_time,"
                  "nb_frames,duration:stream_side_data=rotation:stream_disposition=attached_pic:"
                  "packet=pts,duration:format=duration")
        info = sp.check_output(["ffprobe","-v","error","-select_streams","v","-read_intervals","%+#10801",
                                "-show_entries",campos,"-of","json",*entrada(caminho)],
                               timeout=10, stderr=sp.DEVNULL)
        p = perfil(json.loads(info),fps)
        return Leitor(caminho, fps, *p) if p else None
    except (OSError, sp.SubprocessError, TypeError, ValueError, KeyError, ArithmeticError):
        return None


class Leitor:
    def __init__(self, caminho, fps, w, h, n):
        self.caminho, self.fps, self.n = caminho, fps, n
        self.formato = (h,w,3)
        self.proc = self.rgb = None
        self.indice = -1

    def fechar(self):
        if self.proc is not None:
            if self.proc.poll() is None:
                self.proc.kill()
            self.proc.stdout.close()
            self.proc.wait(timeout=10)
        self.proc = self.rgb = None
        self.indice = -1

    def quadro(self, tempo, conferir):
        if type(tempo) not in (float,int) or not math.isfinite(tempo) or tempo < 0:
            raise ValueError("PROTECAO")
        # Mesmo avanço de meio milissegundo que posicionarMidia.js.
        d = self.n/self.fps
        alvo = math.floor(min(tempo % d + .0005, d-.000001)*self.fps)
        if alvo < self.indice:
            self.fechar()
        if self.proc is None:
            filtro = "hwdownload,format=nv12,scale=in_color_matrix=bt709:flags=bilinear+accurate_rnd+full_chroma_int"
            cmd = ["ffmpeg","-nostdin","-hide_banner","-v","error","-xerror","-hwaccel","cuda",
                   "-hwaccel_output_format","cuda",*entrada(self.caminho),"-an","-map","0:v:0",
                   "-filter_threads","1","-vf",filtro,"-fps_mode","passthrough",
                   "-pix_fmt","rgb24","-f","rawvideo","pipe:1"]
            self.rgb = np.empty(self.formato, np.uint8)
            self.proc = sp.Popen(cmd, stdout=sp.PIPE, stderr=sp.DEVNULL)
        while self.indice < alvo:
            conferir()
            if self.proc.stdout.readinto(self.rgb) != self.rgb.nbytes:
                raise ValueError("PROTECAO")
            self.indice += 1
        if alvo == self.n-1 and (self.proc.stdout.read(1) or self.proc.wait(timeout=10)):
            raise ValueError("PROTECAO")
        return self.rgb
