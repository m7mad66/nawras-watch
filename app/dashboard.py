"""Nawras Watch: the web app (Streamlit).

Run on the PC:   streamlit run app/dashboard.py
Review website (default): Map · Review sites · Before/after · Report. No uploads.
Drone uplink (only way to add photos): open the app with ?drone=<DRONE_KEY>.
Results are saved to outputs/<survey>/sites.json (the same format Neon's alert.py and report.py read).
GPS points are SIMULATED (Neon's route along Al Mirfa beach, data/flight_log.csv).
"""
from __future__ import annotations

import csv
import io
import json
import os
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
import pydeck as pdk
import streamlit as st
from PIL import Image

APP_DIR = Path(__file__).resolve().parent
ROOT = APP_DIR.parent
sys.path.insert(0, str(APP_DIR))
from changes import compare  # noqa: E402
from detect import COLOURS, TYPES, detect, model_path  # noqa: E402
from scoring import TYPE_LEVEL, score_site  # noqa: E402

OUT = ROOT / "outputs"
SURVEYS = {"Survey 1 (before clean-up)": "survey1", "Survey 2 (after clean-up)": "survey2"}
BAND_RGB = {"red": [220, 38, 38], "amber": [245, 158, 11], "green": [22, 163, 74]}
BAND_ICON = {"red": "🔴", "amber": "🟠", "green": "🟢"}

_icon = Path(__file__).resolve().parent / "assets" / "icon.png"
st.set_page_config(page_title="Nawras Watch", page_icon=str(_icon) if _icon.is_file() else "🌊", layout="wide")

# Secrets from the hosting site (Streamlit Cloud / Hugging Face) -> environment, for alert.py
try:
    for k in ("TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"):
        if k in st.secrets and not os.getenv(k):
            os.environ[k] = str(st.secrets[k])
except Exception:
    pass


@st.cache_data
def route() -> list[dict]:
    with open(ROOT / "data" / "flight_log.csv", encoding="utf-8") as f:
        return [{"id": r["site"], "lat": float(r["lat"]), "lon": float(r["lon"]), "spot": r["spot"]} for r in csv.DictReader(f)]


def sites_path(survey: str) -> Path:
    return OUT / survey / "sites.json"


def load_survey(survey: str) -> dict:
    p = sites_path(survey)
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    prev = "survey1" if survey == "survey2" else None
    return {"_note": "Locations are SIMULATED (phone + bucket demo).", "survey": survey, "previous_survey": prev,
            "started_at": None, "finished_at": None, "model": None, "map_image": None, "sites": []}


def save_survey(data: dict) -> None:
    p = sites_path(data["survey"])
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, indent=2), encoding="utf-8")


def add_change_labels(data: dict) -> None:
    if not data.get("previous_survey"):
        for s in data["sites"]:
            s["change"] = "new" if sum(s["counts"].values()) else "clean"
        return
    prev = load_survey(data["previous_survey"])["sites"]
    rows = {r["id"]: r["change"] for r in compare(prev, data["sites"])}
    for s in data["sites"]:
        s["change"] = rows.get(s["id"], "new")


def nice(t: str) -> str:
    return t.replace("_", " ")


# ---------------- look and feel ----------------
ASSETS = APP_DIR / "assets"
SEA, SAND, INK = "#0B4F6C", "#E9D8A6", "#1B1B1B"
LEVEL_STYLE = {"emergency": ("#7F1D1D", "#FEE2E2"), "extra_high": ("#B91C1C", "#FEE2E2"),
               "high": ("#B45309", "#FEF3C7"), "medium": ("#1D4ED8", "#DBEAFE"), "low": ("#15803D", "#DCFCE7")}
BAND_TEXT = {"red": "Clean up now", "amber": "Check soon", "green": "Low priority"}

