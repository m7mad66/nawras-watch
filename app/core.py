"""Shared logic: route, saving surveys, drone photos, reviews, alerts. Used by server.py (and kept simple).

All results live in outputs/<survey>/sites.json, the same format Neon's alert.py and report.py read.
"""
from __future__ import annotations

import csv
import io
import json
import os
from datetime import datetime
from pathlib import Path

from PIL import Image

APP_DIR = Path(__file__).resolve().parent
ROOT = APP_DIR.parent
OUT = ROOT / "outputs"
SURVEYS = ("survey1", "survey2")

import sys  # noqa: E402
sys.path.insert(0, str(APP_DIR))
from changes import compare  # noqa: E402
from detect import detect, model_path  # noqa: E402
from scoring import score_site  # noqa: E402

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass


def secret(name: str, default: str | None = None) -> str | None:
    return os.getenv(name) or default


def route() -> list[dict]:
    with open(ROOT / "data" / "flight_log.csv", encoding="utf-8") as f:
        return [{"id": r["site"], "lat": float(r["lat"]), "lon": float(r["lon"]), "spot": r["spot"]} for r in csv.DictReader(f)]


def sites_path(survey: str) -> Path:
    if survey not in SURVEYS:
        raise ValueError("unknown survey")
    return OUT / survey / "sites.json"


def load_survey(survey: str) -> dict:
    p = sites_path(survey)
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"_note": "Locations are SIMULATED (phone + bucket demo).", "survey": survey,
            "previous_survey": "survey1" if survey == "survey2" else None,
            "started_at": None, "finished_at": None, "model": None, "map_image": None, "sites": []}


def save_survey(data: dict) -> None:
    p = sites_path(data["survey"])
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(p)


def add_change_labels(data: dict) -> None:
    if not data.get("previous_survey"):
        for s in data["sites"]:
            s["change"] = "new" if sum(s["counts"].values()) else "clean"
        return
    prev = load_survey(data["previous_survey"])["sites"]
    rows = {r["id"]: r["change"] for r in compare(prev, data["sites"])}
    for s in data["sites"]:
        s["change"] = rows.get(s["id"], "new")


def telegram_ready() -> bool:
    return bool(os.getenv("TELEGRAM_BOT_TOKEN") and os.getenv("TELEGRAM_CHAT_ID"))


def alert_site(data: dict, site: dict) -> tuple[bool, str]:
    """Send one site to the clean-up team on Telegram. Returns (sent?, message for the screen)."""
    if not telegram_ready():
        return False, "Telegram not set up, so no message was sent."
    from alert import send_alerts
    one = dict(data, sites=[dict(site, band="red")])
    tmp = OUT / data["survey"] / f"_alert_{site['id']}.json"
    tmp.write_text(json.dumps(one), encoding="utf-8")
    try:
        res = send_alerts(tmp)
        return bool(res.get("sent_count")), "Telegram alert sent."
    except Exception as e:  # never show the token
        return False, f"Could not send the alert ({type(e).__name__})."
    finally:
        tmp.unlink(missing_ok=True)


def add_drone_photo(survey: str, site_id: str, photo_bytes: bytes, conf: float = 0.25, gps: dict | None = None) -> dict:
    """gps: real position {"lat", "lon", "gps": "photo" | "phone"}. Without it the site keeps its simulated point."""
    pts = {p["id"]: p for p in route()}
    if site_id not in pts:
        raise ValueError("unknown site")
    site = pts[site_id]
    img = Image.open(io.BytesIO(photo_bytes))
    r = detect(img, conf=conf)
    sc = score_site(r["counts"])
    folder = OUT / survey
    folder.mkdir(parents=True, exist_ok=True)
    raw_p, ann_p = folder / f"{site_id}.jpg", folder / f"{site_id}_boxes.jpg"
    from PIL import ImageOps
    ImageOps.exif_transpose(img).convert("RGB").save(raw_p, quality=88)
    r["annotated"].save(ann_p, quality=88)
    now = datetime.now().isoformat(timespec="seconds")
    entry = {"id": site_id, "lat": site["lat"], "lon": site["lon"], "location_simulated": gps is None, **(gps or {}),
             "image": f"outputs/{survey}/{site_id}.jpg", "annotated_image": f"outputs/{survey}/{site_id}_boxes.jpg",
             "counts": r["counts"], "detections": r["detections"], **sc, "photo_time": now}
    data = load_survey(survey)
    data["sites"] = sorted([s for s in data["sites"] if s["id"] != site_id] + [entry], key=lambda s: s["id"])
    data["started_at"] = data["started_at"] or now
    data["finished_at"] = now
    data["model"] = r["model"]
    add_change_labels(data)
    entry = next(s for s in data["sites"] if s["id"] == site_id)
    if entry["emergency"]:  # oil: alert at once, no waiting for a human
        sent, msg = alert_site(data, entry)
        entry["auto_alert"] = {"sent": sent, "message": msg, "at": datetime.now().isoformat(timespec="seconds")}
    save_survey(data)
    return entry


def set_review(survey: str, site_id: str, status: str | None) -> dict:
    data = load_survey(survey)
    site = next((s for s in data["sites"] if s["id"] == site_id), None)
    if site is None:
        raise ValueError("unknown site")
    msg = ""
    if status == "team_sent":
        _, msg = alert_site(data, site)
    if status:
        site["review"] = {"status": status, "at": datetime.now().isoformat(timespec="seconds"), "message": msg}
    else:
        site.pop("review", None)
    save_survey(data)
    return site


def reset_survey(survey: str) -> None:
    p = sites_path(survey)
    p.unlink(missing_ok=True)
    for f in (OUT / survey).glob("S*.jpg"):
        f.unlink()


def model_name() -> str:
    try:
        return model_path().name
    except FileNotFoundError:
        return "none"
