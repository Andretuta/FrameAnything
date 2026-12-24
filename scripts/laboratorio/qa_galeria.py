"""Utilitário de QA local para as amostras da galeria.

Abre exclusivamente os HTMLs internos em `scripts/laboratorio/galeria/{id}.html`
em ambiente isolado sem rede real (`https://quadro.invalid/` via `route.fulfill`),
usa o `navegador()` NVIDIA headless e `TravaGPU` do projeto, envia os 150 quadros
(30 fps, 5 s) por pipe contínuo ao FFmpeg NVENC em dois perfis VBR/CQ,
acrescenta áudio original apenas nas receitas indicadas, valida os fluxos e o
início rápido do MP4, extrai amostras (15/75/135) via CUDA,
calcula métricas por pixel com NumPy e gera capa WEBP do quadro 135.

Não grava vídeos na raiz do repositório e não escreve dados privados no relatório.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import math
import os
import re
import shutil
import struct
import subprocess as sp
import sys
import tempfile
import time
from contextlib import ExitStack
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[2]
GALERIA_DIR = RAIZ / "scripts" / "laboratorio" / "galeria"
FONTES_DIR = RAIZ / "interface" / "src" / "fontes"
FONTES_PREVIA_DIR = FONTES_DIR / "previa"
APFEL_FONTE = FONTES_DIR / "ApfelGrotezk-Mittel.woff2"
THREE_MODULE = RAIZ / "motores" / "palito-historia" / "motor" / "vendor" / "three.module.js"
CINETIC_DIR = RAIZ / "server" / "motores" / "cinetic"

ORIGEM = "https://quadro.invalid"
FPS = 30
QUADROS = 150
DURACAO_S = QUADROS / FPS
AMOSTRAS = (15, 75, 135)
QUADRO_CAPA = 135
ALVO_BYTES = (250_000, 500_000)

_NOME_FONTE_RE = re.compile(r"/fontes/([A-Za-z0-9._-]+\.woff2)")
_CODECS_CPU_PROIBIDOS = frozenset(
    {"libx264", "libx265", "libvpx", "libvpx-vp9", "libaom-av1", "libsvtav1", "libopenh264"}
)


@dataclass(frozen=True)
class ItemGaleria:
    id: str
    largura: int
    altura: int
    capa_largura: int
    capa_altura: int

    @property
    def dimensao_capa(self) -> tuple[int, int]:
        return (self.capa_largura, self.capa_altura)


@dataclass(frozen=True)
class PerfilCompressao:
    nome: str
    cq: int
    bitrate: str
    maxrate: str
    bufsize: str
    preset: str = "p7"
    gop: int = 150


VITRINE = json.loads((RAIZ / "scripts/distribuicao/vitrine.json").read_text("utf8"))
ITENS = {
    nome: ItemGaleria(nome, 1280, 720, 640, 360) if ficha["formato"] == "16:9"
    else ItemGaleria(nome, 720, 1280, 360, 640)
    for nome, ficha in VITRINE.items()
}
ORDEM_ITENS = tuple(ITENS)

# Dois perfis VBR/CQ em NVENC mirando 250-500 kB para 5 s (~400-800 kbps).
PERFIS: tuple[PerfilCompressao, ...] = (
    PerfilCompressao(nome="vbr500", cq=28, bitrate="500k", maxrate="650k", bufsize="1000k"),
    PerfilCompressao(nome="vbr680", cq=23, bitrate="680k", maxrate="820k", bufsize="1360k"),
)


def _garantir_caminhos_importacao() -> None:
    for pasta in (str(CINETIC_DIR), str(RAIZ)):
        if pasta not in sys.path:
            sys.path.insert(0, pasta)


def _arquivo_interno(caminho: Path, base: Path) -> Path | None:
    try:
        base_real = base.resolve(strict=True)
        alvo_real = caminho.resolve(strict=True)
    except OSError:
        return None
    if not alvo_real.is_relative_to(base_real) or not alvo_real.is_file():
        return None
    return alvo_real


def resolver_recurso(
    url: str,
    item_id: str,
    *,
    metodo: str = "GET",
    galeria_dir: Path = GALERIA_DIR,
    fontes_previa_dir: Path = FONTES_PREVIA_DIR,
    apfel_fonte: Path = APFEL_FONTE,
    three_module: Path = THREE_MODULE,
) -> tuple[Path, str] | None:
    """Resolve somente os recursos internos autorizados sob https://quadro.invalid/."""
    if item_id not in ITENS:
        return None
    if metodo.upper() not in ("GET", "HEAD"):
        return None
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc != "quadro.invalid" or u.query:
        return None

    caminho_url = u.path
    if caminho_url == f"/{item_id}.html":
        alvo = _arquivo_interno(galeria_dir / f"{item_id}.html", galeria_dir)
        return (alvo, "text/html; charset=utf-8") if alvo else None

    if caminho_url == "/three.module.js":
        alvo = _arquivo_interno(three_module, three_module.parent)
        return (alvo, "text/javascript; charset=utf-8") if alvo else None

    if caminho_url == "/fontes/ApfelGrotezk-Mittel.woff2":
        alvo = _arquivo_interno(apfel_fonte, apfel_fonte.parent)
        return (alvo, "font/woff2") if alvo else None

    m = _NOME_FONTE_RE.fullmatch(caminho_url)
    if m:
        nome = m.group(1)
        if ".." in nome:
            return None
        alvo = _arquivo_interno(fontes_previa_dir / nome, fontes_previa_dir)
        return (alvo, "font/woff2") if alvo else None

    return None


