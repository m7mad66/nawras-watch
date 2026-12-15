"""Generate a PDF coastal survey report from a sites.json file.

Usage:
    python app/report.py data/sample/sample_sites.json outputs/sample_report.pdf
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (
    Image,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Project palette: sea teal & sand beige
SEA_TEAL = colors.HexColor("#0E7C7B")
LIGHT_TEAL = colors.HexColor("#E8F4F4")
SAND_BG = colors.HexColor("#F7F1E5")
DARK_TEXT = colors.HexColor("#1F2933")
MUTED_TEXT = colors.HexColor("#52606D")
BORDER_GREY = colors.HexColor("#CBD2D9")

BAND_STYLES: dict[str, tuple[colors.Color, colors.Color]] = {
    "red": (colors.HexColor("#FADBD8"), colors.HexColor("#922B21")),
    "amber": (colors.HexColor("#FCF3CF"), colors.HexColor("#9A7D0A")),
    "green": (colors.HexColor("#D5F5E3"), colors.HexColor("#1E8449")),
}


def _format_findings(counts: dict[str, Any] | None) -> str:
    """Turn a site's counts dict into a compact readable summary."""
    if not counts:
        return "None"
    parts: list[str] = []
    for key, value in counts.items():
        try:
            num = int(value)
        except (TypeError, ValueError):
            continue
        if num > 0:
            parts.append(f"{num} {str(key).replace('_', ' ')}")
    return ", ".join(parts) if parts else "None"


def _resolve_image_path(site: dict[str, Any]) -> Path | None:
    """Return an existing image file for the site, or None if missing."""
    raw_path = site.get("annotated_image") or site.get("image")
    if not raw_path:
        return None
    candidate = Path(str(raw_path))
    if candidate.is_file():
        return candidate
    rooted = PROJECT_ROOT / candidate
    if rooted.is_file():
        return rooted
    return None


def _scaled_image(image_path: Path, max_width: float, max_height: float) -> Image | None:
    """Create a ReportLab Image scaled to fit without distortion."""
    try:
        reader = ImageReader(str(image_path))
        img_w, img_h = reader.getSize()
        if not img_w or not img_h:
            return None
        scale = min(max_width / img_w, max_height / img_h)
        return Image(str(image_path), width=img_w * scale, height=img_h * scale)
    except Exception:
        return None


