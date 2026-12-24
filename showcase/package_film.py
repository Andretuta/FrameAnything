"""Prepare the MP4, motion preview and poster for the README. All operations are local."""
from pathlib import Path
import json
import subprocess as sp
import sys
import tempfile

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import HERE, WORK, FPS, FILM_DURATION, TravaGPU, conferir_mp4, review_frames, stage

TITLE = "FrameAnything • Edit video in chat"
MASTER = WORK / "FrameAnything.mp4"
APPROVED_CUT = HERE / "FrameAnything.mp4"
MIX_SHA256 = "c8377d2a5cea4757c8b2ac9d8466b37a87eae559cbb8ba0806d2f2c88406603c"
SECONDS = FILM_DURATION
FRAMES = FPS * SECONDS
GPU = ["-hwaccel", "cuda", "-hwaccel_output_format", "cuda"]
# First and last frame (exclusive), step. The loop starts with the title fully readable.
EXCERPTS = (
    (62, 114, 4), (158, 459, 6), (563, 652, 6), (729, 850, 5), (855, 1048, 6),
    (1175, 1261, 6), (1318, 1410, 5), (1529, 1772, 6), (1867, 1993, 6),
    (2100, 2183, 5), (2485, 2588, 7), (2681, 2956, 7), (3036, 3117, 5),
)
PREVIEW_FPS = 18


def run(source, *args, gpu=True):
    return sp.check_output([
        "ffmpeg", "-nostdin", "-hide_banner", "-v", "error", "-xerror", "-y",
        *(GPU if gpu else []), "-i", str(source), "-filter_threads", "2", *map(str, args),
    ], timeout=240)


def select(indices):
    return "select=" + "+".join(f"eq(n\\,{n})" for n in indices)


def references(source):
    _, indices = review_frames("film", FRAMES)
    raw = run(source, "-an", "-vf", "hwdownload,format=nv12," + select(indices) +
              ",scale=128:128:in_color_matrix=bt709:flags=area", "-fps_mode", "passthrough",
              "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1")
    if len(raw) != len(indices) * 128 * 128 * 3:
        raise ValueError(f"Reference frames: expected {len(indices)}, got {len(raw) // (128*128*3)}")
    return dict(zip(indices, np.frombuffer(raw, np.uint8).reshape(len(indices), 128, 128, 3)))


def check_mix(path):
    digest = run(path, "-map", "0:a:0", "-c:a", "copy", "-f", "hash", "-hash", "sha256", "-", gpu=False)
    if digest.decode("ascii").strip() != "SHA256=" + MIX_SHA256:
        raise ValueError("Orbit audio differs from the approved mix. Review the sound before publishing.")


def encode(dest):
    stage._check_picture(MASTER, SECONDS, FPS)
    # The animation master contains the guide score. Preserve the published AAC without a second encode.
    check_mix(APPROVED_CUT)
    shrink = MASTER.stat().st_size >= 46_000_000
    codec = ["-c:v", "h264_nvenc", "-preset", "p7", "-tune", "hq", "-profile:v", "high",
             "-b:v", "6600k", "-maxrate:v", "15M", "-bufsize:v", "15M", "-rc:v", "vbr",
             "-multipass", "fullres", "-rc-lookahead", "32", "-spatial-aq", "1",
             "-temporal-aq", "1", "-bf", "3", "-b_ref_mode", "middle", "-color_range", "tv",
             "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
    run(MASTER, "-i", APPROVED_CUT, "-map", "0:v:0", "-map", "1:a:0",
        *(codec if shrink else ["-c:v", "copy"]), "-c:a", "copy",
        "-map_metadata", "-1", "-metadata", "title=" + TITLE, "-metadata:s:a:0", "language=eng",
        "-metadata:s:v:0", "language=eng", "-movflags", "+faststart", dest, gpu=shrink)
    check_mix(dest)
    if dest.stat().st_size >= 50_000_000:
        raise ValueError("Review the MP4 bitrate before tracking the file.")
    return conferir_mp4(dest, 1920, 1080, FPS, FRAMES, references(MASTER), False)


def motion_preview(video, path):
    frames = [i for start, end, step in EXCERPTS for i in range(start, end, step)]
    # Reset the clock after the editorial cuts so that the preview has no frozen holds.
    vf = (select(frames) + ",scale_cuda=832:468:interp_algo=lanczos,hwdownload,format=nv12,"
          f"settb=1/{PREVIEW_FPS},setpts=N")
    run(video, "-an", "-vf", vf, "-r", PREVIEW_FPS, "-fps_mode", "cfr", "-c:v", "libwebp_anim",
        "-compression_level", "4", "-quality", "73", "-loop", "0", "-f", "webp", path)
    with Image.open(path) as preview:
        if not preview.is_animated or preview.size != (832, 468) or preview.info["loop"] != 0:
            raise ValueError("Invalid preview")
        duration = 0
        for i in range(preview.n_frames):
            preview.seek(i)
            preview.load()
            duration += preview.info["duration"]
        if abs(duration - len(frames) * 1000 / PREVIEW_FPS) > 100:
            raise ValueError(f"Unexpected timing: {duration} ms for {len(frames)} source frames")
        return dict(frames=preview.n_frames, milliseconds=duration, bytes=path.stat().st_size)


def main():
    with TravaGPU("FrameAnything · Cinetic · Web"), tempfile.TemporaryDirectory(dir=WORK) as tmp:
        folder = Path(tmp)
        video, teaser, still = folder/"FrameAnything.mp4", folder/"preview.webp", folder/"poster.jpg"
        check = encode(video)
        print("MP4", check, flush=True)
        check["preview"] = motion_preview(video, teaser)
        print("Preview", check["preview"], flush=True)
        run(video, "-an", "-vf", select([81]) +
            ",scale_cuda=1280:720:interp_algo=lanczos,hwdownload,format=nv12",
            "-frames:v", "1", "-q:v", "2", "-update", "1", still)
        with Image.open(still) as poster:
            if poster.size != (1280, 720):
                raise ValueError("Wrong poster resolution")
            poster.verify()
        for path in (video, teaser, still):
            path.replace(HERE/path.name)
        (WORK/"web-check.json").write_text(json.dumps(check, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
