"""Check that the website's rules (web/src/rules.ts) give the same answers as the Python server's rules.
Makes 300 random surveys and compares scores, survey comparison, actions, patterns and drone progress.
Usage: python scripts/check_rules.py   (needs Node.js 22.18+ or 24+)"""
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
import core  # noqa: E402
import insights  # noqa: E402
from changes import compare  # noqa: E402
from scoring import TYPE_LEVEL, score_site  # noqa: E402

TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"]
assert set(TYPES) == set(TYPE_LEVEL)
random.seed(1)
route = core.route()


def survey(name):
    sites = []
    for p in random.sample(route, random.choice([0, 1, 4, 8, 15])):
        counts = {t: random.choice([0, 0, 0, 1, 2, 5]) if t != "oil_sheen" else int(random.random() < .15) for t in TYPES}
        s = {"id": p["id"], "lat": p["lat"], "lon": p["lon"], "counts": counts, **score_site(counts),
             "photo_time": f"2026-12-15T10:{random.randrange(60):02d}:00"}
        if random.random() < .3:
            s["review"] = {"status": random.choice(["team_sent", "false_alarm"]), "at": f"2026-12-15T11:{random.randrange(60):02d}:00"}
        sites.append(s)
    return {"survey": name, "sites": sorted(sites, key=lambda s: s["id"])}


cases = []
for _ in range(300):
    a, b = survey("survey1"), survey("survey2")
    cases.append({"s1": a, "s2": b, "want": {
        "scores": [score_site(s["counts"]) for s in a["sites"]], "compare": compare(a["sites"], b["sites"]),
        "actions": insights.actions(route, a, b), "patterns": insights.patterns(route, a, b),
        "drone": {k: insights.drones(route, a, b)[0][k] for k in ("sites_done", "covered_km", "area_m2", "last_seen", "status", "survey")}}})

JS = """
import fs from "node:fs"; const r = await import(process.argv[3]);
const { route, cases } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
console.log(JSON.stringify(cases.map(({ s1, s2 }) => {
  const d = r.liveDrone({}, route, s1, s2);
  return { scores: s1.sites.map((s) => { const { counts, ...x } = r.scoreSite(Object.entries(s.counts).flatMap(([t, n]) => Array(n).fill({ type: t }))); return x; }),
    compare: r.compare(s1.sites, s2.sites), actions: r.actions(route, s1, s2), patterns: r.patterns(route, s1, s2),
    drone: Object.fromEntries(["sites_done", "covered_km", "area_m2", "last_seen", "status", "survey"].map((k) => [k, d[k]])) };
})));
"""
with tempfile.TemporaryDirectory() as t:
    (Path(t) / "run.mjs").write_text(JS, encoding="utf-8")
    (Path(t) / "in.json").write_text(json.dumps({"route": route, "cases": cases}), encoding="utf-8")
    p = subprocess.run(["node", str(Path(t) / "run.mjs"), str(Path(t) / "in.json"), (ROOT / "web/src/rules.ts").as_uri()],
                       capture_output=True, text=True, encoding="utf-8")
if p.returncode:
    sys.exit(p.stderr)
bad = 0
for i, (c, got) in enumerate(zip(cases, json.loads(p.stdout))):
    for k, want in c["want"].items():
        if want != got[k]:
            bad += 1
            if bad <= 4:
                print("DIFFERENT case", i, k, "\n  python ", json.dumps(want)[:600], "\n  website", json.dumps(got[k])[:600])
print(f"{len(cases)} random surveys, {bad} differences")
sys.exit(bool(bad))
