"""Find litter (and oil sheen) in one photo with the trained YOLO model.

In plain words: give it a photo, it gives back a list of boxes (what type, how sure),
the counts per type, and a copy of the photo with the boxes drawn on it.

The model file is picked automatically: the newest run that exists in models/.
Usage (try it):  python app/detect.py data/sample/test_00334_orig.jpg
"""
from __future__ import annotations

import sys
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_CHOICES = [  # first one that exists wins
    "models/best_litter_v4.pt",         # run 4: blend of run 3 and drone beach training
    "models/best_litter_v3_types.pt",   # run 3: 7 types + oil sheen
    "models/best.pt",                   # run 1: glass, metal, paper, plastic
]
TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"]
NAME_TO_TYPE = {t: t for t in TYPES} | {"litter": "other", "e-waste": "e_waste"}
COLOURS = {"plastic": "#1e90ff", "metal": "#ffd000", "glass": "#00d68f", "paper": "#f5f5f5",
           "cloth": "#ff4fd8", "e_waste": "#ff3b3b", "other": "#ff9100", "oil_sheen": "#000000"}


def model_path() -> Path:
    for rel in MODEL_CHOICES:
        p = PROJECT_ROOT / rel
        if p.is_file():
            return p
    raise FileNotFoundError("No model found in models/. Put best.pt there.")


@lru_cache(maxsize=1)
def load_model():
    from ultralytics import YOLO
    return YOLO(str(model_path()))


def detect(image: Image.Image, conf: float = 0.25) -> dict:
    """Returns {"detections": [...], "counts": {type: n}, "annotated": PIL image, "model": name}."""
    image = ImageOps.exif_transpose(image).convert("RGB")
    model = load_model()
    res = model.predict(image, conf=conf, imgsz=640, verbose=False)[0]
    dets = []
    for box, c, p in zip(res.boxes.xyxy.tolist(), res.boxes.cls.tolist(), res.boxes.conf.tolist()):
        t = NAME_TO_TYPE.get(str(model.names[int(c)]), "other")
        dets.append({"type": t, "conf": round(float(p), 3), "box": [round(v, 1) for v in box]})
    counts = {t: 0 for t in TYPES}
    for d in dets:
        counts[d["type"]] += 1
    return {"detections": dets, "counts": counts, "annotated": draw(image, dets), "model": model_path().name}


def draw(image: Image.Image, dets: list[dict]) -> Image.Image:
    img = image.copy()
    dr = ImageDraw.Draw(img)
    w = max(2, img.width // 250)
    try:
        font = ImageFont.truetype("arial.ttf", max(14, img.width // 45))
    except OSError:
        font = ImageFont.load_default()
    for d in dets:
        x1, y1, x2, y2 = d["box"]
        col = COLOURS[d["type"]]
        if d["type"] == "oil_sheen":
            col = "#ff0000"
        dr.rectangle([x1, y1, x2, y2], outline=col, width=w)
        label = f"{d['type'].replace('_', ' ')} {d['conf']:.0%}"
        tw = dr.textlength(label, font=font)
        th = font.size + 4 if hasattr(font, "size") else 14
        dr.rectangle([x1, max(0, y1 - th), x1 + tw + 6, max(th, y1)], fill=col)
        dr.text((x1 + 3, max(0, y1 - th) + 1), label, fill="#000000" if col not in ("#000000", "#ff0000") else "#ffffff", font=font)
    return img


if __name__ == "__main__":
    r = detect(Image.open(sys.argv[1]), conf=float(sys.argv[2]) if len(sys.argv) > 2 else 0.25)
    print("model:", r["model"])
    print("counts:", {k: v for k, v in r["counts"].items() if v})
    for d in r["detections"]:
        print(d)
