"""Build the extra training photos for run 4: drone beach photos (UCWD) and zoomed-in crops of TACO's full-size originals.

Usage: python build_v4.py <UCWD.yolo folder> - <taco_root> <coastal-litter-v2> <out> [crops per photo] [use every n-th video frame]
   or: python build_v4.py <folder of UCWD photos> <labels.json> <taco_root> <coastal-litter-v2> <out>

Why crops: a drone photo is about 4,000 px wide but the model sees 640 px, so a bottle shrinks to a few pixels. Each
photo is used once as a whole and up to 3 times as a crop in which a typical item is about 1/10 of the width.
Kept honest: UCWD photos that come from TACO ("batch_...") are skipped because TACO is one of our exams. UCWD's UAVVaste
photos ("BATCH_...") are skipped because many items in them have no label. TACO crops use training photos only.
New exam "test_drone": whole groups (videos, flight blocks, the source's own test split) that training never sees.
"""
import csv, glob, json, os, random, re, sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

MAP = [2, 1, 0, 0, 0, 0, 0]        # Glass, Metal, Packet, Plastic bag/bottle/container/fragment -> glass, metal, plastic
TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"]


def crops(im, boxes, seed, n_crops):
    """boxes: [cls, x1, y1, x2, y2] in pixels. Yields (image, boxes) for the whole photo (first) and crops."""
    H, W = im.shape[:2]; rnd = random.Random(seed)
    yield im, boxes
    if not boxes: return
    side = float(np.median([max(b[3] - b[1], b[4] - b[2]) for b in boxes]))
    s = int(min(max(side * 10, 320), min(H, W)))
    if s > 0.75 * max(H, W): return
    done = []
    for b in rnd.sample(boxes, len(boxes)):
        if len(done) >= n_crops: return
        cx, cy = (b[1] + b[3]) / 2 + rnd.uniform(-.3, .3) * s, (b[2] + b[4]) / 2 + rnd.uniform(-.3, .3) * s
        x0, y0 = int(min(max(cx - s / 2, 0), W - s)), int(min(max(cy - s / 2, 0), H - s))
        if any(abs(x0 - a) < s * .5 and abs(y0 - c) < s * .5 for a, c in done): continue
        done.append((x0, y0)); t = im[y0:y0 + s, x0:x0 + s].copy(); out = []
        for c, x1, y1, x2, y2 in boxes:
            X1, Y1, X2, Y2 = max(x1 - x0, 0), max(y1 - y0, 0), min(x2 - x0, s), min(y2 - y0, s)
            if X2 <= X1 or Y2 <= Y1: continue
            if (X2 - X1) * (Y2 - Y1) >= .4 * (x2 - x1) * (y2 - y1): out.append([c, X1, Y1, X2, Y2])
            else: t[int(Y1):int(Y2) + 1, int(X1):int(X2) + 1] = 114      # a cut-off sliver: hide it, so it is not "unlabelled litter"
        yield t, out


def save(im, boxes, out, sp, name):
    H, W = im.shape[:2]; k = 640 / max(H, W)
    if k < 1: im = cv2.resize(im, (round(W * k), round(H * k)), interpolation=cv2.INTER_AREA)
    L = [f"{c} {(a + e) / 2 / W:.6f} {(b + f) / 2 / H:.6f} {(e - a) / W:.6f} {(f - b) / H:.6f}" for c, a, b, e, f in boxes if min((e - a) * min(k, 1), (f - b) * min(k, 1)) >= 4]
    if boxes and not L: return Counter()
    cv2.imwrite(f"{out}/images/{sp}/{name}.jpg", im, [1, 88]); open(f"{out}/labels/{sp}/{name}.txt", "w", newline="\n").write("".join(x + "\n" for x in L))
    c = Counter({f"{sp}/{TYPES[int(x.split()[0])]}": 0 for x in L}); c.update(f"{sp}/{TYPES[int(x.split()[0])]}" for x in L); c[f"{sp}/images"] = 1
    return c


def job(a):
    path, boxes, out, sp, name, n, norm = a
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    if im is None: return Counter()
    H, W = im.shape[:2]
    if norm: boxes = [[c, (x - w / 2) * W, (y - h / 2) * H, (x + w / 2) * W, (y + h / 2) * H] for c, x, y, w, h in boxes]
    elif norm is None: pass
    r = Counter()
    for i, (t, b) in enumerate(crops(im, boxes, name, n)): r += save(t, b, out, sp, f"{name}_{i}")
    return r


