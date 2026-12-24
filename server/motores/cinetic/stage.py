"""Cinetic Studio v3 · stage.py. Copyright (c) 2026 Leonxlnx, MIT.
See ../../../recursos/cinetic/LICENSE. Based on ba59853731b5c1a8053fcdc979120f62921ce040.

AdStudio adaptation: fixed NVIDIA pipeline, one rendered frame in flight, no
external script inputs. The editor provides the scene callback, the cut map
and a frame-aligned stereo bus. No library skill is loaded as executable code.
"""
import json
import math
import shutil
import subprocess as sp
import tempfile
from fractions import Fraction
from pathlib import Path

import numpy as np


def shutter_times(i, fps, n=1, shutter=0.42, cut=False):
    """Exposure centered on a frame. Open on the first frame of a cut to avoid double images."""
    if n < 1 or fps <= 0 or not 0 <= shutter <= 1:
        raise ValueError("Check samples, fps and shutter.")
    if n == 1:
        return (i / fps,)
    bias = 0 if i == 0 or cut else -0.5
    return tuple((i + shutter * ((j + 0.5) / n + bias)) / fps for j in range(n))


def expose(scene, i, fps=60, samples=1, shutter=0.42, cut=False, linear=False):
    """Accumulate a frame with constant memory. For expensive 3D shots, do this on the GPU."""
    n = int(samples(i / fps) if callable(samples) else samples)
    acc = None
    for t in shutter_times(i, fps, n, shutter, cut):
        p = np.asarray(scene(t, i))
        if p.ndim != 3 or p.shape[2] != 3 or p.dtype != np.uint8:
            raise ValueError(f"Frame {i} must be H×W×3 uint8 RGB.")
        if n == 1:
            return p
        if acc is None:
            acc = np.zeros(p.shape, dtype="f4")
        if p.shape != acc.shape:
            raise ValueError("Subframes have different dimensions.")
        acc += _light[p] if linear else p
    if linear:
        acc *= 65535 / n
        return _srgb[np.rint(acc).astype("uint16")]
    acc /= n
    return np.rint(acc).astype(np.uint8)


_v = np.arange(256, dtype="f4") / 255
_light = np.where(_v <= 0.04045, _v / 12.92, ((_v + 0.055) / 1.055) ** 2.4)
_v = np.arange(65536, dtype="f4") / 65535
_srgb = np.rint(
    255 * np.where(_v <= 0.0031308, 12.92 * _v, 1.055 * _v ** (1 / 2.4) - 0.055)
).astype("u1")


def render(scene, filename, seconds, width, height, fps, *, cuts, check):
    """Write an H.264/BT.709 picture. Ask the owner to check its lease every frame."""
    if min(width, height, fps, seconds) <= 0 or width % 2 or height % 2:
        raise ValueError("Invalid picture size or duration.")
    total = round(seconds * fps)
    out = Path(filename)
    if out.exists():
        raise FileExistsError(out)
    cuts = set(cuts)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        tmpfile = Path(tmp) / "picture.mp4"
        p = sp.Popen(
            [
                "ffmpeg",
                "-hide_banner",
                "-v",
                "error",
                "-n",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-video_size",
                f"{width}x{height}",
                "-framerate",
                str(fps),
                "-i",
                "pipe:0",
                "-an",
                "-filter_threads",
                "2",
                "-vf",
                "scale=in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709",
                "-color_range",
                "tv",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                "-c:v",
                "h264_nvenc", "-profile:v", "high", "-preset", "p5",
                "-tune", "hq", "-rc", "vbr", "-cq", "17", "-b:v", "0",
                "-movflags",
                "+faststart",
                str(tmpfile),
            ],
            stdin=sp.PIPE,
        )
        try:
            for i in range(total):
                check(i)
                if i % fps == 0 and shutil.disk_usage(out.parent).free < 300_000_000:
                    raise OSError("Less than 300 MB available.")
                image = expose(scene, i, fps, cut=i in cuts)
                if image.shape != (height, width, 3):
                    raise ValueError(f"Expected {width}×{height} at frame {i}.")
                p.stdin.write(np.ascontiguousarray(image).data)
        finally:
            try:
                p.stdin.close()
            finally:
                status = p.wait()
        if status:
            raise RuntimeError("Picture encoder failed.")
        if out.exists():
            raise FileExistsError(out)
        tmpfile.rename(out)



RATE = 48000

def _fade(x, attack, release):
    for y, t in [(x, attack), (x[::-1], release)]:
        n = min(len(y), max(0, round(t * RATE)))
        if n > 1:
            y[:n] *= np.sin(np.linspace(0, math.pi / 2, n))[:, None] ** 2


def _meter(bus, loud):
    audio = ["-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0"]
    pcm = bus.astype("<f4", copy=False).tobytes()
    scan = sp.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-nostats",
            "-filter_threads",
            "2",
            *audio,
            "-af",
            loud + ":print_format=json",
            "-f",
            "null",
            "-",
        ],
        input=pcm,
        stderr=sp.PIPE,
        check=True,
    )
    stats = scan.stderr.decode(errors="replace")
    v = json.loads(stats[stats.rindex("{") : stats.rindex("}") + 1])
    if not all(math.isfinite(float(v[key])) for key in ("input_i", "input_tp")):
        raise ValueError("Premix cannot be measured.")
    return v, pcm, audio