def _servir_rota(rota, item_id: str, bloqueadas: list[str]) -> None:
    req = rota.request
    resolvido = resolver_recurso(req.url, item_id, metodo=req.method)
    if resolvido is None:
        u = urlsplit(req.url)
        etiqueta = u.path if u.scheme == "https" and u.netloc == "quadro.invalid" else "externa"
        bloqueadas.append(etiqueta)
        rota.abort()
        return
    caminho, tipo = resolvido
    rota.fulfill(path=caminho, content_type=tipo)


def matar_arvore(proc: sp.Popen) -> None:
    """Encerra processo filho e descendentes, evitando processos remanescentes em erro."""
    if proc.poll() is not None:
        return
    try:
        import psutil

        raiz = psutil.Process(proc.pid)
        for p in [*raiz.children(recursive=True), raiz]:
            try:
                p.kill()
            except psutil.Error:
                pass
    except Exception:
        try:
            proc.kill()
        except OSError:
            pass
    try:
        proc.wait(timeout=10)
    except sp.TimeoutExpired:
        pass


def _rodar_seguro(cmd: list[str], *, timeout: float = 60.0) -> bytes:
    flags = getattr(sp, "CREATE_NO_WINDOW", 0)
    proc = sp.Popen(
        cmd,
        stdin=sp.DEVNULL,
        stdout=sp.PIPE,
        stderr=sp.PIPE,
        creationflags=flags,
    )
    try:
        saida, erro = proc.communicate(timeout=timeout)
    except BaseException:
        matar_arvore(proc)
        try:
            proc.communicate(timeout=5)
        except Exception:
            pass
        raise
    if proc.returncode != 0:
        detalhe = erro.decode("utf-8", errors="replace").strip()[-300:]
        raise RuntimeError(f"Falha ao executar {cmd[0]} (código {proc.returncode}): {detalhe}")
    return saida


def comando_nvenc(
    perfil: PerfilCompressao,
    largura: int,
    altura: int,
    destino: Path,
    fps: int = FPS,
) -> list[str]:
    """Monta o comando FFmpeg NVENC H.264/yuv420p/bt709 sem áudio e com faststart."""
    if largura <= 0 or altura <= 0 or largura % 2 or altura % 2 or fps <= 0:
        raise ValueError("DIMENSAO_INVALIDA")
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-v",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-video_size",
        f"{largura}x{altura}",
        "-framerate",
        str(fps),
        "-i",
        "pipe:0",
        "-an",
        "-filter_threads",
        "2",
        "-vf",
        (
            "scale=in_range=full:out_color_matrix=bt709:out_range=tv,"
            "format=yuv420p,setsar=1,"
            "setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709"
        ),
        "-color_range",
        "tv",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:v",
        "h264_nvenc",
        "-profile:v",
        "high",
        "-preset",
        perfil.preset,
        "-tune",
        "hq",
        # Reservar mais bits para cortes e contornos em movimento.
        "-multipass", "fullres", "-rc-lookahead", "32",
        "-bf", "3", "-b_ref_mode", "middle",
        "-temporal-aq", "1", "-spatial-aq", "1", "-aq-strength", "7",
        "-rc",
        "vbr",
        "-cq",
        str(perfil.cq),
        "-b:v",
        perfil.bitrate,
        "-maxrate",
        perfil.maxrate,
        "-bufsize",
        perfil.bufsize,
        "-g",
        str(perfil.gop),
        "-movflags",
        "+faststart",
        str(destino),
    ]
    if any(tok in _CODECS_CPU_PROIBIDOS for tok in cmd):
        raise RuntimeError("CODIFICADOR_CPU_PROIBIDO")
    return cmd


