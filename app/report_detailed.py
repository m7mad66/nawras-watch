"""Detailed survey report (PDF): summary, one page per site, before/after, method and limits.

Owner: Claude. (Neon's app/report.py is the short 2-page report; this one is the full version.)
Usage (try it):  python app/report_detailed.py outputs/survey1/sites.json outputs/survey1/detailed.pdf
Uses only built-in PDF fonts, so it runs the same on Windows and on the hosting server.
"""
from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table,
                                TableStyle)

APP_DIR = Path(__file__).resolve().parent
ROOT = APP_DIR.parent
sys.path.insert(0, str(APP_DIR))
from changes import compare  # noqa: E402
from scoring import LEVEL_POINTS, TYPE_LEVEL  # noqa: E402

SEA = colors.HexColor("#0B4F6C")
SAND = colors.HexColor("#F4EEDC")
BAND_COL = {"red": colors.HexColor("#DC2626"), "amber": colors.HexColor("#D97706"), "green": colors.HexColor("#16A34A")}
BAND_TEXT = {"red": "CLEAN UP NOW", "amber": "CHECK SOON", "green": "LOW PRIORITY"}
LEVEL_TEXT = {"emergency": "EMERGENCY", "extra_high": "extra high", "high": "high", "medium": "medium", "low": "low"}
REVIEW_TEXT = {"team_sent": "Clean-up team sent", "false_alarm": "Marked as false alarm"}
TYPES = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"]
# Real results of training run 4 (Colab, 19 Dec 2026), photos never seen in training.
EXAMS = [("Same 37 photos as run 1", 0.427, 0.396, 0.487), ("Oil photos", 0.711, 0.808, 0.750),
              ("Beach photos", 0.480, 0.528, 0.465), ("E-waste photos", 0.978, 0.963, 0.891),
              ("Mixed litter (TACO)", 0.173, 0.268, 0.234), ("Drone beach photos", 0.672, 0.727, 0.600)]

ss = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=ss["Title"], textColor=SEA, fontSize=22, spaceAfter=4)
H2 = ParagraphStyle("h2", parent=ss["Heading2"], textColor=SEA, spaceBefore=10, spaceAfter=6)
BODY = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13)
SMALL = ParagraphStyle("s", parent=BODY, fontSize=8, leading=10, textColor=colors.HexColor("#555555"))
CELL = ParagraphStyle("c", parent=BODY, fontSize=8.5, leading=10.5)
BIG = ParagraphStyle("big", parent=BODY, fontSize=20, leading=22, alignment=TA_CENTER, textColor=SEA, fontName="Helvetica-Bold")


def nice(t: str) -> str:
    return t.replace("_", " ")


def hhmm(ts: str | None) -> str:
    return ts[11:16] if ts and len(ts) >= 16 else "-"


def table(rows, widths, header=True, zebra=True):
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [("FONTSIZE", (0, 0), (-1, -1), 8.5), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
             ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#D9D2BC")),
             ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), SEA), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                  ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold")]
    if zebra:
        style += [("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SAND])]
    t.setStyle(TableStyle(style))
    return t


def kpis(items):
    cells = [[Paragraph(str(v), BIG) for v, _ in items], [Paragraph(l, ParagraphStyle("k", parent=SMALL, alignment=TA_CENTER)) for _, l in items]]
    t = Table(cells, colWidths=[180 * mm / len(items)] * len(items))
    t.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#D9D2BC")),
                           ("INNERGRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#ECE4CC")),
                           ("BACKGROUND", (0, 0), (-1, -1), colors.white), ("TOPPADDING", (0, 0), (-1, -1), 6)]))
    return t


def photo(path: Path, max_w: float, max_h: float):
    if not path.is_file():
        return Paragraph("(photo missing)", SMALL)
    w, h = ImageReader(str(path)).getSize()
    k = min(max_w / w, max_h / h)
    return Image(str(path), width=w * k, height=h * k)


