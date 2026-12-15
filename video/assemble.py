"""Turn recorded frames (video/raw/frames/<scene>/) into 30 fps H.264 MP4s in video/raw/.
Frames arrive only when the screen changes, so each frame is held until the next one (real timing kept).
Usage: python video/assemble.py"""
import json
from pathlib import Path

import cv2

RAW = Path(__file__).resolve().parent / "raw"
FPS = 30
for d in sorted((RAW / "frames").iterdir()):
    meta = json.loads((d / "meta.json").read_text())
    fr = meta["frames"]
    if not fr:
        print(d.name, "no frames"); continue
    first = cv2.imread(str(d / fr[0]["f"]))
    h, w = first.shape[:2]
    w, h = w - w % 2, h - h % 2
    out = RAW / f"{d.name}.mp4"
    vw = cv2.VideoWriter(str(out), cv2.CAP_MSMF, cv2.VideoWriter_fourcc(*"avc1"), FPS, (w, h))
    t0, t1 = fr[0]["t"], max(meta["t1"], fr[-1]["t"])
    i, img, n = 0, first, 0
    t = t0
    while t <= t1:
        while i + 1 < len(fr) and fr[i + 1]["t"] <= t:
            i += 1
            img = cv2.imread(str(d / fr[i]["f"]))
        if img.shape[1] != w or img.shape[0] != h:
            img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
        vw.write(img); n += 1
        t = t0 + n / FPS
    vw.release()
    print(f"{out.name}: {w}x{h}, {n / FPS:.1f} s, from {len(fr)} frames")