def comando_decodificar_amostras(mp4: Path, amostras: tuple[int, ...] = AMOSTRAS) -> list[str]:
    """Comando FFmpeg CUDA para decodificar somente os quadros de amostra na GPU."""
    selecionar = "+".join(f"eq(n\\,{i})" for i in amostras)
    return [
        "ffmpeg",
        "-hide_banner",
        "-v",
        "error",
        "-nostdin",
        "-xerror",
        "-hwaccel",
        "cuda",
        "-hwaccel_output_format",
        "cuda",
        "-i",
        str(mp4),
        "-map",
        "0:v:0",
        "-an",
        "-filter_threads",
        "2",
        "-vf",
        (
            f"hwdownload,format=nv12,select={selecionar},"
            "scale=in_color_matrix=bt709:flags=accurate_rnd+full_chroma_int"
        ),
        "-fps_mode",
        "passthrough",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "pipe:1",
    ]


class CodificadorPipe:
    """Gerencia um processo FFmpeg NVENC contínuo via stdin, sem processos órfãos."""

    def __init__(self, perfil: PerfilCompressao, largura: int, altura: int, destino: Path, fps: int = FPS):
        self.perfil = perfil
        self.largura = largura
        self.altura = altura
        self.destino = destino
        self.fps = fps
        self._tmp = destino.with_name(f".tmp-{destino.name}")
        self._proc: sp.Popen | None = None
        self._stderr = None
        self._fechado = False

    def __enter__(self) -> "CodificadorPipe":
        self._tmp.unlink(missing_ok=True)
        self._stderr = tempfile.TemporaryFile()
        cmd = comando_nvenc(self.perfil, self.largura, self.altura, self._tmp, self.fps)
        flags = getattr(sp, "CREATE_NO_WINDOW", 0)
        try:
            self._proc = sp.Popen(
                cmd,
                stdin=sp.PIPE,
                stdout=sp.DEVNULL,
                stderr=self._stderr,
                creationflags=flags,
            )
        except BaseException:
            self._stderr.close()
            self._stderr = None
            raise
        return self

    def escrever(self, quadro_bytes: memoryview | bytes) -> None:
        if self._proc is None or self._proc.stdin is None or self._fechado:
            raise RuntimeError("PIPE_FECHADO")
        self._proc.stdin.write(quadro_bytes)

    def _ler_stderr(self) -> str:
        if self._stderr is None:
            return ""
        try:
            self._stderr.seek(0)
            return self._stderr.read(4096).decode("utf-8", errors="replace").strip()[-300:]
        except OSError:
            return ""

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self._fechado = True
        proc = self._proc
        self._proc = None
        erro_final = None
        try:
            if proc is not None:
                if proc.stdin is not None:
                    try:
                        proc.stdin.close()
                    except OSError:
                        pass
                if exc_type is not None:
                    matar_arvore(proc)
                else:
                    try:
                        codigo = proc.wait(timeout=60)
                    except sp.TimeoutExpired:
                        matar_arvore(proc)
                        erro_final = RuntimeError(f"NVENC timeout no perfil {self.perfil.nome}")
                    else:
                        if codigo != 0:
                            detalhe = self._ler_stderr()
                            erro_final = RuntimeError(
                                f"NVENC falhou no perfil {self.perfil.nome} (código {codigo}): {detalhe}"
                            )
            if exc_type is not None or erro_final is not None:
                self._tmp.unlink(missing_ok=True)
            else:
                if not self._tmp.is_file() or self._tmp.stat().st_size == 0:
                    self._tmp.unlink(missing_ok=True)
                    erro_final = RuntimeError(f"MP4 vazio no perfil {self.perfil.nome}")
                else:
                    os.replace(self._tmp, self.destino)
        finally:
            if self._stderr is not None:
                try:
                    self._stderr.close()
                except OSError:
                    pass
                self._stderr = None
        if erro_final is not None and exc_type is None:
            raise erro_final