def status_badge(site: dict):
    txt = "EMERGENCY: OIL SHEEN" if site.get("emergency") else BAND_TEXT[site["band"]]
    col = colors.HexColor("#7F1D1D") if site.get("emergency") else BAND_COL[site["band"]]
    t = Table([[Paragraph(f'<font color="white"><b>{txt}</b></font>', CELL)]], colWidths=[60 * mm])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), col), ("LEFTPADDING", (0, 0), (-1, -1), 6)]))
    return t


def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(colors.HexColor("#777777"))
    canvas.drawString(15 * mm, 10 * mm, "Nawras Watch - detailed survey report. GPS points are simulated unless a site says otherwise.")
    canvas.drawRightString(195 * mm, 10 * mm, f"page {doc.page}")
    canvas.setStrokeColor(SEA)
    canvas.setLineWidth(2)
    canvas.line(15 * mm, 287 * mm, 195 * mm, 287 * mm)
    canvas.restoreState()


def make_detailed_report(sites_json_path, out_pdf_path) -> str:
    data = json.loads(Path(sites_json_path).read_text(encoding="utf-8"))
    sites = sorted(data.get("sites", []), key=lambda s: (not s.get("emergency"), -s.get("score", 0), s["id"]))
    survey = data.get("survey", "survey")
    prev_sites = []
    if data.get("previous_survey"):
        pp = Path(sites_json_path).parent.parent / data["previous_survey"] / "sites.json"
        if pp.is_file():
            prev_sites = json.loads(pp.read_text(encoding="utf-8")).get("sites", [])
    prev_by_id = {s["id"]: s for s in prev_sites}

    totals = {t: sum(s["counts"].get(t, 0) for s in sites) for t in TYPES}
    bands = {b: sum(s["band"] == b for s in sites) for b in ("red", "amber", "green")}
    ems = sum(bool(s.get("emergency")) for s in sites)
    reviewed = {k: sum(s.get("review", {}).get("status") == k for s in sites) for k in REVIEW_TEXT}
    waiting = sum(1 for s in sites if s["band"] != "green" and "review" not in s)

    story = []
    logo = ROOT / "app" / "assets" / "logo.png"
    if logo.is_file():
        story += [photo(logo, 70 * mm, 24 * mm), Spacer(1, 4)]
    story += [Paragraph("Detailed survey report", H1),
              Paragraph(f"<b>{survey.replace('survey', 'Survey ')}</b> - Al Dhafra coast (Al Mirfa beach route) - "
                        f"photos {hhmm(data.get('started_at'))} to {hhmm(data.get('finished_at'))}, "
                        f"{(data.get('finished_at') or '')[:10]} - AI model: {data.get('model') or '-'} - "
                        f"report made {datetime.now().strftime('%Y-%m-%d %H:%M')}", SMALL),
              Spacer(1, 8),
              kpis([(len(sites), "sites surveyed"), (sum(totals.values()), "items found"), (bands["red"], "red sites"),
                    (ems, "oil emergencies"), (waiting, "waiting for review")]),
              Spacer(1, 6)]
    if ems:
        em_ids = ", ".join(s["id"] for s in sites if s.get("emergency"))
        sent_ids = [s["id"] for s in sites if s.get("emergency") and s.get("auto_alert", {}).get("sent")]
        how = ("Clean-up teams were alerted automatically on Telegram when the photo arrived"
               + ("" if len(sent_ids) == ems else f" (for {', '.join(sent_ids)})") + "." if sent_ids
               else "No automatic Telegram alert was sent (Telegram not set up), so act on this now.")
        t = Table([[Paragraph(f'<font color="white"><b>EMERGENCY: oil sheen at {em_ids}.</b> {how}</font>', BODY)]],
                  colWidths=[180 * mm])
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#7F1D1D")), ("LEFTPADDING", (0, 0), (-1, -1), 8),
                               ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
        story += [t, Spacer(1, 6)]

    story.append(Paragraph("What was found, by type", H2))
    rows = [["Type", "Items", "Urgency level", "Points each", "Sites with it"]]
    for t in sorted(TYPES, key=lambda t: (list(LEVEL_TEXT).index(TYPE_LEVEL[t]), t)):
        pts = "always red" if TYPE_LEVEL[t] == "emergency" else str(LEVEL_POINTS[TYPE_LEVEL[t]])
        rows.append([nice(t), totals[t], LEVEL_TEXT[TYPE_LEVEL[t]], pts, sum(1 for s in sites if s["counts"].get(t))])
    story.append(table(rows, [40 * mm, 22 * mm, 40 * mm, 32 * mm, 32 * mm]))
    story.append(Paragraph("Site score = sum of (items x points). Red at 10 or more, amber at 4 or more, otherwise green. "
                           "Any oil sheen makes the site red and an emergency.", SMALL))

    story.append(Paragraph("Clean-up priority and decisions", H2))
    rows = [["#", "Site", "Status", "Score", "Found", "Change", "Decision"]]
    for i, s in enumerate(sites, 1):
        found = ", ".join(f"{n} {nice(t)}" for t, n in s["counts"].items() if n) or "nothing"
        dec = REVIEW_TEXT.get(s.get("review", {}).get("status"), "waiting" if s["band"] != "green" else "-")
        st = "EMERGENCY" if s.get("emergency") else s["band"]
        rows.append([i, s["id"], st, s["score"], Paragraph(found, CELL), s.get("change", "-"), Paragraph(dec, CELL)])
    t = table(rows, [8 * mm, 14 * mm, 24 * mm, 14 * mm, 58 * mm, 24 * mm, 38 * mm])
    for r, s in enumerate(sites, 1):
        col = colors.HexColor("#7F1D1D") if s.get("emergency") else BAND_COL[s["band"]]
        t.setStyle(TableStyle([("TEXTCOLOR", (2, r), (2, r), col), ("FONTNAME", (2, r), (2, r), "Helvetica-Bold")]))
    story.append(t)

    # time from photo to decision (real timestamps)
    waits = []
    for s in sites:
        rv = s.get("review", {})
        if rv.get("at") and s.get("photo_time"):
            try:
                waits.append((datetime.fromisoformat(rv["at"]) - datetime.fromisoformat(s["photo_time"])).total_seconds())
            except ValueError:
                pass
    story.append(Paragraph("Response", H2))
    story.append(Paragraph(
        f"Decisions made: {reviewed['team_sent']} clean-up team(s) sent, {reviewed['false_alarm']} false alarm(s), "
        f"{waiting} site(s) still waiting. "
        + (f"Average time from drone photo to human decision: <b>{sum(waits) / len(waits) / 60:.1f} minutes</b> "
           f"(fastest {min(waits) / 60:.1f}, slowest {max(waits) / 60:.1f}). " if waits else "")
        + "Oil emergencies do not wait for a decision: when Telegram is set up, the alert is sent as soon as the photo is analysed.", BODY))

    if prev_sites:
        rows_c = compare(prev_sites, data["sites"])
        cnt = {k: sum(r["change"] == k for r in rows_c) for k in ("cleared", "still there", "new", "clean")}
        i1 = sum(sum(s["counts"].values()) for s in prev_sites)
        i2 = sum(totals.values())
        story.append(Paragraph(f"Before and after ({data['previous_survey'].replace('survey', 'Survey ')} vs this survey)", H2))
        story.append(kpis([(cnt["cleared"], "sites cleared"), (cnt["still there"], "still there"), (cnt["new"], "new litter"),
                           (f"{(i1 - i2) / i1:.0%}" if i1 else "-", f"less litter ({i1} to {i2} items)")]))

    # one page per site
    for s in sites:
        story.append(PageBreak())
        story.append(Paragraph(f"Site {s['id']}", H1))
        story.append(status_badge(s))
        story.append(Spacer(1, 6))
        rv = s.get("review", {})
        info = [[f"GPS ({'simulated' if s.get('location_simulated', True) else 'from the ' + s.get('gps', 'photo')})", f"{s['lat']:.6f}, {s['lon']:.6f}"],
                ["Photo time", (s.get("photo_time") or "-").replace("T", " ")],
                ["Urgency score", f"{s['score']}  ({s.get('reason', '')})"],
                ["Change since last survey", s.get("change", "-")],
                ["Reviewer decision", f"{REVIEW_TEXT.get(rv.get('status'), 'waiting for review')}"
                 + (f" at {rv['at'].replace('T', ' ')}" if rv.get("at") else "")]]
        story.append(table([[Paragraph(f"<b>{a}</b>", CELL), Paragraph(str(b), CELL)] for a, b in info],
                           [50 * mm, 130 * mm], header=False))
        story.append(Spacer(1, 8))
        story.append(photo(ROOT / s.get("annotated_image", ""), 180 * mm, 105 * mm))
        story.append(Spacer(1, 6))
        dets = sorted(s.get("detections", []), key=lambda d: (list(LEVEL_TEXT).index(TYPE_LEVEL[d["type"]]), -d["conf"]))
        if dets:
            rows = [["#", "Type", "AI confidence", "Urgency", "Box size (px)"]]
            for i, d in enumerate(dets, 1):
                x1, y1, x2, y2 = d["box"]
                rows.append([i, nice(d["type"]), f"{d['conf']:.0%}", LEVEL_TEXT[TYPE_LEVEL[d["type"]]], f"{x2 - x1:.0f} x {y2 - y1:.0f}"])
            story.append(KeepTogether([Paragraph("Items the AI found", H2),
                                       table(rows, [10 * mm, 40 * mm, 35 * mm, 40 * mm, 55 * mm])]))
        else:
            story.append(Paragraph("The AI found no litter or oil at this site.", BODY))
        p = prev_by_id.get(s["id"])
        if p:
            story.append(KeepTogether([Paragraph("Previous survey at this site", H2),
                                       Table([[photo(ROOT / p.get("annotated_image", ""), 85 * mm, 55 * mm),
                                               Paragraph(f"Band then: <b>{p['band']}</b>, score {p['score']}<br/>Found then: "
                                                         + (", ".join(f"{n} {nice(t)}" for t, n in p["counts"].items() if n) or "nothing"), CELL)]],
                                             colWidths=[90 * mm, 90 * mm])]))

    # method and limits
    story.append(PageBreak())
    story.append(Paragraph("How the AI was tested, and its limits", H1))
    story.append(Paragraph("The detector (YOLO11s, training run 4) learned 7 litter types plus oil sheen from about 7,400 photos and photo crops "
                           "(AquaTrash, TACO, and three Roboflow Universe sets: e-waste, beach litter, oil spills; all CC BY 4.0). "
                           "It was then tested on photos it never saw:", BODY))
    rows = [["Exam", "mAP50 (overall score)", "Precision", "Recall"]] + [[a, f"{b:.3f}", f"{c:.3f}", f"{d:.3f}"] for a, b, c, d in EXAMS]
    story.append(table(rows, [65 * mm, 45 * mm, 35 * mm, 35 * mm]))
    story.append(Paragraph("Precision: when the AI says it found something, how often it is right. Recall: of everything there, how much it found.", SMALL))
    story.append(Paragraph("Known limits", H2))
    for line in ["Crowded scenes with many small items: most items are missed (mixed litter score 0.173).",
                 "Large oil spills: the box often covers only part of the spill; the alert still fires.",
                 "Occasional false alarms (for example a dark rocky island marked as oil). Reviewers mark these as false alarms.",
                 "A phone plays the drone. GPS points are simulated unless a site says otherwise. A real drone flight was not tested."]:
        story.append(Paragraph(f"- {line}", BODY))

    out = Path(out_pdf_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    SimpleDocTemplate(str(out), pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=14 * mm, bottomMargin=16 * mm,
                      title=f"Nawras Watch detailed report - {survey}", author="Nawras Watch").build(story, onFirstPage=footer, onLaterPages=footer)
    return str(out)


if __name__ == "__main__":
    print(make_detailed_report(sys.argv[1], sys.argv[2]))
