"""Add the 3 Roboflow datasets (e-waste, beach4, oil) to coastal-litter-v2 and make it 8 classes.

Usage: python -I add_roboflow.py <rf_dir with ewaste/ beach4/ oil/> <coastal-litter-v2 dir>

- Groups files by their original photo (Roboflow name before ".rf."), splits GROUPS 70/20/10
  into train / val / test_<name>, so pieces of one photo never sit in both training and an exam.
- Inside a group, blurred copies (identical box lists) are dropped, one is kept.
- Polygons become boxes. Class names are mapped to our types; scenery labels are ignored.
"""
import glob, hashlib, json, os, random, shutil, sys
from collections import Counter, defaultdict

import imagehash, yaml
from PIL import Image

TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"]
T = {n: i for i, n in enumerate(TYPES)}
MAPS = {
    "ewaste": {n: "e_waste" for n in ["Battery", "HDD", "Keyboard", "NetworkSwitch", "Printed Circuit Board PCB",
                                     "Remote control", "Router", "Smart Phone", "USB Flash Drive", "computer mouse"]},
    "beach4": {"Clothes": "cloth", "Foam": "plastic", "Plastic and Polymer": "plastic", "Other garbage": "other"},
    "oil": {"rainbow": "oil_sheen", "sheen": "oil_sheen", "truecolor": "oil_sheen"},
}
TEST_NAME = {"ewaste": "test_ewaste", "beach4": "test_beach", "oil": "test_oil"}
DUP = 10
random.seed(42)


def to_box(parts):
    v = list(map(float, parts[1:]))
    if len(v) == 4:
        return v
    xs, ys = v[0::2], v[1::2]
    x1, x2, y1, y2 = max(0, min(xs)), min(1, max(xs)), max(0, min(ys)), min(1, max(ys))
    return [(x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1]


def main(rf, out):
    notes, boxes = Counter(), defaultdict(Counter)
    for k, m in MAPS.items():
        names = yaml.safe_load(open(os.path.join(rf, k, "data.yaml")))["names"]
        groups = defaultdict(list)
        for img in glob.glob(os.path.join(rf, k, "*", "images", "*.jpg")):
            groups[os.path.basename(img).split(".rf.")[0]].append(img)
        keys = sorted(groups); random.shuffle(keys)
        n = len(keys); n_test = max(1, round(n * 0.1)); n_val = max(1, round(n * 0.2))
        for gi, g in enumerate(keys):
            sp = TEST_NAME[k] if gi < n_test else "val" if gi < n_test + n_val else "train"
            os.makedirs(os.path.join(out, "images", sp), exist_ok=True)
            os.makedirs(os.path.join(out, "labels", sp), exist_ok=True)
            kept = []
            for img in sorted(groups[g]):
                lab = img.replace(os.sep + "images" + os.sep, os.sep + "labels" + os.sep)[:-4] + ".txt"
                lab = lab.replace("/images/", "/labels/")
                key = open(lab).read().strip() if os.path.exists(lab) else img
                if key in kept:   # same boxes = blurred copy of the same piece
                    notes[f"{k}_blurred_copy_dropped"] += 1; continue
                lines = []
                for l in open(lab) if os.path.exists(lab) else []:
                    p = l.split()
                    if not p:
                        continue
                    t = m.get(names[int(p[0])])
                    if t is None:
                        continue
                    cx, cy, w, h_ = to_box(p)
                    if w < 0.004 or h_ < 0.004:
                        continue
                    lines.append(f"{T[t]} {cx:.6f} {cy:.6f} {w:.6f} {h_:.6f}")
                    boxes[sp][t] += 1
                if not lines:
                    notes[f"{k}_no_useful_boxes_skipped"] += 1; continue
                kept.append(key)
                name = f"{k}_" + hashlib.md5(os.path.basename(img).encode()).hexdigest()[:12]
                shutil.copy(img, os.path.join(out, "images", sp, name + ".jpg"))
                with open(os.path.join(out, "labels", sp, name + ".txt"), "w", newline="\n") as f:
                    f.write("".join(x + "\n" for x in lines))
                notes[f"{k}_{sp}"] += 1
        notes[f"{k}_original_photos"] = n
    with open(os.path.join(out, "data.yaml"), "w", newline="\n") as f:
        f.write("# coastal-litter-v2: 7 litter types + oil_sheen. AquaTrash + TACO + Roboflow e-waste, beach4, oil (all CC BY 4.0).\n"
                "# Exams: test (the 37 AquaTrash photos of runs 1-2), test_taco, test_ewaste, test_beach, test_oil.\n"
                "path: .\ntrain: images/train\nval: images/val\ntest: images/test\n\n"
                f"nc: {len(TYPES)}\nnames: {TYPES}\n")
    st = json.load(open(os.path.join(out, "stats.json")))
    st["roboflow_notes"] = dict(sorted(notes.items()))
    st["roboflow_boxes"] = {sp: dict(c) for sp, c in boxes.items()}
    st["images_per_split"] = {sp: len(os.listdir(os.path.join(out, "images", sp))) for sp in os.listdir(os.path.join(out, "images"))}
    json.dump(st, open(os.path.join(out, "stats.json"), "w"), indent=1)
    print(json.dumps({k: st[k] for k in ("roboflow_notes", "roboflow_boxes", "images_per_split")}, indent=1))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