def indice_no_inicio(arquivo: Path) -> bool:
    """Retorna True se o átomo MP4 `moov` vier antes de `mdat` (+faststart)."""
    limite = arquivo.stat().st_size
    with arquivo.open("rb") as fonte:
        while fonte.tell() + 8 <= limite:
            inicio = fonte.tell()
            cab = fonte.read(8)
            if len(cab) < 8:
                return False
            tamanho, tipo = struct.unpack(">I4s", cab)
            if tamanho == 1:
                ext = fonte.read(8)
                if len(ext) < 8:
                    return False
                (tamanho,) = struct.unpack(">Q", ext)
            elif tamanho == 0:
                tamanho = limite - inicio
            if tamanho < 8 or inicio + tamanho > limite or tipo == b"mdat":
                return False
            if tipo == b"moov":
                return True
            fonte.seek(inicio + tamanho)
    return False


def validar_mp4_probe(
    probe: dict,
    largura: int,
    altura: int,
    *,
    faststart: bool,
    tamanho_bytes: int,
    fps: int = FPS,
    quadros: int = QUADROS,
    som: bool = False,
) -> dict:
    """Confere as faixas do exemplo e a duração de vídeo e áudio separadamente."""
    if not faststart:
        raise ValueError("FASTSTART_AUSENTE")
    if tamanho_bytes <= 0:
        raise ValueError("ARQUIVO_VAZIO")

    streams = probe.get("streams")
    if not isinstance(streams, list) or not streams:
        raise ValueError("SEM_STREAMS")

    audios = [s for s in streams if s.get("codec_type") == "audio"]
    if len(audios) != int(som):
        raise ValueError("AUDIO_AUSENTE_OU_DUPLICADO" if som else "AUDIO_PROIBIDO")
    if som:
        a = audios[0]
        if a.get("codec_name") != "aac" or a.get("channels") != 1 or str(a.get("sample_rate")) != "48000":
            raise ValueError("FORMATO_AUDIO")
        if (not math.isclose(float(a.get("duration", -1)), quadros / fps, abs_tol=0.001)
                or not math.isclose(float(a.get("start_time", -1)), 0, abs_tol=0.001)):
            raise ValueError("TEMPO_AUDIO")

    videos = [s for s in streams if s.get("codec_type") == "video"]
    if len(videos) != 1 or len(streams) != 1 + len(audios):
        raise ValueError("STREAMS_INESPERADOS")

    v = videos[0]
    if v.get("codec_name") != "h264":
        raise ValueError(f"CODEC_INVALIDO:{v.get('codec_name')}")
    if v.get("pix_fmt") != "yuv420p":
        raise ValueError(f"PIX_FMT_INVALIDO:{v.get('pix_fmt')}")
    if int(v.get("width") or 0) != largura or int(v.get("height") or 0) != altura:
        raise ValueError(f"RESOLUCAO_INVALIDA:{v.get('width')}x{v.get('height')}")
    if v.get("color_space") != "bt709" or v.get("color_range") != "tv":
        raise ValueError(f"COR_INVALIDA:{v.get('color_space')}/{v.get('color_range')}")

    nb_frames_raw = v.get("nb_frames")
    if nb_frames_raw in (None, "", "N/A") or int(nb_frames_raw) != quadros:
        raise ValueError(f"QUADROS_INVALIDOS:{nb_frames_raw}")

    try:
        fps_medido = float(Fraction(str(v.get("avg_frame_rate", "0"))))
    except (ValueError, ZeroDivisionError) as erro:
        raise ValueError("FPS_INVALIDO") from erro
    if not math.isclose(fps_medido, float(fps), rel_tol=1e-5):
        raise ValueError(f"FPS_INVALIDO:{fps_medido:g}")

    dur_raw = v.get("duration") or (probe.get("format") or {}).get("duration")
    if dur_raw in (None, "", "N/A"):
        raise ValueError("DURACAO_AUSENTE")
    duracao = float(dur_raw)
    esperado_s = quadros / fps
    if not math.isfinite(duracao) or abs(duracao - esperado_s) > 0.001:
        raise ValueError(f"DURACAO_INVALIDA:{duracao:.4f}")

    return {
        "codec": "h264",
        "pix_fmt": "yuv420p",
        "faststart": True,
        "largura": largura,
        "altura": altura,
        "fps": fps,
        "quadros": quadros,
        "duracao_s": round(duracao, 4),
        "faixas_audio": len(audios),
        "color_space": "bt709",
        "color_range": "tv",
        "bytes": int(tamanho_bytes),
        "kb": round(tamanho_bytes / 1000.0, 2),
        "kbps_medio": round((tamanho_bytes * 8.0) / duracao / 1000.0, 1),
        "dentro_alvo_250_500_kb": ALVO_BYTES[0] <= tamanho_bytes <= ALVO_BYTES[1],
    }


