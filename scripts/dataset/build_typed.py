"""Build coastal-litter-v2 (typed): 7 litter types from AquaTrash (v1) + TACO.

Usage: python -I build_typed.py <v1_dir> <taco_root> <out_dir>

Types: plastic, metal, glass, paper, cloth, e_waste, other.
- AquaTrash (v1): copied with its exact splits, so the 37-photo test set is the same exam as
  runs 1 and 2. Its 4 classes are mapped to the new type numbers.
- TACO: its 60 litter names are mapped to our 7 types (see TACO_NAME_TO_TYPE). Photos that are
  copies of AquaTrash photos (AquaTrash was made from TACO) are removed, so no exam photo can
  appear in training. Split 70/20/10 at random (seed 42) into train / val / test_taco.
- Everything resized to 640 px on the longest side, JPEG quality 85.
Writes images/{train,val,test,test_taco}, labels/..., data.yaml, sources.csv, stats.json.
"""
import csv, glob, json, os, random, shutil, sys
from collections import Counter, defaultdict

import imagehash
from PIL import Image, ImageOps

SEED = 42
MAX_SIDE = 640
JPEG_Q = 85
MIN_PX = 3          # drop boxes smaller than this after resizing
DUP_DIST = 8        # perceptual-hash distance that counts as "the same photo"
random.seed(SEED)

TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other"]
T = {n: i for i, n in enumerate(TYPES)}
AQUA_TO_TYPE = {0: T["glass"], 1: T["metal"], 2: T["paper"], 3: T["plastic"]}  # v1 order: glass, metal, paper, plastic
TACO_NAME_TO_TYPE = {
    "Drink can": "metal", "Food Can": "metal", "Metal bottle cap": "metal", "Pop tab": "metal",
    "Aluminium foil": "metal", "Scrap metal": "metal", "Aerosol": "metal", "Metal lid": "metal",
    "Aluminium blister pack": "metal",
    "Broken glass": "glass", "Glass bottle": "glass", "Glass cup": "glass", "Glass jar": "glass",
    "Normal paper": "paper", "Magazine paper": "paper", "Wrapping paper": "paper", "Tissues": "paper",
    "Paper cup": "paper", "Paper bag": "paper", "Paper straw": "paper", "Toilet tube": "paper",
    "Pizza box": "paper", "Egg carton": "paper", "Meal carton": "paper", "Corrugated carton": "paper",
    "Drink carton": "paper", "Other carton": "paper",
    "Rope & strings": "cloth", "Shoe": "cloth",
    "Battery": "e_waste",
    "Cigarette": "other", "Unlabeled litter": "other", "Food waste": "other",
}  # every other TACO name is a kind of plastic


def taco_type(name):
    return T[TACO_NAME_TO_TYPE.get(name, "plastic")]


def find_ann(root):
    hits = glob.glob(os.path.join(root, "**", "annotations.json"), recursive=True)
    if not hits:
        raise SystemExit(f"no annotations.json under {root}")
    return max(hits, key=os.path.getsize)


def index_files(root):
    idx = {}
    for p in glob.glob(os.path.join(root, "**", "*"), recursive=True):
        if p.lower().endswith((".jpg", ".jpeg", ".png")):
            parts = p.replace("\\", "/").split("/")
            idx["/".join(parts[-2:]).lower()] = p
            idx.setdefault(parts[-1].lower(), p)
    return idx


def open_upright(path, ann_w, ann_h):
    """Open a photo the way it was annotated (EXIF rotation applied or not). None if neither fits."""
    im = Image.open(path)
    up = ImageOps.exif_transpose(im)
    for cand in (up, im):
        if cand.size == (ann_w, ann_h):
            return cand.convert("RGB")
    return None