def _check_picture(picture, seconds, fps):
    """Catch wrong reel, partial preview or mixed timebases before writing a master."""
    probe = sp.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=avg_frame_rate,duration,nb_frames",
            "-of",
            "json",
            str(Path(picture).resolve()),
        ]
    )
    tracks = json.loads(probe).get("streams", [])
    if not tracks:
        raise ValueError("The picture file has no video track.")
    video = tracks[0]
    expected = round(seconds * fps)
    try:
        actual = float(Fraction(video["avg_frame_rate"]))
    except (ValueError, KeyError, ZeroDivisionError):
        actual = 0
    if not math.isclose(actual, fps, rel_tol=1.0e-5):
        raise ValueError(f"Picture is {actual:g} fps, expected {fps:g}.")
    count = video.get("nb_frames")
    duration = video.get("duration")
    if count and count != "N/A" and int(count) != expected:
        raise ValueError(f"Picture has {count} frames, expected {expected}.")
    if duration and duration != "N/A" and abs(float(duration) * fps - expected) > 0.55:
        raise ValueError(f"Picture is {duration}s, expected {seconds}s.")


def _prepare_bus(bus, loud, lufs):
    """Limit only peaks that would prevent a linear second pass (short cues)."""
    for attempt in range(5):
        v, pcm, audio = _meter(bus, loud)
        crest = float(v["input_tp"]) - float(v["input_i"])
        if crest <= -lufs - 2 or attempt == 4:
            return v, pcm, audio
        gain = min(36, lufs - float(v["input_i"]) + 2 + attempt)
        filters = (f"aresample=192000,volume={gain:.3f}dB,"
                   "alimiter=limit=0.76:attack=5:release=50:level=false:latency=true,"
                   f"aresample={RATE}")
        raw = sp.check_output(["ffmpeg", "-nostdin", "-v", "error", *audio, "-filter_threads", "2",
                               "-af", filters, "-f", "f32le", "pipe:1"], input=pcm)
        bus = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)[:len(bus)]



def mix_audio(seconds, fps, bed, cues=(), fade=0.009):
    """Keep the gain ratio of the editor's tracks and the duration of its cuts."""
    bus = np.array(bed, dtype="f4", copy=True)
    if bus.shape != (round(seconds * RATE), 2) or not np.isfinite(bus).all():
        raise ValueError("Invalid stereo premix.")
    for frame, clip in cues:
        start = round(frame * RATE / fps)
        stop = min(len(bus), start + len(clip))
        if 0 <= start < stop:
            bus[start:stop] += clip[:stop-start]
    _fade(bus, 0.003, fade)
    return bus


def audio_master(output, seconds, fps, bed, cues, measure, check, *, lufs=-14.0, silent=False):
    """One measured AAC master for all aspect ratios. Never normalize digital silence."""
    if output.exists() or not math.isfinite(lufs):
        raise ValueError("ACABAMENTO")
    if silent:
        audio = ["-f", "lavfi", "-t", str(seconds), "-i", "anullsrc=sample_rate=48000:channel_layout=stereo"]
        pcm, filt = b"", "anull"
    else:
        bus = mix_audio(seconds, fps, bed, cues)
        # Leave even a short, low-level transition within the meter's range.
        peak = float(np.max(np.abs(bus)))
        if 0 < peak < .1:
            bus *= .5 / peak
        loud = f"loudnorm=I={lufs}:TP=-1.8:LRA=10"
        v, pcm, audio = _prepare_bus(bus, loud, lufs)
        filt = (
            loud
            + ":linear=true"
            + "".join(
                ":" + a + "=" + v[b]
                for a, b in (
                    ("measured_I", "input_i"),
                    ("measured_TP", "input_tp"),
                    ("measured_LRA", "input_lra"),
                    ("measured_thresh", "input_thresh"),
                    ("offset", "target_offset"),
                )
            )
        )
    # A lone transition followed by silence can cause loudnorm to switch to
    # dynamic mode. Measure decoded AAC and, if needed, trim gain on the PCM
    # input. A retry never re-encodes a previous AAC or a single video frame.
    gain = 0.
    for attempt in range(3):
        check()
        adjust = f",volume={gain:.3f}dB" if gain else ""
        sp.run(["ffmpeg", "-hide_banner", "-v", "error", "-n", *audio,
                "-filter_threads", "2", "-map", "0:a:0", "-af", filt + adjust,
                "-ar", str(RATE), "-c:a", "aac", "-b:a", "320k", str(output)],
               input=pcm, check=True, timeout=max(60, math.ceil(seconds*2)))
        if silent:
            return
        level, peak = measure(output, seconds)
        if level is None:
            raise ValueError("NIVEL")
        delta = min(lufs - level, -1.35 - peak)
        if abs(lufs - level) <= .5 and peak < -1:
            if abs(lufs - level) <= .2 or abs(delta) < .05 or attempt == 2:
                return
        if abs(delta) < .01 or abs(gain + delta) > 12:
            break
        gain += delta
        output.unlink()
    raise ValueError("NIVEL")


def finish(picture, output, seconds, fps, master):
    """Combine the original H.264 stream and the verified AAC without generation loss."""
    _check_picture(picture, seconds, fps)
    output = Path(output).resolve()
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        pending = Path(tmp) / output.name
        sp.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-v",
                "error",
                "-n",
                "-i",
                str(Path(picture).resolve()),
                "-i",
                str(master.resolve()),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                str(pending),
            ],
            stdin=sp.DEVNULL,
            check=True,
            timeout=max(60, math.ceil(seconds)),
        )
        _check_picture(pending, seconds, fps)
        if output.exists():
            raise FileExistsError(output)
        pending.rename(output)
