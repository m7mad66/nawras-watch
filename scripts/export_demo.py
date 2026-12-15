"""Save a snapshot of the real survey results so the website can run with no server (Vercel MVP).
Writes web/public/demo/state.json, the photos (web/public/outputs/...), the PDF reports (web/public/demo/*.pdf)
and the brand icons (web/public/brand/). Usage: python scripts/export_demo.py"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
from fastapi.testclient import TestClient  # noqa: E402

import server  # noqa: E402

PUB = ROOT / "web" / "public"
c = TestClient(server.app)
state = c.get("/api/state").json()
for d in state["drones"]:                     # a snapshot is not a live flight
    if d.get("status") == "in flight":
        d["status"] = "landed"

for sub in ["demo", "outputs", "brand"]:
    shutil.rmtree(PUB / sub, ignore_errors=True)
(PUB / "demo").mkdir(parents=True)
n = 0
for name in ["survey1", "survey2"]:
    for s in state["surveys"][name]["sites"]:
        for key in ["image", "annotated_image"]:
            src = ROOT / s[key]
            dst = PUB / s[key]
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(src, dst); n += 1
    if state["surveys"][name]["sites"]:
        for kind in ["detailed", "short"]:
            r = c.get(f"/api/report/{name}", params={"kind": kind})
            assert r.status_code == 200, (name, kind, r.status_code)
            (PUB / "demo" / f"{kind}_report_{name}.pdf").write_bytes(r.content)
shutil.copytree(ROOT / "app" / "assets", PUB / "brand", ignore=shutil.ignore_patterns("*.md"))
state["demo"] = True
(PUB / "demo" / "state.json").write_text(json.dumps(state), encoding="utf-8")
mb = sum(p.stat().st_size for p in PUB.rglob("*") if p.is_file()) / 1e6
print(f"snapshot saved: {sum(len(state['surveys'][k]['sites']) for k in state['surveys'])} sites, {n} photos, web/public = {mb:.1f} MB")