def ucwd_split(stem, src):
    p = re.match(r"[A-Za-z]+", stem).group(0)
    if p == "VID": return "test_drone" if sum(map(ord, re.match(r"VID_\d+_\d+", stem).group(0))) % 8 == 0 else "train"
    if p == "DJI": return "test_drone" if int(re.match(r"DJI_(\d+)", stem).group(1)) // 30 % 8 == 3 else "train"
    return "test_drone" if src == "test" else "train"


def main(ud, ul, taco, v2, out, n_crops=3, vid_step=1):
    n_crops, vid_step = int(n_crops), int(vid_step)
    for sp in ("train", "test_drone"):
        for k in ("images", "labels"): os.makedirs(f"{out}/{k}/{sp}", exist_ok=True)
    if ul == "-":                                   # the unpacked dataset: <ud>/{train,valid,test}/{images,labels}
        lab = {os.path.basename(p)[:-4]: (p.replace("\\", "/").split("/")[-3], open(p).read()) for p in glob.glob(f"{ud}/*/labels/*.txt")}; photos = glob.glob(f"{ud}/*/images/*.jpg")
    else:
        lab = {k.split("/")[-1][:-4]: (k.split("/")[1], v) for k, v in json.load(open(ul)).items()}; photos = glob.glob(f"{ud}/*.jpg")
    jobs, nvid = [], 0
    for p in sorted(photos):
        stem = os.path.basename(p)[:-4]
        if stem.startswith(("batch", "BATCH")) or stem not in lab: continue
        src, t = lab[stem]; b = []
        if stem.startswith("VID"):                  # neighbouring video frames are nearly the same
            nvid += 1
            if nvid % vid_step: continue
        for l in t.splitlines():
            v = l.split()
            if len(v) == 5: b.append([MAP[int(v[0])], *map(float, v[1:])])
            elif len(v) > 5:
                xs, ys = list(map(float, v[1::2])), list(map(float, v[2::2])); b.append([MAP[int(v[0])], (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)])
        jobs.append((p, b, out, ucwd_split(stem, src), "ucwd_" + re.sub(r"\W", "_", stem.split(".rf.")[0]), n_crops, True))
    # TACO: only photos that are already in our training split
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_typed as bt
    d = json.load(open(bt.find_ann(taco), encoding="utf-8")); cats = {c["id"]: c["name"] for c in d["categories"]}; an = defaultdict(list)
    for a in d["annotations"]: an[a["image_id"]].append(a)
    info = {i["id"]: i for i in d["images"]}; files = bt.index_files(taco)
    train = [int(r["file"][5:-4]) for r in csv.DictReader(open(f"{v2}/sources.csv", encoding="utf-8")) if r["kind"] == "taco" and r["split"] == "train"]
    for i in train:
        f = info[i]["file_name"].replace("\\", "/").lower(); p = files.get("/".join(f.split("/")[-2:])) or files.get(f.split("/")[-1])
        if not p: continue
        b = [[bt.taco_type(cats[a["category_id"]]), a["bbox"][0], a["bbox"][1], a["bbox"][0] + a["bbox"][2], a["bbox"][1] + a["bbox"][3]] for a in an[i]]
        im = cv2.imread(p); ok = im is not None and (im.shape[1], im.shape[0]) == (info[i]["width"], info[i]["height"])
        if ok: jobs.append((p, b, out, "train", f"tacozoom_{i:05d}", n_crops, False))
    print(len(jobs), "photos"); tot = Counter()
    with ProcessPoolExecutor(min(10, os.cpu_count() or 2)) as ex:
        for r in ex.map(job, jobs, chunksize=8): tot += r
    # the whole-photo copies of TACO are already in v2
    for p in glob.glob(f"{out}/images/train/tacozoom_*_0.jpg"): os.remove(p); os.remove(p.replace("images", "labels")[:-4] + ".txt")
    for k, v in sorted(tot.items()): print(k, v)


if __name__ == "__main__": main(*sys.argv[1:8])
