"""Rebuild the original Orbit plate or the English launch film with Cinetic Studio."""
from __future__ import annotations

import argparse
import base64
from contextlib import contextmanager
from io import BytesIO
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
from time import monotonic
from urllib.parse import urlsplit

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WORK = HERE / ".work"
sys.path[:0] = [str(HERE), str(ROOT / "server/motores/cinetic"), str(ROOT)]
(WORK / "isolated").mkdir(exist_ok=True, parents=True)
os.environ["PANDORA_DADOS"] = str(WORK / "isolated")
from pandora.nucleo.util import TravaGPU
from composicao import navegador
from conferencia import conferir_mp4, medir, miniatura
import stage

FPS = 60
ORIGIN = "https://motion.invalid"
TYPES = {".html":"text/html", ".mjs":"text/javascript", ".js":"text/javascript",
         ".svg":"image/svg+xml", ".css":"text/css", ".woff2":"font/woff2", ".ttf":"font/ttf"}
ASSETS = {
    "showcase/" + name for name in ("index.html", "art.mjs", "art.css", "film.css", "film.mjs",
                                    "player.mjs", "icons.mjs", "events.mjs", "features.mjs", "features.css")
} | {
    "interface/src/estilo/marca.svg", "interface/src/estilo/marca/PlusJakartaSans-wght.ttf",
    "interface/src/fontes/ApfelGrotezk-Mittel.woff2",
    "interface/src/fontes/previa/jetbrains-mono-latin-wght-normal.woff2",
    "interface/src/fontes/previa/anton-latin-400-normal.woff2",
    "interface/src/studio/movimentosCinetic.js",
}
FILM_DURATION = 52
CUTS = {"plate":[0, 2, 3.37], "film":[0, 2, 8, 11.6, 14.25, 15, 15.75, 16.5, 18, 21, 24.5,
                                    25.7333, 27.1833, 28.65, 30, 34, 38.6, 40, 44, 50]}