def incluir_som(arquivo: Path, trilha: Path) -> None:
    """A imagem já foi codificada na GPU. Apenas a faixa de som requer conversão."""
    with tempfile.TemporaryDirectory(dir=arquivo.parent) as pasta:
        novo = Path(pasta) / "final.mp4"
        _rodar_seguro([
            "ffmpeg", "-v", "error", "-nostdin", "-i", str(arquivo), "-i", str(trilha),
            "-map", "0:v:0", "-map", "1:a:0", "-map_metadata", "-1", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "72k", "-ar", "48000", "-ac", "1",
            "-movflags", "+faststart", str(novo),
        ])
        novo.replace(arquivo)


def validar_mp4(arquivo: Path, largura: int, altura: int, *, som: bool = False) -> dict:
    faststart = indice_no_inicio(arquivo)
    tamanho = arquivo.stat().st_size
    bruto = _rodar_seguro(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            str(arquivo),
        ],
        timeout=30.0,
    )
    probe = json.loads(bruto.decode("utf-8"))
    return validar_mp4_probe(
        probe,
        largura,
        altura,
        faststart=faststart,
        tamanho_bytes=tamanho,
        fps=FPS,
        quadros=QUADROS,
        som=som,
    )


def decodificar_amostras_cuda(
    mp4: Path,
    largura: int,
    altura: int,
    amostras: tuple[int, ...] = AMOSTRAS,
) -> dict[int, np.ndarray]:
    """Decodifica somente os quadros selecionados na GPU via CUDA."""
    dados = _rodar_seguro(comando_decodificar_amostras(mp4, amostras), timeout=60.0)
    esperado = len(amostras) * altura * largura * 3
    if len(dados) != esperado:
        raise ValueError(f"DECODIFICACAO_INCOMPLETA:{len(dados)}!={esperado}")
    quadros = np.frombuffer(dados, dtype=np.uint8).reshape((len(amostras), altura, largura, 3))
    return {indice: quadros[pos].copy() for pos, indice in enumerate(amostras)}


def metricas_quadro(original: np.ndarray, comprimido: np.ndarray) -> dict:
    """Calcula métricas simples por ponto comparando original e comprimido com NumPy."""
    if (
        original.ndim != 3
        or original.shape[2] != 3
        or original.shape != comprimido.shape
        or original.dtype != np.uint8
        or comprimido.dtype != np.uint8
    ):
        raise ValueError("DIMENSAO_METRICA")
    dif = np.abs(original.astype(np.int16) - comprimido.astype(np.int16))
    mae = float(dif.mean())
    p95 = float(np.percentile(dif, 95))
    max_abs = int(dif.max())
    mse = float(np.mean(dif.astype(np.float64) ** 2))
    rmse = math.sqrt(mse)
    psnr = None if mse == 0.0 else round(20.0 * math.log10(255.0 / rmse), 2)
    return {
        "mae": round(mae, 3),
        "p95_abs": round(p95, 3),
        "max_abs": max_abs,
        "rmse": round(rmse, 3),
        "psnr_db": psnr,
    }


def resumir_metricas(
    originais: dict[int, np.ndarray],
    decodificados: dict[int, np.ndarray],
    amostras: tuple[int, ...] = AMOSTRAS,
) -> dict:
    por_quadro = {str(i): metricas_quadro(originais[i], decodificados[i]) for i in amostras}
    maes = [m["mae"] for m in por_quadro.values()]
    rmses = [m["rmse"] for m in por_quadro.values()]
    maximos = [m["max_abs"] for m in por_quadro.values()]
    psnrs = [m["psnr_db"] for m in por_quadro.values() if m["psnr_db"] is not None]
    return {
        "mae_medio": round(sum(maes) / len(maes), 3),
        "mae_maximo": round(max(maes), 3),
        "rmse_medio": round(sum(rmses) / len(rmses), 3),
        "max_abs_maximo": max(maximos),
        "psnr_min_db": min(psnrs) if psnrs else None,
        "por_quadro": por_quadro,
    }