def main(v1, taco_root, out):
    splits = ("train", "val", "test", "test_taco")
    for sp in splits:
        os.makedirs(os.path.join(out, "images", sp), exist_ok=True)
        os.makedirs(os.path.join(out, "labels", sp), exist_ok=True)
    rows, notes, box_count = [], Counter(), defaultdict(Counter)

    # 1. AquaTrash (v1): same splits, classes mapped
    v1_src = {r["file"]: r for r in csv.DictReader(open(os.path.join(v1, "sources.csv"), encoding="utf-8"))}
    for sp in ("train", "val", "test"):
        for img in sorted(os.listdir(os.path.join(v1, "images", sp))):
            stem = img[:-4]
            shutil.copy(os.path.join(v1, "images", sp, img), os.path.join(out, "images", sp, "aq_" + img))
            out_lines = []
            for l in open(os.path.join(v1, "labels", sp, stem + ".txt")):
                p = l.split()
                if p:
                    c = AQUA_TO_TYPE[int(p[0])]
                    out_lines.append(f"{c} " + " ".join(p[1:]))
                    box_count[sp][TYPES[c]] += 1
            with open(os.path.join(out, "labels", sp, "aq_" + stem + ".txt"), "w", newline="\n") as f:
                f.write("".join(l + "\n" for l in out_lines))
            r = v1_src[img]
            rows.append([sp, "aq_" + img, "aquatrash_" + r["kind"], r["source_image"], len(out_lines)])
            notes[f"aquatrash_{sp}"] += 1

    aq_orig = [os.path.join(v1, "images", sp, f) for sp in ("train", "val", "test")
               for f in os.listdir(os.path.join(v1, "images", sp)) if f.endswith("_orig.jpg")]
    aq_hash = [imagehash.phash(Image.open(p)) for p in aq_orig]

    # 2. TACO
    ann_path = find_ann(taco_root)
    d = json.load(open(ann_path, encoding="utf-8"))
    cats = {c["id"]: c["name"] for c in d["categories"]}
    anns = defaultdict(list)
    for a in d["annotations"]:
        anns[a["image_id"]].append((taco_type(cats[a["category_id"]]), a["bbox"]))
    files = index_files(taco_root)
    print("TACO:", ann_path, len(d["images"]), "images,", len(files), "image files found")
    images = sorted(d["images"], key=lambda i: i["id"])
    random.shuffle(images)                      # split decided up front, by position (seed 42)
    n = len(images); n_test = round(n * 0.1); n_val = round(n * 0.2)
    for i, info in enumerate(images):
        sp = "test_taco" if i < n_test else "val" if i < n_test + n_val else "train"
        fn = info["file_name"].replace("\\", "/").lower()
        p = files.get("/".join(fn.split("/")[-2:])) or files.get(fn.split("/")[-1])
        if p is None:
            notes["taco_missing_file"] += 1; continue
        if not anns.get(info["id"]):
            notes["taco_no_boxes"] += 1; continue
        im = open_upright(p, info["width"], info["height"])
        if im is None:
            notes["taco_size_mismatch"] += 1; continue
        W = im.size[0]
        im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
        if any(imagehash.phash(im) - a <= DUP_DIST for a in aq_hash):
            notes["taco_duplicate_of_aquatrash_removed"] += 1; continue
        k = im.size[0] / W
        w, h = im.size
        lines = []
        for c, (x, y, bw, bh) in anns[info["id"]]:
            x1, y1, x2, y2 = max(0, x * k), max(0, y * k), min(w, (x + bw) * k), min(h, (y + bh) * k)
            if x2 - x1 < MIN_PX or y2 - y1 < MIN_PX:
                notes["taco_tiny_box_dropped"] += 1; continue
            lines.append(f"{c} {(x1 + x2) / 2 / w:.6f} {(y1 + y2) / 2 / h:.6f} {(x2 - x1) / w:.6f} {(y2 - y1) / h:.6f}")
            box_count[sp][TYPES[c]] += 1
        if not lines:
            continue
        name = f"taco_{info['id']:05d}"
        im.save(os.path.join(out, "images", sp, name + ".jpg"), quality=JPEG_Q, optimize=True)
        with open(os.path.join(out, "labels", sp, name + ".txt"), "w", newline="\n") as f:
            f.write("".join(l + "\n" for l in lines))
        rows.append([sp, name + ".jpg", "taco", os.path.relpath(p, taco_root), len(lines)])
        notes[f"taco_{sp}"] += 1

    with open(os.path.join(out, "sources.csv"), "w", newline="", encoding="utf-8") as f:
        wr = csv.writer(f); wr.writerow(["split", "file", "kind", "source_image", "boxes"]); wr.writerows(rows)
    with open(os.path.join(out, "data.yaml"), "w", newline="\n") as f:
        f.write("# coastal-litter-v2: 7 litter types. AquaTrash + TACO (CC BY 4.0).\n"
                "# test = the same 37 AquaTrash exam photos as runs 1 and 2. test_taco = unseen TACO photos.\n"
                "path: .\ntrain: images/train\nval: images/val\ntest: images/test\n\n"
                f"nc: {len(TYPES)}\nnames: {TYPES}\n")
    stats = {"notes": dict(sorted(notes.items())),
             "boxes_per_split": {sp: dict(box_count[sp]) for sp in splits},
             "images_per_split": {sp: len(os.listdir(os.path.join(out, "images", sp))) for sp in splits}}
    json.dump(stats, open(os.path.join(out, "stats.json"), "w"), indent=1)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:4])