def review_frames(kind, frames):
    """Use identical integer frame numbers in Cinetic and FFmpeg, including fractional cuts."""
    cuts = {round(t * FPS) for t in CUTS[kind]}
    around_cuts = {i + offset for i in cuts for offset in (-1, 0, 1) if 0 <= i + offset < frames}
    return cuts, sorted(around_cuts | set(range(0, frames, FPS // 2)) | {frames - 1})


def serve(route):
    url = urlsplit(route.request.url)
    name = url.path[1:]
    if url.scheme == "https" and url.netloc == "motion.invalid" and name in ASSETS:
        file = (ROOT / name).resolve(strict=True)
        if file.is_relative_to(ROOT):
            route.fulfill(path=file, content_type=TYPES[file.suffix])
            return
    route.abort()


@contextmanager
def stage_page(kind, width, height, bed=None):
    """No HTTP listener. Each request resolves to a named local asset or is refused."""
    with navegador() as browser:
        context = browser.new_context(viewport={"width":width, "height":height},
                    device_scale_factor=1, locale="en-US", service_workers="block")
        try:
            context.route("**/*", serve)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: print(m.text[:250], flush=True) if m.type == "error" else None)
            page.goto(f"{ORIGIN}/showcase/index.html?{kind}", wait_until="load")
            gpu = page.evaluate("""() => {
                const gl = document.createElement('canvas').getContext('webgl2');
                const ext=gl?.getExtension('WEBGL_debug_renderer_info');
                if(!ext) return '';
                const name=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
                gl.getExtension('WEBGL_lose_context')?.loseContext();
                return name;
            }""")
            if not re.search('NVIDIA', gpu, re.I) or re.search('software|llvmpipe|swiftshader',gpu,re.I):
                raise RuntimeError("NVIDIA hardware compositing is required")
            print("Compositor:", gpu, flush=True)
            if errors:
                raise RuntimeError(errors)
            try:
                page.wait_for_function("() => window.ready === true", timeout=7000)
            except Exception as err:
                raise RuntimeError(errors or "Page did not initialize") from err
            if kind == "film":
                # Input names and order are fixed. Nothing from the user's gallery is read.
                page.locator("#masters").set_input_files([WORK/"orbit-9x16.mp4", WORK/"orbit-4x5.mp4"])
                page.evaluate("() => window.loadMasters()")
                if bed is not None:
                    # 40 peak pairs per second, taken before the fader attenuates them.
                    signal = bed[29*stage.RATE:35*stage.RATE]
                    peaks = np.max(np.abs(signal.reshape(240,-1,2)),axis=1)
                    peaks /= max(float(peaks.max()),.0001)
                    page.evaluate("(v) => { window.peaks = v; }", peaks.tolist())
            devtools = context.new_cdp_session(page)

            def take(frame):
                if errors:
                    raise RuntimeError(errors)
                page.evaluate("(f) => window.draw(f)", frame)
                data = devtools.send("Page.captureScreenshot", {
                    "format":"png", "fromSurface":True, "optimizeForSpeed":True,
                    "captureBeyondViewport":False
                })
                with Image.open(BytesIO(base64.b64decode(data["data"]))) as image:
                    if image.size != (width,height):
                        raise ValueError("Unexpected scale")
                    return np.asarray(image.convert("RGB"))

            yield take, page.evaluate("window.events")
            if errors:
                raise RuntimeError(errors)
        finally:
            context.close()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("kind",choices=["plate","film"])
    cli.add_argument("--stills", type=float, nargs="+",help="Proof one or more times in seconds")
    cli.add_argument("--scale", type=float,choices=[.5,1.0],default=1.0,help="Proof size, stills only")
    cli.add_argument("--mix-only",action="store_true",help="Print an isolated AAC master without rendering the picture")
    args = cli.parse_args()
    WORK.mkdir(exist_ok=True)
    plate = args.kind == "plate"
    width,height,seconds = (1080,1920,6) if plate else (1920,1080,FILM_DURATION)
    dest = WORK / ("orbit.mp4" if plate else "FrameAnything.mp4")
    frames = seconds*FPS
    cuts, samples = review_frames(args.kind, frames)
    refs = {}
    if args.stills:
        width,height = round(width*args.scale),round(height*args.scale)
    elif args.scale != 1:
        cli.error("Exports are full resolution. Use --stills to proof at half size.")
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            cli.error("Missing executable: " + tool)
    start = monotonic()
    with TravaGPU("FrameAnything · Cinetic · " + args.kind), tempfile.TemporaryDirectory(dir=WORK) as tmp:
        tmp = Path(tmp)
        from score import tracks, rhythm
        bed = None if plate else rhythm(seconds,0)
        with stage_page(args.kind, width, height, bed) as (take, events):
            if args.stills:
                for t in args.stills:
                    i=round(FPS*t)
                    if not 0 <= i < frames:
                        cli.error("Proof outside timeline")
                    Image.fromarray(take(i)).save(WORK/f"{args.kind}-{i:04}.png")
                print("Proofs:", len(args.stills), "events:", len(events))
                return
            bed, cues = tracks(seconds, FPS, events, plate, bed)
            master = tmp/"sound.m4a"
            stage.audio_master(master,seconds,FPS,bed,cues,medir,lambda:None)
            print("Measured AAC (LUFS, dBTP):",medir(master,seconds),flush=True)
            if args.mix_only:
                master.replace(WORK/(args.kind+".m4a"))
                return

            def scene(_, i):
                rgb = take(i)
                if i in samples:
                    refs[i] = miniatura(rgb)
                return rgb

            def check(i):
                if i % 120 == 0:
                    print(f"{i:04} / {frames}  {monotonic()-start:.1f} s",flush=True)

            picture = tmp/"picture.mp4"
            stage.render(scene,picture,seconds,width,height,FPS,cuts=cuts,check=check)
        video = tmp/"output.mp4"
        stage.finish(picture,video,seconds,FPS,master)
        result = conferir_mp4(video,width,height,FPS,frames,refs,False)
        print(json.dumps(result,ensure_ascii=False))
        video.replace(dest)
        (WORK/(args.kind+"-check.json")).write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(dest.name,"validated in",round(monotonic()-start,1),"s")


if __name__=="__main__":
    main()