st.markdown(f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
html, body, [class*="css"], .stMarkdown, button, input, select {{ font-family: 'Inter', sans-serif; }}
.block-container {{ padding-top: 1.2rem; max-width: 1200px; }}
.stDeployButton, footer, #MainMenu {{ display: none !important; }}
h1, h2, h3 {{ color: {SEA}; letter-spacing: -0.02em; }}
.cw-card {{ background: #fff; border: 1px solid #ECE4CC; border-radius: 16px; padding: 18px 20px;
           box-shadow: 0 2px 10px rgba(11,79,108,.06); margin-bottom: 12px; }}
.cw-kpi {{ background: #fff; border: 1px solid #ECE4CC; border-radius: 16px; padding: 14px 16px;
          box-shadow: 0 2px 10px rgba(11,79,108,.06); height: 100%; }}
.kpi-grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 14px; }}
@media (max-width: 640px) {{ .kpi-grid {{ grid-template-columns: repeat(2, 1fr); gap: 8px; }} .cw-kpi .v {{ font-size: 1.5rem !important; }}
  .cw-kpi {{ padding: 10px 12px !important; }} .cw-kpi .l {{ font-size: .68rem !important; }} }}
.cw-kpi .v {{ font-size: 2rem; font-weight: 800; color: {SEA}; line-height: 1.1; }}
.cw-kpi .l {{ font-size: .8rem; color: #6B7280; text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }}
.cw-kpi.red .v {{ color: #DC2626; }} .cw-kpi.em .v {{ color: #7F1D1D; }} .cw-kpi.green .v {{ color: #16A34A; }}
.pill {{ display: inline-block; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: .85rem; color: #fff; }}
.pill.red {{ background: #DC2626; }} .pill.amber {{ background: #F59E0B; }} .pill.green {{ background: #16A34A; }}
.pill.grey {{ background: #9CA3AF; }}
.pill.em {{ background: #7F1D1D; animation: pulse 1.2s infinite; }}
@keyframes pulse {{ 0% {{ box-shadow: 0 0 0 0 rgba(220,38,38,.7); }} 70% {{ box-shadow: 0 0 0 10px rgba(220,38,38,0); }} 100% {{ box-shadow: 0 0 0 0 rgba(220,38,38,0); }} }}
.chip {{ display: inline-block; padding: 3px 10px; margin: 3px 4px 3px 0; border-radius: 8px; font-size: .85rem; font-weight: 600; }}
.status-big {{ font-size: 1.6rem; font-weight: 800; margin: 2px 0 4px 0; }}
.muted {{ color: #6B7280; font-size: .9rem; }}
.emergency {{ background: #7F1D1D; color: #fff; border-radius: 16px; padding: 16px 20px; font-size: 1.15rem;
             font-weight: 700; margin-bottom: 12px; animation: pulse 1.2s infinite; }}
.step {{ display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%;
        background: {SEA}; color: #fff; font-weight: 700; font-size: .85rem; margin-right: 8px; }}
.steptitle {{ font-weight: 700; color: {SEA}; font-size: 1.05rem; margin: 6px 0; }}
.site-row {{ display: flex; align-items: center; gap: 14px; padding: 10px 14px; border-radius: 12px; background: #fff;
            border: 1px solid #ECE4CC; margin-bottom: 8px; }}
.site-row .id {{ font-weight: 800; color: {SEA}; width: 44px; }}
.site-row .score {{ margin-left: auto; font-weight: 700; color: {INK}; }}
.stTabs [data-baseweb="tab"] {{ font-size: 1rem; font-weight: 600; padding: 10px 14px; }}
.stButton > button[kind="primary"] {{ border-radius: 12px; font-weight: 700; padding: .7rem 1rem; }}
.sim-note {{ background: #FFF8E1; border: 1px dashed #E9D8A6; border-radius: 10px; padding: 6px 12px; font-size: .8rem; color: #6B5B2E; }}
</style>
""", unsafe_allow_html=True)


def pill(band: str | None, emergency: bool = False) -> str:
    if emergency:
        return '<span class="pill em">🚨 EMERGENCY</span>'
    if not band:
        return '<span class="pill grey">not surveyed</span>'
    return f'<span class="pill {band}">{BAND_TEXT[band]}</span>'


def chips(counts: dict) -> str:
    out = []
    for t, n in sorted(counts.items(), key=lambda kv: list(LEVEL_STYLE).index(TYPE_LEVEL[kv[0]])):
        if n:
            fg, bg = LEVEL_STYLE[TYPE_LEVEL[t]]
            out.append(f'<span class="chip" style="color:{fg};background:{bg}">{n} × {nice(t)}</span>')
    return "".join(out) or '<span class="muted">nothing found</span>'


def kpi_row(items):
    """items: list of (value, label, css class). Four across on a computer, 2 x 2 on a phone."""
    cells = "".join(f'<div class="cw-kpi {c}"><div class="v">{v}</div><div class="l">{l}</div></div>' for v, l, c in items)
    st.markdown(f'<div class="kpi-grid">{cells}</div>', unsafe_allow_html=True)


def card(html: str):
    st.markdown(f'<div class="cw-card">{html}</div>', unsafe_allow_html=True)


# ---------------- who is using the app ----------------
try:  # local secrets (.env, never uploaded); online they come from the hosting site's secrets
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass

def secret(name: str, default: str | None = None) -> str | None:
    v = os.getenv(name)
    if not v:
        try:
            v = st.secrets.get(name)
        except Exception:
            v = None
    return v or default


DRONE_KEY = secret("DRONE_KEY", "demo-drone")   # set DRONE_KEY in .env / hosting secrets for the real demo
IS_DRONE = st.query_params.get("drone") == DRONE_KEY


def telegram_ready() -> bool:
    if not (os.getenv("TELEGRAM_BOT_TOKEN") and os.getenv("TELEGRAM_CHAT_ID")):
        try:
            from dotenv import load_dotenv
            load_dotenv(ROOT / ".env")
        except ImportError:
            pass
    return bool(os.getenv("TELEGRAM_BOT_TOKEN") and os.getenv("TELEGRAM_CHAT_ID"))


def alert_site(data: dict, site: dict) -> str:
    """Send one site to the clean-up team on Telegram. Returns a short message for the screen."""
    if not telegram_ready():
        return "Telegram not set up, so no message was sent."
    from alert import send_alerts
    one = dict(data, sites=[dict(site, band="red")])  # the team is being dispatched to this site
    tmp = OUT / data["survey"] / f"_alert_{site['id']}.json"
    tmp.write_text(json.dumps(one), encoding="utf-8")
    try:
        res = send_alerts(tmp)
        secs = res.get("seconds_since_finished") or []
        return f"Telegram alert sent" + (f" ({max(secs):.0f} s after the photo)." if secs else ".")
    except Exception as e:  # never show the token
        return f"Could not send the alert: {type(e).__name__}"
    finally:
        tmp.unlink(missing_ok=True)


def set_review(survey: str, sid: str, status: str | None) -> None:
    d = load_survey(survey)
    for s in d["sites"]:
        if s["id"] == sid:
            if status:
                s["review"] = {"status": status, "at": datetime.now().isoformat(timespec="seconds")}
            else:
                s.pop("review", None)
    save_survey(d)
    st.session_state["seen_stamp"] = max((x.stat().st_mtime for x in (sites_path("survey1"), sites_path("survey2"))
                                          if x.exists()), default=0.0)  # our own change, not a drone photo


REVIEW_TEXT = {"team_sent": "🚛 Team sent", "false_alarm": "✖ False alarm"}

# ---------------- sidebar ----------------
if (ASSETS / "logo.png").is_file():
    st.sidebar.image(str(ASSETS / "logo.png"), use_container_width=True)
else:
    st.sidebar.title("🌊 Nawras Watch")
st.sidebar.caption("Drone uplink" if IS_DRONE else "Review dashboard for clean-up teams")
survey_label = st.sidebar.radio("Which survey?", list(SURVEYS))
SURVEY = SURVEYS[survey_label]
st.sidebar.markdown('<div class="sim-note">📍 GPS points are <b>simulated</b> (route along Al Mirfa beach). '
                    'A phone stands in for the drone.</div>', unsafe_allow_html=True)
st.sidebar.write("")
st.sidebar.markdown("**Urgency rules**")
st.sidebar.markdown("".join(
    f'<span class="chip" style="color:{LEVEL_STYLE[lv][0]};background:{LEVEL_STYLE[lv][1]}">{txt}</span>'
    for lv, txt in [("emergency", "oil sheen · emergency"), ("extra_high", "metal, e-waste · extra high"),
                    ("high", "plastic, glass · high"), ("medium", "other · medium"), ("low", "paper, cloth · low")]),
    unsafe_allow_html=True)
try:
    st.sidebar.caption(f"AI model: `{model_path().name}`")
except FileNotFoundError as e:
    st.sidebar.error(str(e))

data = load_survey(SURVEY)
done_ids = {s["id"] for s in data["sites"]}
pts = route()

# =====================================================================
# DRONE SIDE: the only place photos can come in (secret link ?drone=KEY)
# =====================================================================
if IS_DRONE:
    conf = st.sidebar.slider("Detection confidence", 0.05, 0.9, 0.25, 0.05)
    with st.sidebar.expander("Start this survey again"):
        if st.button("Delete this survey's results"):
            sites_path(SURVEY).unlink(missing_ok=True)
            st.session_state.pop("last", None)
            st.rerun()
    st.markdown(f'<h2 style="margin-bottom:0">🛸 Drone uplink</h2><div class="muted">{survey_label} · '
                f'photos sent from here appear on the review dashboard.</div>', unsafe_allow_html=True)
    st.progress(len(done_ids) / len(pts), text=f"{len(done_ids)} of {len(pts)} sites done")
    next_i = next((i for i, p in enumerate(pts) if p["id"] not in done_ids), 0)
    labels = [f"{p['id']} · {p['spot']}" + ("  ✓" if p["id"] in done_ids else "") for p in pts]
    pick = st.selectbox("GPS point", range(len(pts)), index=next_i, format_func=lambda i: labels[i])
    site = pts[pick]
    mode = st.radio("Photo source", ["📷 Camera", "🖼️ File"], horizontal=True, label_visibility="collapsed")
    photo = (st.camera_input("Photo", label_visibility="collapsed") if mode.startswith("📷")
             else st.file_uploader("Photo", type=["jpg", "jpeg", "png"], label_visibility="collapsed"))
    if st.button("📡 Send to Nawras Watch", type="primary", use_container_width=True, disabled=photo is None):
        img = Image.open(io.BytesIO(photo.getvalue()))
        with st.spinner("Analysing on the server…"):
            r = detect(img, conf=conf)
        sc = score_site(r["counts"])
        folder = OUT / SURVEY
        folder.mkdir(parents=True, exist_ok=True)
        raw_p, ann_p = folder / f"{site['id']}.jpg", folder / f"{site['id']}_boxes.jpg"
        img.convert("RGB").save(raw_p, quality=88)
        r["annotated"].save(ann_p, quality=88)
        now = datetime.now().isoformat(timespec="seconds")
        entry = {"id": site["id"], "lat": site["lat"], "lon": site["lon"], "location_simulated": True,
                 "image": str(raw_p.relative_to(ROOT)).replace("\\", "/"),
                 "annotated_image": str(ann_p.relative_to(ROOT)).replace("\\", "/"),
                 "counts": r["counts"], "detections": r["detections"], **sc, "photo_time": now}
        data["sites"] = sorted([s for s in data["sites"] if s["id"] != site["id"]] + [entry], key=lambda s: s["id"])
        data["started_at"] = data["started_at"] or now
        data["finished_at"] = now
        data["model"] = r["model"]
        add_change_labels(data)
        save_survey(data)
        msg = None
        if entry["emergency"]:   # oil: no waiting for a human, alert at once
            msg = alert_site(data, next(s for s in data["sites"] if s["id"] == site["id"]))
            d2 = load_survey(SURVEY)
            for x in d2["sites"]:
                if x["id"] == site["id"]:
                    x["auto_alert"] = {"sent": msg.startswith("Telegram alert sent"), "at": datetime.now().isoformat(timespec="seconds")}
            save_survey(d2)
        st.session_state["last"] = (site["id"], msg)
        st.rerun()
    last = st.session_state.get("last")
    if last:
        s = next((x for x in data["sites"] if x["id"] == last[0]), None)
        if s:
            if s["emergency"]:
                st.markdown(f'<div class="emergency">🚨 EMERGENCY at {s["id"]}: oil sheen. {last[1] or ""}</div>',
                            unsafe_allow_html=True)
            card(f'<b>{s["id"]} sent ✓</b> &nbsp;{pill(s["band"], s["emergency"])}'
                 f'<div style="margin-top:8px">{chips(s["counts"])}</div>')
            st.image(str(ROOT / s["annotated_image"]), use_container_width=True)
    st.stop()

# =====================================================================
# REVIEW WEBSITE: look at what the drone found, decide what to do
# =====================================================================
if (ASSETS / "banner.png").is_file():
    st.image(str(ASSETS / "banner.png"), use_container_width=True)


def survey_stamp() -> float:
    p1, p2 = sites_path("survey1"), sites_path("survey2")
    return max((p.stat().st_mtime for p in (p1, p2) if p.exists()), default=0.0)


@st.fragment(run_every=4)
def live_watch():
    """Every 4 seconds: if the drone has sent something new, refresh the whole page."""
    stamp = survey_stamp()
    seen = st.session_state.setdefault("seen_stamp", stamp)
    if stamp != seen:
        st.session_state["seen_stamp"] = stamp
        st.toast("📡 New photo from the drone", icon="🛸")
        st.rerun(scope="app")
    st.markdown(f'<div class="muted" style="text-align:right">🟢 Live · updates automatically when the drone sends a photo · '
                f'{datetime.now().strftime("%H:%M:%S")}</div>', unsafe_allow_html=True)


live_watch()

reds = sum(s["band"] == "red" for s in data["sites"])
ems = sum(s["emergency"] for s in data["sites"])
waiting = sum(1 for s in data["sites"] if s["band"] != "green" and "review" not in s)
kpi_row([(f"{len(data['sites'])}<span style='font-size:1rem;color:#9CA3AF'> / {len(pts)}</span>", "sites surveyed", ""),
         (reds, "red sites", "red"), (ems, "oil emergencies", "em" if ems else "green"),
         (waiting, "waiting for review", "red" if waiting else "green")])

tab_map, tab_review, tab_compare, tab_report = st.tabs(["🗺️ Map", "🔎 Review sites", "🔁 Before / after", "📄 Report"])

# ---------------- map ----------------
with tab_map:
    by_id = {s["id"]: s for s in data["sites"]}
    rows = []
    for p in pts:
        s = by_id.get(p["id"])
        band = s["band"] if s else None
        rows.append({"id": p["id"], "lat": p["lat"], "lon": p["lon"], "spot": p["spot"],
                     "status": ("🚨 EMERGENCY" if s["emergency"] else BAND_TEXT[band]) if s else "not surveyed yet",
                     "score": s["score"] if s else "-",
                     "found": ", ".join(f"{n} {nice(t)}" for t, n in s["counts"].items() if n) if s else "",
                     "review": REVIEW_TEXT.get((s or {}).get("review", {}).get("status"), ""),
                     "color": ([127, 29, 29, 255] if s["emergency"] else BAND_RGB[band] + [235]) if s else [148, 163, 184, 170],
                     "radius": 34 if (s and band == "red") else 22 if s else 14})
    df = pd.DataFrame(rows)
    st.pydeck_chart(pdk.Deck(
        map_provider="carto", map_style=pdk.map_styles.CARTO_ROAD,
        initial_view_state=pdk.ViewState(latitude=24.0978, longitude=53.5102, zoom=14.8),
        layers=[
            pdk.Layer("PathLayer", [{"path": [[p["lon"], p["lat"]] for p in pts]}], get_path="path",
                      get_color=[11, 79, 108, 120], width_min_pixels=3),
            pdk.Layer("ScatterplotLayer", df, get_position="[lon, lat]", get_fill_color="color", get_radius="radius",
                      pickable=True, stroked=True, get_line_color=[255, 255, 255], line_width_min_pixels=2),
            pdk.Layer("TextLayer", df, get_position="[lon, lat]", get_text="id", get_size=12, get_color=[27, 27, 27],
                      get_pixel_offset=[0, -18]),
        ],
        tooltip={"html": "<b>{id}</b> · {status}<br/>{spot}<br/>score {score}<br/>{found}<br/>{review}",
                 "style": {"backgroundColor": "#0B4F6C", "color": "white", "borderRadius": "8px"}}), height=460)
    st.markdown(f'{pill("red")} {pill("amber")} {pill("green")} {pill(None)} &nbsp;'
                '<span class="muted">Line = drone route. Locations simulated.</span>', unsafe_allow_html=True)
    if not data["sites"]:
        card('<div class="muted">No drone photos yet for this survey. They appear here as soon as the drone sends them.</div>')
    else:
        st.subheader("Clean-up priority")
        for s in sorted(data["sites"], key=lambda s: (not s["emergency"], -s["score"])):
            rv = REVIEW_TEXT.get(s.get("review", {}).get("status"), "awaiting review" if s["band"] != "green" else "")
            st.markdown(f'<div class="site-row"><span class="id">{s["id"]}</span>{pill(s["band"], s["emergency"])}'
                        f'<span>{chips(s["counts"])}</span><span class="score">{rv} · score {s["score"]}</span></div>',
                        unsafe_allow_html=True)

# ---------------- review sites ----------------
with tab_review:
    if not data["sites"]:
        card('<div class="muted">Nothing to review yet.</div>')
    else:
        show = st.radio("Show", ["Waiting for review", "All sites", "Team sent", "False alarms"], horizontal=True)
        flt = {"Waiting for review": lambda s: "review" not in s and s["band"] != "green",
               "All sites": lambda s: True,
               "Team sent": lambda s: s.get("review", {}).get("status") == "team_sent",
               "False alarms": lambda s: s.get("review", {}).get("status") == "false_alarm"}[show]
        todo = [s for s in sorted(data["sites"], key=lambda s: (not s["emergency"], -s["score"])) if flt(s)]
        if not todo:
            st.success("Nothing here. 🎉")
        for s in todo:
            with st.container(border=True):
                a, b = st.columns([3, 2], gap="medium")
                a.image(str(ROOT / s["annotated_image"]), use_container_width=True)
                with b:
                    st.markdown(f'<div class="status-big" style="color:{SEA}">{s["id"]}</div>'
                                f'{pill(s["band"], s["emergency"])} <span class="muted">score {s["score"]}</span>'
                                f'<div class="muted" style="margin-top:6px">{s["reason"]} · {s.get("change", "")}'
                                f' · photo {str(s.get("photo_time", ""))[11:16]}</div>'
                                f'<div style="margin-top:8px">{chips(s["counts"])}</div>', unsafe_allow_html=True)
                    rv = s.get("review", {}).get("status")
                    if rv:
                        st.info(f"{REVIEW_TEXT[rv]} at {s['review']['at'][11:16]}")
                        if st.button("↺ Undo", key=f"undo_{s['id']}"):
                            set_review(SURVEY, s["id"], None)
                            st.rerun()
                    else:
                        if st.button("🚛 Send clean-up team", key=f"team_{s['id']}", type="primary", use_container_width=True):
                            st.session_state[f"msg_{s['id']}"] = alert_site(data, s)
                            set_review(SURVEY, s["id"], "team_sent")
                            st.rerun()
                        if st.button("✖ False alarm", key=f"fa_{s['id']}", use_container_width=True):
                            set_review(SURVEY, s["id"], "false_alarm")
                            st.rerun()
                    if st.session_state.get(f"msg_{s['id']}"):
                        st.caption(st.session_state[f"msg_{s['id']}"])

# ---------------- compare ----------------
with tab_compare:
    s1, s2 = load_survey("survey1")["sites"], load_survey("survey2")["sites"]
    if not s1 or not s2:
        card('<div class="steptitle">Before and after</div><div class="muted">When the drone has flown '
             '<b>Survey 1</b> and, after the clean-up, <b>Survey 2</b>, the comparison appears here.</div>')
    else:
        rows = compare(s1, s2)
        cnt = {k: sum(r["change"] == k for r in rows) for k in ("cleared", "still there", "new")}
        items1 = sum(sum(s["counts"].values()) for s in s1)
        items2 = sum(sum(s["counts"].values()) for s in s2)
        drop = f"{(items1 - items2) / items1:.0%}" if items1 else "-"
        kpi_row([(cnt["cleared"], "✅ sites cleared", "green"), (cnt["still there"], "⚠️ still there", "red"),
                 (cnt["new"], "🆕 new litter", ""), (drop, f"less litter ({items1} → {items2})", "green")])
        both = sorted({s["id"] for s in s1} & {s["id"] for s in s2})
        if both:
            sid = st.selectbox("See a site before and after", both)
            change = next(r["change"] for r in rows if r["id"] == sid)
            st.markdown(f'<div class="muted">Site {sid}: <b>{change}</b></div>', unsafe_allow_html=True)
            a, b = st.columns(2)
            a.image(str(ROOT / next(s for s in s1 if s["id"] == sid)["annotated_image"]), caption="Survey 1 · before", use_container_width=True)
            b.image(str(ROOT / next(s for s in s2 if s["id"] == sid)["annotated_image"]), caption="Survey 2 · after", use_container_width=True)
        with st.expander("All sites"):
            st.dataframe(pd.DataFrame(rows), hide_index=True, use_container_width=True)

# ---------------- report ----------------
with tab_report:
    if not data["sites"]:
        card('<div class="muted">The report is available once the drone has sent photos.</div>')
    else:
        sent = sum(1 for s in data["sites"] if s.get("review", {}).get("status") == "team_sent")
        fa = sum(1 for s in data["sites"] if s.get("review", {}).get("status") == "false_alarm")
        c1, c2 = st.columns(2, gap="large")
        with c1:
            card('<div class="steptitle">📘 Detailed report</div><div class="muted">Summary, one page per site (photo, every item '
                 'with its confidence and urgency, GPS, time, decision), before/after, and how the AI was tested.</div>')
            if st.button("Make the detailed report", type="primary", use_container_width=True):
                from report_detailed import make_detailed_report
                pdf = OUT / SURVEY / f"detailed_report_{SURVEY}.pdf"
                with st.spinner("Writing the detailed report…"):
                    make_detailed_report(sites_path(SURVEY), pdf)
                st.session_state["detailed_pdf"] = str(pdf)
            if st.session_state.get("detailed_pdf") and Path(st.session_state["detailed_pdf"]).is_file():
                pdf = Path(st.session_state["detailed_pdf"])
                st.download_button("⬇️ Download the detailed report", pdf.read_bytes(), file_name=pdf.name,
                                   mime="application/pdf", use_container_width=True)
        with c2:
            card('<div class="steptitle">📄 Short report</div><div class="muted">Two pages: totals and the ranked list of sites.</div>')
            if st.button("Make the short report", use_container_width=True):
                from report import make_report
                pdf = OUT / SURVEY / f"report_{SURVEY}.pdf"
                with st.spinner("Writing the report…"):
                    make_report(sites_path(SURVEY), pdf)
                st.download_button("⬇️ Download the short report", pdf.read_bytes(), file_name=pdf.name,
                                   mime="application/pdf", use_container_width=True)

        st.subheader("Report on screen")
        totals = {t: sum(s["counts"].get(t, 0) for s in data["sites"]) for t in TYPES}
        st.markdown(f'<div class="muted">{len(data["sites"])} sites · {sum(totals.values())} items · {reds} red · {ems} oil emergencies · '
                    f'{sent} teams sent · {fa} false alarms · {waiting} waiting</div>', unsafe_allow_html=True)
        st.dataframe(pd.DataFrame([{"type": nice(t), "items": n, "urgency": nice(TYPE_LEVEL[t]),
                                    "sites": sum(1 for s in data["sites"] if s["counts"].get(t))}
                                   for t, n in totals.items()]).sort_values("items", ascending=False),
                     hide_index=True, use_container_width=True)
        for s in sorted(data["sites"], key=lambda s: (not s["emergency"], -s["score"])):
            label = ("🚨 " if s["emergency"] else BAND_ICON[s["band"]] + " ") + f"{s['id']} · score {s['score']} · " \
                    + REVIEW_TEXT.get(s.get("review", {}).get("status"), "waiting for review")
            with st.expander(label):
                a, b = st.columns([3, 2])
                a.image(str(ROOT / s["annotated_image"]), use_container_width=True)
                b.markdown(f'{pill(s["band"], s["emergency"])}<div class="muted" style="margin:6px 0">{s["reason"]}<br/>'
                           f'GPS (simulated) {s["lat"]:.5f}, {s["lon"]:.5f}<br/>photo {str(s.get("photo_time", "")).replace("T", " ")}<br/>'
                           f'change: {s.get("change", "-")}</div>', unsafe_allow_html=True)
                if s.get("detections"):
                    b.dataframe(pd.DataFrame([{"type": nice(d["type"]), "confidence": f"{d['conf']:.0%}",
                                               "urgency": nice(TYPE_LEVEL[d["type"]])} for d in s["detections"]]),
                                hide_index=True, use_container_width=True)
        if not telegram_ready():
            st.caption("Telegram isn't set up yet, so 'Send clean-up team' only records the decision.")