def diferenca_entre_amostras(originais: dict[int, np.ndarray], amostras: tuple[int, ...] = AMOSTRAS) -> dict:
    """Mede variação temporal entre quadros originais de amostra."""
    pares = {}
    for a, b in zip(amostras, amostras[1:]):
        dif = np.abs(originais[a].astype(np.int16) - originais[b].astype(np.int16))
        pares[f"{a}_{b}"] = round(float(dif.mean()), 3)
    return pares


def salvar_png(rgb: np.ndarray, destino: Path) -> int:
    Image.fromarray(rgb, mode="RGB").save(destino, format="PNG", optimize=True, compress_level=9)
    return destino.stat().st_size


def salvar_capa_webp(rgb: np.ndarray, destino: Path, largura: int, altura: int) -> dict:
    """Gera capa WEBP nítida no tamanho exato do cartão e valida dimensões."""
    foto = Image.fromarray(rgb, mode="RGB").resize((largura, altura), Image.Resampling.LANCZOS)
    foto.save(destino, format="WEBP", quality=88, method=6)
    with Image.open(destino, formats=["WEBP"]) as conferida:
        if conferida.size != (largura, altura):
            raise ValueError(f"CAPA_DIMENSAO_INVALIDA:{conferida.size}")
    tamanho = destino.stat().st_size
    return {
        "arquivo": destino.name,
        "quadro": QUADRO_CAPA,
        "largura": largura,
        "altura": altura,
        "bytes": tamanho,
        "kb": round(tamanho / 1000.0, 2),
    }


def verificar_pre_requisitos(
    itens: list[ItemGaleria],
    *,
    amostra: bool,
    galeria_dir: Path = GALERIA_DIR,
    fontes_previa_dir: Path = FONTES_PREVIA_DIR,
    apfel_fonte: Path = APFEL_FONTE,
    three_module: Path = THREE_MODULE,
) -> None:
    for item in itens:
        html = _arquivo_interno(galeria_dir / f"{item.id}.html", galeria_dir)
        if not html:
            raise FileNotFoundError(f"HTML de entrada ausente: scripts/laboratorio/galeria/{item.id}.html")
    if not fontes_previa_dir.is_dir():
        raise FileNotFoundError("Pasta de fontes ausente: interface/src/fontes/previa")
    if not apfel_fonte.is_file():
        raise FileNotFoundError("Fonte ausente: interface/src/fontes/ApfelGrotezk-Mittel.woff2")
    if not three_module.is_file():
        raise FileNotFoundError("Módulo ausente: motores/palito-historia/motor/vendor/three.module.js")
    if not amostra:
        for binario in ("ffmpeg", "ffprobe"):
            if not shutil.which(binario):
                raise RuntimeError(f"BINARIO_AUSENTE:{binario}")
        enc = _rodar_seguro(["ffmpeg", "-hide_banner", "-encoders"], timeout=15.0)
        if b"h264_nvenc" not in enc:
            raise RuntimeError("NVENC_AUSENTE")


def _verificar_gpu_webgl(pagina) -> None:
    placa = pagina.evaluate(
        """() => {
          const gl = document.createElement("canvas").getContext("webgl2");
          const ext = gl?.getExtension("WEBGL_debug_renderer_info");
          if (!ext) return "";
          const chip = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          gl.getExtension("WEBGL_lose_context")?.loseContext();
          return chip || "";
        }"""
    )
    if not placa or not re.search("NVIDIA", placa, re.I) or re.search("swiftshader|llvmpipe|software", placa, re.I):
        raise RuntimeError("GPU_NAO_NVIDIA")


def _aguardar_pagina_pronta(pagina) -> dict:
    pagina.wait_for_function("() => typeof window.mostrar === 'function'", timeout=20000)
    return pagina.evaluate(
        """async () => {
          const declaradas = [...document.fonts];
          const pendentes = declaradas.filter(f => f.status === "unloaded").map(f => f.load());
          if (pendentes.length) await Promise.allSettled(pendentes);
          await document.fonts.ready;
          const finais = [...document.fonts];
          return {
            carregadas: finais.filter(f => f.status === "loaded").length,
            falhas: finais.filter(f => f.status === "error").length,
          };
        }"""
    )