def make_report(sites_json_path: str | Path, out_pdf_path: str | Path) -> str:
    """Build a PDF summary report from sites_json_path and save to out_pdf_path."""
    json_path = Path(sites_json_path)
    if not json_path.is_file():
        raise FileNotFoundError(f"Survey file not found: {json_path}")

    with json_path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)

    out_path = Path(out_pdf_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    sites: list[dict[str, Any]] = list(data.get("sites", []))
    sorted_sites = sorted(
        sites, key=lambda s: float(s.get("score", 0) or 0), reverse=True
    )

    # Calculate totals per litter type
    litter_totals: dict[str, int] = {}
    for site in sites:
        for key, value in (site.get("counts") or {}).items():
            try:
                num = int(value)
            except (TypeError, ValueError):
                num = 0
            litter_totals[key] = litter_totals.get(key, 0) + num

    # Calculate band counts (red, amber, green)
    band_counts = {"red": 0, "amber": 0, "green": 0}
    for site in sites:
        band = str(site.get("band", "")).strip().lower()
        if band in band_counts:
            band_counts[band] += 1

    # Calculate change counts (new, still there, cleared)
    change_counts = {"new": 0, "still there": 0, "cleared": 0}
    for site in sites:
        change = str(site.get("change", "")).strip().lower()
        if change in change_counts:
            change_counts[change] += 1

    any_simulated = any(bool(site.get("location_simulated")) for site in sites)

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=SEA_TEAL,
        alignment=0,
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=MUTED_TEXT,
        spaceAfter=10,
    )
    heading_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        textColor=SEA_TEAL,
        spaceBefore=10,
        spaceAfter=6,
    )
    cell_style = ParagraphStyle(
        "TableCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11,
        textColor=DARK_TEXT,
    )
    caption_style = ParagraphStyle(
        "PhotoCaption",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=DARK_TEXT,
        spaceBefore=3,
        spaceAfter=10,
    )
    footer_note_style = ParagraphStyle(
        "FooterNote",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=11,
        textColor=MUTED_TEXT,
        spaceBefore=12,
    )

    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title="Coastal survey report",
    )

    story: list[Any] = []

    # Page 1 Header
    story.append(Paragraph("Coastal survey report", title_style))

    survey_name = data.get("survey", "Unknown survey")
    started_at = data.get("started_at", "N/A")
    finished_at = data.get("finished_at", "N/A")
    prev_survey = data.get("previous_survey")
    meta_text = (
        f"<b>Survey:</b> {survey_name} &nbsp;|&nbsp; "
        f"<b>Started:</b> {started_at} &nbsp;|&nbsp; "
        f"<b>Finished:</b> {finished_at}"
    )
    if prev_survey:
        meta_text += f" &nbsp;|&nbsp; <b>Compared to:</b> {prev_survey}"
    story.append(Paragraph(meta_text, subtitle_style))

    # Summary Row: Urgency Bands & Changes
    summary_data = [
        ["Urgency bands", "Sites", "Changes since last survey", "Sites"],
        ["Red (high priority)", str(band_counts["red"]), "New", str(change_counts["new"])],
        ["Amber (medium)", str(band_counts["amber"]), "Still there", str(change_counts["still there"])],
        ["Green (low)", str(band_counts["green"]), "Cleared", str(change_counts["cleared"])],
    ]
    summary_table = Table(summary_data, colWidths=[56 * mm, 24 * mm, 64 * mm, 24 * mm])
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), SEA_TEAL),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (1, 0), (1, -1), "CENTER"),
                ("ALIGN", (3, 0), (3, -1), "CENTER"),
                ("BACKGROUND", (0, 1), (1, 1), BAND_STYLES["red"][0]),
                ("TEXTCOLOR", (0, 1), (1, 1), BAND_STYLES["red"][1]),
                ("BACKGROUND", (0, 2), (1, 2), BAND_STYLES["amber"][0]),
                ("TEXTCOLOR", (0, 2), (1, 2), BAND_STYLES["amber"][1]),
                ("BACKGROUND", (0, 3), (1, 3), BAND_STYLES["green"][0]),
                ("TEXTCOLOR", (0, 3), (1, 3), BAND_STYLES["green"][1]),
                ("BACKGROUND", (2, 1), (3, -1), SAND_BG),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GREY),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(summary_table)
    story.append(Spacer(1, 8))

    # Totals per litter type
    story.append(Paragraph("Totals per litter type", heading_style))
    if litter_totals:
        litter_headers = [k.replace("_", " ").title() for k in litter_totals.keys()]
        litter_values = [str(v) for v in litter_totals.values()]
        col_w = (168 * mm) / len(litter_headers)
        litter_table = Table([litter_headers, litter_values], colWidths=[col_w] * len(litter_headers))
        litter_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), LIGHT_TEAL),
                    ("TEXTCOLOR", (0, 0), (-1, 0), SEA_TEAL),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 9),
                    ("FONTSIZE", (0, 1), (-1, 1), 11),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GREY),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(litter_table)
    else:
        story.append(Paragraph("No litter items recorded.", cell_style))

    # Sites Table sorted by score (highest first)
    story.append(Spacer(1, 6))
    story.append(Paragraph("Sites ranked by urgency score (highest first)", heading_style))

    site_rows: list[list[Any]] = [
        ["ID", "Lat", "Lon", "What was found", "Score", "Band", "Change"]
    ]
    site_table_cmds: list[tuple[Any, ...]] = [
        ("BACKGROUND", (0, 0), (-1, 0), SEA_TEAL),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("ALIGN", (4, 0), (5, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GREY),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]

    for row_idx, site in enumerate(sorted_sites, start=1):
        lat = site.get("lat")
        lon = site.get("lon")
        lat_str = f"{lat:.6f}" if isinstance(lat, (int, float)) else str(lat or "")
        lon_str = f"{lon:.6f}" if isinstance(lon, (int, float)) else str(lon or "")
        findings = Paragraph(_format_findings(site.get("counts")), cell_style)
        score_str = str(site.get("score", 0))
        band_raw = str(site.get("band", "")).strip()
        band_key = band_raw.lower()
        change_str = str(site.get("change", ""))

        site_rows.append(
            [
                str(site.get("id", "")),
                lat_str,
                lon_str,
                findings,
                score_str,
                band_raw.upper(),
                change_str,
            ]
        )

        if row_idx % 2 == 0:
            site_table_cmds.append(("BACKGROUND", (0, row_idx), (4, row_idx), SAND_BG))
            site_table_cmds.append(("BACKGROUND", (6, row_idx), (6, row_idx), SAND_BG))

        if band_key in BAND_STYLES:
            bg, fg = BAND_STYLES[band_key]
            site_table_cmds.append(("BACKGROUND", (5, row_idx), (5, row_idx), bg))
            site_table_cmds.append(("TEXTCOLOR", (5, row_idx), (5, row_idx), fg))
            site_table_cmds.append(("FONTNAME", (5, row_idx), (5, row_idx), "Helvetica-Bold"))

    sites_table = Table(
        site_rows,
        colWidths=[14 * mm, 22 * mm, 22 * mm, 56 * mm, 14 * mm, 18 * mm, 22 * mm],
        repeatRows=1,
    )
    sites_table.setStyle(TableStyle(site_table_cmds))
    story.append(sites_table)

    # Photos of the top 3 sites (skip missing images without crashing)
    top_photo_blocks: list[Any] = []
    for rank, site in enumerate(sorted_sites[:3], start=1):
        img_path = _resolve_image_path(site)
        if img_path is None:
            continue
        img_flowable = _scaled_image(img_path, max_width=130 * mm, max_height=75 * mm)
        if img_flowable is None:
            continue
        caption = (
            f"<b>#{rank} — Site {site.get('id', '')}</b> "
            f"(Score: {site.get('score', 0)}, Band: {str(site.get('band', '')).upper()}, "
            f"Change: {site.get('change', 'N/A')}) — "
            f"Found: {_format_findings(site.get('counts'))}"
        )
        top_photo_blocks.append(
            KeepTogether([img_flowable, Paragraph(caption, caption_style)])
        )

    if top_photo_blocks:
        story.append(Spacer(1, 8))
        story.append(Paragraph("Top 3 priority site photos", heading_style))
        story.extend(top_photo_blocks)

    # Simulated location notice at the bottom
    if any_simulated:
        story.append(
            Paragraph("Locations are simulated in this prototype", footer_note_style)
        )

    doc.build(story)
    return str(out_path)


def main(argv: list[str]) -> int:
    if len(argv) < 3:
        print("Usage: python app/report.py <path/to/sites.json> <output.pdf>")
        return 1

    try:
        out_file = make_report(argv[1], argv[2])
    except Exception as exc:
        print(f"Error: {exc}")
        return 1

    print(f"PDF report created: {out_file}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
