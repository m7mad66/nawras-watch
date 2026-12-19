"""End-to-end check of the running app: sends real photos through the AI, reviews a site and downloads a report.
1. Start the server:  python -m uvicorn server:app --app-dir app --port 8000
2. In a second terminal:  python scripts/smoke_test.py [http://localhost:8000]
It restarts Survey 1 and Survey 2 on the server first, so don't run it during a real survey."""
import os
import sys
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
URL = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8000"
try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass
KEY = os.environ.get("DRONE_KEY") or "demo-drone"
PHOTOS = ROOT / "web" / "public" / "outputs"      # the raw sample photos that ship with the repo


def check(name, ok, info=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  ({info})" if info else ""))
    if not ok:
        sys.exit(1)


def send(survey, site, key=KEY, **extra):
    photo = PHOTOS / survey / f"{site}.jpg"
    return requests.post(f"{URL}/api/drone/upload", data={"key": key, "survey": survey, "site": site, **extra},
                         files={"photo": (photo.name, photo.read_bytes(), "image/jpeg")}, timeout=180)


check("website opens", "Nawras Watch" in requests.get(URL, timeout=30).text)
check("wrong drone key is refused", send("survey1", "S03", "wrong").status_code == 403)
for s in ["survey1", "survey2"]:
    requests.post(f"{URL}/api/drone/reset", data={"key": KEY, "survey": s}, timeout=30).raise_for_status()
r = send("survey1", "S03"); r.raise_for_status(); oil = r.json()
check("oil photo becomes an emergency", oil["emergency"] and oil["band"] == "red",
      f"oil sheen, {max(d['conf'] for d in oil['detections']):.0%} confidence")
r = send("survey1", "S06", lat=24.0972, lon=53.5093, gps="photo"); r.raise_for_status(); g = r.json()
check("real GPS is kept", g["lat"] == 24.0972 and g["location_simulated"] is False)
check("impossible GPS is refused", send("survey1", "S06", lat=999, lon=0, gps="photo").status_code == 400)
r = send("survey1", "S05"); r.raise_for_status(); beach = r.json()
check("beach photo: litter found by type", sum(beach["counts"].values()) > 0,
      f"{ {k: v for k, v in beach['counts'].items() if v} }, score {beach['score']}, {beach['band']}")
send("survey2", "S05").raise_for_status()
state = requests.get(f"{URL}/api/state", timeout=30).json()
row = next(c for c in state["compare"] if c["id"] == "S05")
check("two surveys are compared", row["before"] > 0, f"S05: {row['before']} -> {row['now']} items, {row['change']}")
check("actions and patterns are produced", bool(state["actions"]) and bool(state["patterns"]), state["actions"][0]["title"])
check("open oil emergency stays at the top of the actions after Survey 2 starts",
      state["actions"][0]["level"] == "emergency" and state["actions"][0]["sites"] == ["S03"])
r = requests.post(f"{URL}/api/review", json={"survey": "survey1", "site": "S05", "status": "false_alarm"}, timeout=30)
check("human review is saved", r.ok)
r = requests.get(f"{URL}/api/report/survey1", params={"kind": "detailed"}, timeout=60)
check("PDF report is created", r.ok and r.content[:4] == b"%PDF", f"{len(r.content) // 1024} KB")
print("All checks passed.")
