"""Build the demo video from the frames that record.mjs saved (real timing, no speed-up).
Usage: python video/make_demo.py <frames folder> <output.mp4>"""
import json
import sys
from bisect import bisect_right
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FR, OUT = Path(sys.argv[1]), sys.argv[2]
ICON = Path(__file__).resolve().parents[1] / "app" / "assets" / "icon.png"
W, H, FPS = 1920, 1080, 30
NAVY, GOLD, TEAL, WHITE, GREY = (5, 13, 22), (232, 185, 106), (45, 212, 191), (244, 241, 234), (170, 183, 196)
font = lambda n, s: ImageFont.truetype("C:/Windows/Fonts/" + n, s)
NOTE = "Sample data: public test photos. GPS route simulated."

# (scene, from second, to second, caption). "live" shows the phone page and the website side by side.
SHOTS = [
    ("live", 3.0, 33.0, "The drone page sends a photo. The AI finds oil and the website raises the alarm."),
    ("02_map", 2.0, 18.0, "Every site on a satellite map, coloured by urgency. Oil is always an emergency."),
    ("02_map", 18.0, 24.0, "A person makes the decision: send the team, or mark a false alarm."),
    ("02_map", 27.0, 34.0, "Following the planned drone route along Al Mirfa beach."),
    ("03_drones", 0.5, 14.0, "The results become an ordered to-do list for the clean-up team."),
    ("01_reports", 6.5, 13.5, "What the AI found, and how well it did on photos it never saw."),
    ("01_reports", 15.5, 31.0, "Two surveys of the same sites, compared side by side."),
]


class Scene:
    def __init__(self, name):
        self.dir = FR / name
        m = json.loads((self.dir / "meta.json").read_text())
        self.t0, self.names, self.ts = m["t0"], [f["f"] for f in m["frames"]], [f["t"] for f in m["frames"]]
        self.i, self.img = -1, None

    def at(self, t):                     # last frame painted at or before absolute time t
        i = max(0, bisect_right(self.ts, t) - 1)
        if i != self.i:
            self.i, self.img = i, cv2.imread(str(self.dir / self.names[i]))
        return self.img


def text_layer(draw):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); draw(ImageDraw.Draw(im), im)
    a = np.asarray(im).astype(np.float32)
    return a[:, :, 2::-1], a[:, :, 3:] / 255


def captions(cap):
    def d(dr, im):
        f, g = font("seguisb.ttf", 34), font("segoeui.ttf", 22)
        dr.rectangle((0, H - 92, W, H), fill=NAVY + (255,))
        dr.rectangle((60, H - 66, 66, H - 26), fill=GOLD + (255,))
        dr.text((84, H - 70), cap, font=f, fill=WHITE + (255,))
        dr.text((W - 60 - g.getlength(NOTE), H - 60), NOTE, font=g, fill=GREY + (255,))
    return text_layer(d)


def card(lines):
    im = Image.new("RGB", (W, H), NAVY); dr = ImageDraw.Draw(im)
    ic = Image.open(ICON).convert("RGBA").resize((170, 170)); im.paste(ic, ((W - 170) // 2, 290), ic)
    f = font("segoeuib.ttf", 104); a, b = f.getlength("Nawras "), f.getlength("Watch"); x = (W - a - b) / 2
    dr.text((x, 500), "Nawras ", font=f, fill=WHITE); dr.text((x + a, 500), "Watch", font=f, fill=GOLD)
    for k, (t, c) in enumerate(lines):
        g = font("segoeui.ttf", 34 if k == 0 else 26); dr.text(((W - g.getlength(t)) / 2, 650 + k * 56), t, font=g, fill=c)
    return cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2BGR)


def labels():
    def d(dr, im):
        f = font("seguisb.ttf", 28)
        dr.text((60, 92), "Website (reviewer)", font=f, fill=TEAL + (255,))
        dr.text((1470, 52), "Drone page (phone size)", font=f, fill=GOLD + (255,))
    return text_layer(d)


scenes = {}
get = lambda n: scenes.setdefault(n, Scene(n))
out = cv2.VideoWriter(OUT, cv2.CAP_MSMF, cv2.VideoWriter_fourcc(*"avc1"), FPS, (W, H))
blend = lambda f, lay: (f * (1 - lay[1]) + lay[0] * lay[1]).astype(np.uint8)
navy = np.full((H, W, 3), NAVY[::-1], np.uint8)
title = card([("AI drone coastal survey, Al Dhafra", TEAL), ("Recorded from the running app. A phone-sized page plays the drone.", GREY)])
for _ in range(4 * FPS):
    out.write(title)
lab = labels()
for name, a, b, cap in SHOTS:
    lay = captions(cap)
    if name == "live":
        web, ph = get("04_live_website"), get("04_live_phone"); base = blend(blend(navy, lab), lay)
    for k in range(int((b - a) * FPS)):
        if name == "live":
            t = max(web.t0, ph.t0) + a + k / FPS; fr = base.copy()
            fr[136:136 + 776, 60:60 + 1380] = cv2.resize(web.at(t), (1380, 776), interpolation=cv2.INTER_AREA)
            fr[96:96 + 844, 1470:1470 + 390] = ph.at(t)
        else:
            s = get(name); p = s.at(s.t0 + a + k / FPS); fr = p.copy()
            ch = H - 92; fr[:] = NAVY[::-1]; w = round(W * ch / H); x = (W - w) // 2
            fr[:ch, x:x + w] = cv2.resize(p, (w, ch), interpolation=cv2.INTER_AREA); fr = blend(fr, lay)
        out.write(fr)
end = card([("nawras-watch.vercel.app", TEAL), ("github.com/m7mad66/nawras-watch", GREY), ("Tatweer Hackathon 2026, Al Dhafra, Track 2: Community", GREY)])
for _ in range(4 * FPS):
    out.write(end)
out.release()
print("video:", round(8 + sum(b - a for _, a, b, _ in SHOTS), 1), "s")
