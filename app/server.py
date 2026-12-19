"""Nawras Watch API + website server (FastAPI).

Run on the PC:  python -m uvicorn app.server:app --port 8000   (from the coastal-watch folder)
  Website (review):  http://localhost:8000/
  Drone page:        http://localhost:8000/#/drone   (needs the drone key)
The TypeScript website is built into web/dist and served from here.
"""
from __future__ import annotations

import hmac
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import core  # noqa: E402
import insights  # noqa: E402
from changes import compare  # noqa: E402
from scoring import BANDS, LEVEL_POINTS, TYPE_LEVEL  # noqa: E402

app = FastAPI(title="Nawras Watch")
MAX_PHOTO = 15 * 1024 * 1024


def check_key(key: str) -> None:
    good = core.secret("DRONE_KEY", "demo-drone")
    if not hmac.compare_digest((key or "").encode(), good.encode()):
        raise HTTPException(status_code=403, detail="Wrong drone key")


@app.get("/api/state")
def state():
    route = core.route()
    s1, s2 = core.load_survey("survey1"), core.load_survey("survey2")
    return {
        "now": datetime.now().isoformat(timespec="seconds"),
        "model": core.model_name(),
        "telegram": core.telegram_ready(),
        "route": route,
        "surveys": {"survey1": s1, "survey2": s2},
        "compare": compare(s1["sites"], s2["sites"]) if s1["sites"] and s2["sites"] else [],
        "drones": insights.drones(route, s1, s2),
        "actions": insights.actions(route, s1, s2),
        "patterns": insights.patterns(route, s1, s2),
        "rules": {"type_level": TYPE_LEVEL, "level_points": LEVEL_POINTS, "bands": BANDS},
        "exams": [{"name": "Same 37 photos as run 1", "map50": 0.427}, {"name": "Oil photos", "map50": 0.711},
                  {"name": "Beach photos", "map50": 0.480}, {"name": "E-waste photos", "map50": 0.978},
                  {"name": "Mixed litter (TACO)", "map50": 0.173},
                  {"name": "Drone beach photos", "map50": 0.672}],
    }


@app.post("/api/drone/check")
def drone_check(key: str = Form(...)):
    check_key(key)
    return {"ok": True}


@app.post("/api/drone/upload")
async def drone_upload(key: str = Form(...), survey: str = Form(...), site: str = Form(...), photo: UploadFile = File(...),
                       lat: float | None = Form(None), lon: float | None = Form(None), gps: str | None = Form(None)):
    check_key(key)
    data = await photo.read()
    if not data or len(data) > MAX_PHOTO:
        raise HTTPException(status_code=400, detail="Photo missing or too big")
    pos = None
    if lat is not None and lon is not None:
        if not (-90 <= lat <= 90 and -180 <= lon <= 180) or gps not in ("photo", "phone"):
            raise HTTPException(status_code=400, detail="Bad GPS position")
        pos = {"lat": lat, "lon": lon, "gps": gps}
    try:
        entry = core.add_drone_photo(survey, site, data, gps=pos)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return entry


class Review(BaseModel):
    survey: str
    site: str
    status: str | None = None


@app.post("/api/review")
def review(r: Review):
    if r.status not in (None, "team_sent", "false_alarm"):
        raise HTTPException(status_code=400, detail="bad status")
    try:
        return core.set_review(r.survey, r.site, r.status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/drone/reset")
def reset(key: str = Form(...), survey: str = Form(...)):
    check_key(key)
    core.reset_survey(survey)
    return {"ok": True}


@app.get("/api/report/{survey}")
def report(survey: str, kind: str = "detailed"):
    if survey not in core.SURVEYS:
        raise HTTPException(status_code=404)
    if not core.load_survey(survey)["sites"]:
        raise HTTPException(status_code=404, detail="No data yet")
    out = core.OUT / survey / f"{kind}_report_{survey}.pdf"
    if kind == "detailed":
        from report_detailed import make_detailed_report
        make_detailed_report(core.sites_path(survey), out)
    else:
        from report import make_report
        make_report(core.sites_path(survey), out)
    return FileResponse(out, media_type="application/pdf", filename=out.name)


core.OUT.mkdir(parents=True, exist_ok=True)
app.mount("/outputs", StaticFiles(directory=core.OUT), name="outputs")
app.mount("/brand", StaticFiles(directory=core.APP_DIR / "assets"), name="brand")
WEB = core.ROOT / "web" / "dist"
if WEB.is_dir():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
else:
    @app.get("/")
    def no_web():
        return JSONResponse({"msg": "Website not built yet: run npm run build in web/"})
