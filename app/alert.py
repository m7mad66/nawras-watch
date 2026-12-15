"""Send Telegram alerts for high-priority ("red") coastal survey sites.

Usage:
    python app/alert.py data/sample/sample_sites.json
"""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

import requests
try:
    from dotenv import load_dotenv
except ImportError as exc:
    raise ImportError(
        "The 'python-dotenv' package is not installed yet. "
        "Install it in your coastal-watch virtual environment with: pip install python-dotenv"
    ) from exc

TELEGRAM_TIMEOUT_SECONDS = 10
PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _format_findings(counts: dict[str, Any] | None) -> str:
    """Turn a site's counts dictionary into a short readable phrase."""
    if not counts:
        return "coastal debris"
    parts: list[str] = []
    for key, value in counts.items():
        try:
            num = int(value)
        except (TypeError, ValueError):
            continue
        if num > 0:
            label = str(key).replace("_", " ")
            parts.append(f"{num} {label}")
    return ", ".join(parts) if parts else "coastal debris"


def _resolve_image_path(site: dict[str, Any]) -> Path | None:
    """Return an existing image Path for the site, or None if missing."""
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


def _parse_timestamp(value: str | None) -> datetime | None:
    """Parse an ISO timestamp string safely."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def _seconds_between(finished_dt: datetime | None, sent_dt: datetime) -> float | None:
    """Calculate seconds between survey finished_at and alert send time."""
    if finished_dt is None:
        return None
    if finished_dt.tzinfo is not None:
        now_same_tz = datetime.now(finished_dt.tzinfo)
        return round((now_same_tz - finished_dt).total_seconds(), 2)
    return round((sent_dt - finished_dt).total_seconds(), 2)


def _build_message(site: dict[str, Any]) -> str:
    """Build the alert text for a single red site."""
    site_id = site.get("id", "unknown")
    findings = _format_findings(site.get("counts"))
    lines = [f"High priority: {findings} at site {site_id}"]

    lat = site.get("lat")
    lon = site.get("lon")
    if lat is not None and lon is not None:
        maps_url = f"https://www.google.com/maps?q={lat},{lon}"
        sim_note = " (simulated location)" if site.get("location_simulated") else ""
        lines.append(f"Location: {maps_url}{sim_note}")
    elif site.get("location_simulated"):
        lines.append("(simulated location)")

    return "\n".join(lines)


def _send_telegram_alert(
    token: str,
    chat_id: str,
    message: str,
    image_path: Path | None,
    site_id: str,
) -> str:
    """Send a photo or text alert via Telegram Bot API without exposing secrets."""
    base_url = f"https://api.telegram.org/bot{token}"

    try:
        if image_path is not None:
            method = "sendPhoto"
            with image_path.open("rb") as photo_file:
                response = requests.post(
                    f"{base_url}/{method}",
                    data={"chat_id": chat_id, "caption": message},
                    files={"photo": photo_file},
                    timeout=TELEGRAM_TIMEOUT_SECONDS,
                )
        else:
            method = "sendMessage"
            response = requests.post(
                f"{base_url}/{method}",
                data={"chat_id": chat_id, "text": message},
                timeout=TELEGRAM_TIMEOUT_SECONDS,
            )
    except requests.Timeout as exc:
        raise RuntimeError(
            f"Telegram alert for site {site_id} timed out after {TELEGRAM_TIMEOUT_SECONDS}s."
        ) from exc
    except requests.RequestException as exc:
        # Avoid printing exc directly because request URLs can contain the bot token.
        raise RuntimeError(
            f"Failed to send Telegram alert for site {site_id}: network error ({type(exc).__name__})."
        ) from exc

    if not response.ok:
        detail = ""
        try:
            payload = response.json()
            detail = payload.get("description", "")
        except ValueError:
            detail = ""
        extra = f" - {detail}" if detail else ""
        raise RuntimeError(
            f"Telegram API error for site {site_id} (HTTP {response.status_code}){extra}"
        )

    try:
        payload = response.json()
    except ValueError as exc:
        raise RuntimeError(
            f"Telegram API returned an unreadable response for site {site_id}."
        ) from exc

    if not payload.get("ok"):
        detail = payload.get("description", "unknown error")
        raise RuntimeError(f"Telegram rejected alert for site {site_id}: {detail}")

    return method


def send_alerts(sites_json_path: str | Path) -> dict[str, Any]:
    """Send Telegram alerts for every site with band == 'red' in sites.json.

    Returns a dict with:
        - sent_count: number of alerts sent
        - seconds_since_finished: list of seconds from finished_at to each send time
        - alerts: per-site metadata list
    """
    load_dotenv(PROJECT_ROOT / ".env")
    load_dotenv()

    json_path = Path(sites_json_path)
    if not json_path.is_file():
        raise FileNotFoundError(f"Survey file not found: {json_path}")

    with json_path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)

    sites = data.get("sites", [])
    red_sites = [
        site for site in sites if str(site.get("band", "")).strip().lower() == "red"
    ]

    if not red_sites:
        return {
            "sent_count": 0,
            "seconds_since_finished": [],
            "alerts": [],
        }

    token = os.getenv("TELEGRAM_BOT_TOKEN")
    chat_id = os.getenv("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        raise RuntimeError(
            "Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID. "
            "Please add both to your .env file before running alerts."
        )

    finished_dt = _parse_timestamp(data.get("finished_at"))
    sent_alerts: list[dict[str, Any]] = []
    elapsed_list: list[float | None] = []

    for site in red_sites:
        site_id = str(site.get("id", "unknown"))
        message = _build_message(site)
        image_path = _resolve_image_path(site)
        method = _send_telegram_alert(token, chat_id, message, image_path, site_id)

        sent_dt = datetime.now()
        elapsed = _seconds_between(finished_dt, sent_dt)
        elapsed_list.append(elapsed)
        sent_alerts.append(
            {
                "site_id": site_id,
                "method": method,
                "sent_at": sent_dt.isoformat(timespec="seconds"),
                "seconds_since_finished": elapsed,
            }
        )

    return {
        "sent_count": len(sent_alerts),
        "seconds_since_finished": elapsed_list,
        "alerts": sent_alerts,
    }


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print("Usage: python app/alert.py <path/to/sites.json>")
        return 1

    try:
        result = send_alerts(argv[1])
    except Exception as exc:
        print(f"Error: {exc}")
        return 1

    print(f"Sent {result['sent_count']} alert(s).")
    for item in result["alerts"]:
        secs = item["seconds_since_finished"]
        secs_text = f"{secs}s after survey finished" if secs is not None else "time N/A"
        print(f"  - Site {item['site_id']} via {item['method']} ({secs_text})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