def _capturar_quadro(pagina, devtools, indice: int, largura: int, altura: int, erros_pagina: list[str]) -> np.ndarray:
    t = indice / FPS
    pagina.evaluate("async t => { await window.mostrar(t); }", t)
    if erros_pagina:
        raise RuntimeError(f"ERRO_PAGINA:{erros_pagina[0]}")
    captura = devtools.send(
        "Page.captureScreenshot",
        {
            "format": "png",
            "fromSurface": True,
            "optimizeForSpeed": True,
            "captureBeyondViewport": False,
        },
    )
    dados = base64.b64decode(captura["data"], validate=True)
    with Image.open(io.BytesIO(dados), formats=["PNG"]) as im:
        rgb = np.asarray(im.convert("RGB"))
    if rgb.shape != (altura, largura, 3) or rgb.dtype != np.uint8:
        raise ValueError(f"RESOLUCAO_CAPTURA:{rgb.shape}!={(altura, largura, 3)}")
    return rgb


def executar_item(browser, item: ItemGaleria, pasta_saida: Path, *, amostra: bool) -> dict:
    inicio = time.monotonic()
    pasta_item = pasta_saida / item.id
    pasta_item.mkdir(parents=True, exist_ok=True)
    bloqueadas: list[str] = []
    erros_pagina: list[str] = []
    originais: dict[int, np.ndarray] = {}
    fontes = {"carregadas": 0, "falhas": 0}
    arquivos_mp4 = {p.nome: pasta_item / f"{item.id}-{p.nome}.mp4" for p in PERFIS}

    contexto = browser.new_context(
        viewport={"width": item.largura, "height": item.altura},
        device_scale_factor=1,
        locale="pt-BR",
        offline=True,
        service_workers="block",
    )
    try:
        contexto.route("**/*", lambda rota: _servir_rota(rota, item.id, bloqueadas))
        pagina = contexto.new_page()
        pagina.set_default_timeout(20000)
        pagina.on("pageerror", lambda err: erros_pagina.append(str(err)[:200]))
        pagina.goto(f"{ORIGEM}/{item.id}.html", wait_until="load")
        if erros_pagina:
            raise RuntimeError(f"ERRO_PAGINA:{erros_pagina[0]}")
        _verificar_gpu_webgl(pagina)
        fontes = _aguardar_pagina_pronta(pagina)
        if erros_pagina:
            raise RuntimeError(f"ERRO_PAGINA:{erros_pagina[0]}")
        devtools = contexto.new_cdp_session(pagina)

        if amostra:
            for indice in AMOSTRAS:
                originais[indice] = _capturar_quadro(
                    pagina, devtools, indice, item.largura, item.altura, erros_pagina
                )
        else:
            with ExitStack() as pilha:
                pipes = [
                    pilha.enter_context(
                        CodificadorPipe(perfil, item.largura, item.altura, arquivos_mp4[perfil.nome], FPS)
                    )
                    for perfil in PERFIS
                ]
                for indice in range(QUADROS):
                    rgb = _capturar_quadro(
                        pagina, devtools, indice, item.largura, item.altura, erros_pagina
                    )
                    bloco = memoryview(np.ascontiguousarray(rgb)).cast("B")
                    for pipe in pipes:
                        pipe.escrever(bloco)
                    if indice in AMOSTRAS:
                        originais[indice] = rgb
    finally:
        contexto.close()

    pngs_originais = {}
    for indice in AMOSTRAS:
        arq = pasta_item / f"quadro-{indice:03d}-original.png"
        pngs_originais[str(indice)] = {
            "arquivo": arq.name,
            "bytes": salvar_png(originais[indice], arq),
        }

    relatorio: dict = {
        "id": item.id,
        "modo": "amostra" if amostra else "completo",
        "largura": item.largura,
        "altura": item.altura,
        "fps": FPS,
        "quadros": len(AMOSTRAS) if amostra else QUADROS,
        "amostras": list(AMOSTRAS),
        "fontes": fontes,
        "requisicoes_bloqueadas": len(bloqueadas),
        "originais_png": pngs_originais,
        "variacao_temporal_mae": diferenca_entre_amostras(originais),
    }

    if not amostra:
        capa = salvar_capa_webp(
            originais[QUADRO_CAPA],
            pasta_item / "capa.webp",
            item.capa_largura,
            item.capa_altura,
        )
        relatorio["capa"] = capa
        som = VITRINE[item.id].get("som") is True
        if som:
            from som_galeria import gerar_som
            trilha = pasta_item / "som.wav"
            gerar_som(item.id, trilha)
        compressoes = {}
        for perfil in PERFIS:
            mp4 = arquivos_mp4[perfil.nome]
            if som:
                incluir_som(mp4, trilha)
            validacao = validar_mp4(mp4, item.largura, item.altura, som=som)
            decodificados = decodificar_amostras_cuda(mp4, item.largura, item.altura, AMOSTRAS)
            pngs_comp = {}
            for indice in AMOSTRAS:
                arq = pasta_item / f"quadro-{indice:03d}-{perfil.nome}.png"
                pngs_comp[str(indice)] = {
                    "arquivo": arq.name,
                    "bytes": salvar_png(decodificados[indice], arq),
                }
            compressoes[perfil.nome] = {
                "arquivo": mp4.name,
                "parametros": {
                    "codec": "h264_nvenc",
                    "preset": perfil.preset,
                    "rc": "vbr", "passagens": "fullres", "antecipacao": 32,
                    "cq": perfil.cq,
                    "bitrate": perfil.bitrate,
                    "maxrate": perfil.maxrate,
                    "bufsize": perfil.bufsize,
                    "gop": perfil.gop,
                },
                "validacao": validacao,
                "metricas": resumir_metricas(originais, decodificados, AMOSTRAS),
                "quadros_png": pngs_comp,
            }
        relatorio["compressoes"] = compressoes

    relatorio["tempo_s"] = round(time.monotonic() - inicio, 2)
    (pasta_item / "relatorio.json").write_text(
        json.dumps(relatorio, indent=2, ensure_ascii=False, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    return relatorio


def validar_saida(valor: str, *, raiz: Path = RAIZ) -> Path:
    caminho = Path(valor)
    if not caminho.is_absolute():
        raise ValueError("--saida deve ser um caminho absoluto.")
    resolvido = caminho.resolve()
    if resolvido == raiz.resolve():
        raise ValueError("--saida não pode apontar para a raiz do repositório.")
    if resolvido.exists() and not resolvido.is_dir():
        raise ValueError("--saida aponta para um arquivo existente, não uma pasta.")
    return resolvido


def construir_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="QA local das amostras da galeria (NVENC + Playwright NVIDIA)."
    )
    parser.add_argument(
        "--saida",
        required=True,
        help="Pasta absoluta obrigatória onde serão gravados {id}/ e relatorio.json.",
    )
    parser.add_argument(
        "--id",
        choices=ORDEM_ITENS,
        action="append",
        default=None,
        help="Seleciona só uma amostra. Repita --id para incluir mais de uma.",
    )
    parser.add_argument(
        "--amostra",
        action="store_true",
        help="Captura somente os 3 quadros PNG originais (15/75/135) sem gerar MP4.",
    )
    return parser


def executar(args: argparse.Namespace) -> dict:
    pasta_saida = validar_saida(args.saida)
    selecionados = [ITENS[k] for k in dict.fromkeys(args.id or ORDEM_ITENS)]
    verificar_pre_requisitos(selecionados, amostra=args.amostra)
    pasta_saida.mkdir(parents=True, exist_ok=True)

    _garantir_caminhos_importacao()
    from unittest.mock import patch

    inicio_total = time.monotonic()
    resultados = []
    # O utilitário de GPU resolve a pasta de trabalho durante a importação.
    with patch.dict(os.environ, PANDORA_DADOS=str(pasta_saida)):
        from composicao import navegador
        from pandora.nucleo.util import TravaGPU

        with TravaGPU("FrameAnything · QA galeria"), navegador() as browser:
            for item in selecionados:
                resultados.append(executar_item(browser, item, pasta_saida, amostra=args.amostra))

    resumo = {
        "modo": "amostra" if args.amostra else "completo",
        "fps": FPS,
        "quadros": len(AMOSTRAS) if args.amostra else QUADROS,
        "duracao_s": None if args.amostra else DURACAO_S,
        "alvo_kb": None if args.amostra else [ALVO_BYTES[0] // 1000, ALVO_BYTES[1] // 1000],
        "itens": resultados,
        "tempo_total_s": round(time.monotonic() - inicio_total, 2),
    }
    (pasta_saida / "relatorio.json").write_text(
        json.dumps(resumo, indent=2, ensure_ascii=False, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    return resumo


def main(argv: list[str] | None = None) -> int:
    parser = construir_parser()
    args = parser.parse_args(argv)
    resumo = executar(args)
    print(json.dumps(resumo, indent=2, ensure_ascii=False, allow_nan=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
