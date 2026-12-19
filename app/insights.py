"""Drone fleet status, recommended actions and patterns, from the REAL survey data.

Everything here is plain rules (no AI guessing), so each line can be explained to a judge.
Things that are not real (planned drones) are marked "simulated": True.
"""
from __future__ import annotations

import math
from collections import Counter
from datetime import datetime

from changes import compare

STRIP_M = 42.2          # photo strip width at 30 m altitude (Neon job 3, checked)
ZONES = [("West (Beach Bay - Mughira Park)", 0, 5), ("Centre (Mosque - Corniche)", 5, 10), ("East (Promenade)", 10, 15)]
HAZARD = {"e_waste": "e-waste (batteries, electronics)", "metal": "metal (sharp edges)", "glass": "glass (sharp)"}


def _km(a, b):
    r = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def _t(ts):
    try:
        return datetime.fromisoformat(ts)
    except (TypeError, ValueError):
        return None


def nice(t: str) -> str:
    return t.replace("_", " ")


def found(s) -> str:
    return ", ".join(f"{n} {nice(t)}" for t, n in s["counts"].items() if n) or "nothing"


def drones(route, s1, s2):
    active = s2 if s2["sites"] else s1
    sites = active["sites"]
    idx = {p["id"]: i for i, p in enumerate(route)}
    seg = [_km(route[i], route[i + 1]) for i in range(len(route) - 1)]
    total_km = sum(seg)
    done = sorted(idx[s["id"]] for s in sites)
    covered_km = sum(seg[:max(done)]) if done else 0.0
    times = sorted(t for t in (_t(s.get("photo_time")) for s in sites) if t)
    last = times[-1] if times else None
    now = datetime.now()
    status = "in flight" if last and (now - last).total_seconds() < 180 else ("landed" if last else "ready")
    per_site = ((times[-1] - times[0]).total_seconds() / (len(times) - 1)) if len(times) > 1 else None
    pos = next((p for p in route if p["id"] == max(sites, key=lambda s: s.get("photo_time", ""))["id"]), route[0]) if sites else route[0]
    real = {"id": "CW-1", "name": "Falcon 1", "kind": "Phone acting as drone (prototype)", "simulated": False,
            "status": status, "survey": active["survey"], "sites_done": len(sites), "sites_total": len(route),
            "photos": len(sites), "last_seen": last.isoformat(timespec="seconds") if last else None,
            "seconds_per_site": round(per_site) if per_site else None, "lat": pos["lat"], "lon": pos["lon"],
            "covered_km": round(covered_km, 2), "route_km": round(total_km, 2),
            "area_m2": round(covered_km * 1000 * STRIP_M)}
    planned = [
        {"id": "CW-2", "name": "Falcon 2", "kind": "DJI Mavic 3 Enterprise class (planned)", "simulated": True,
         "status": "planned", "zone": "Al Mirfa - Ruwais coast", "note": "45 min flight, 42 m photo strip at 30 m"},
        {"id": "CW-3", "name": "Falcon 3", "kind": "DJI Mavic 3 Enterprise class (planned)", "simulated": True,
         "status": "planned", "zone": "Marawah Biosphere Reserve shoreline", "note": "for protected-area patrols"},
    ]
    return [real] + planned


def actions(route, s1, s2):
    out = []
    active = s2 if s2["sites"] else s1
    sites = active["sites"]
    order = {p["id"]: i for i, p in enumerate(route)}
    # oil stays on the list until a human reviews it, even if Survey 2 has started and hasn't reached that site yet
    seen = {s["id"] for s in sites}
    open_oil = sites + ([s for s in s1["sites"] if s["id"] not in seen] if active is s2 else [])
    for s in open_oil:
        if s.get("emergency") and "review" not in s:
            alert = s.get("auto_alert", {})
            out.append({"level": "emergency", "title": f"Oil sheen at {s['id']}: send oil containment now",
                        "detail": "Deploy a boom and absorbent pads, keep people out of the water, report to the environment authority. "
                                  + ("Team was alerted automatically." if alert.get("sent") else "No automatic alert went out (Telegram not set up)."),
                        "sites": [s["id"]]})
    waiting = [s for s in sites if not s.get("emergency") and s["band"] in ("red", "amber") and "review" not in s]
    waiting.sort(key=lambda s: order[s["id"]])
    groups, cur = [], []
    for s in waiting:
        if cur and order[s["id"]] - order[cur[-1]["id"]] <= 1:
            cur.append(s)
        else:
            if cur:
                groups.append(cur)
            cur = [s]
    if cur:
        groups.append(cur)
    for g in sorted(groups, key=lambda g: -sum(x["score"] for x in g)):
        ids = [x["id"] for x in g]
        if len(g) > 1:
            out.append({"level": "high", "title": f"Hotspot {ids[0]}-{ids[-1]}: one team for {len(g)} neighbouring sites",
                        "detail": f"{sum(sum(x['counts'].values()) for x in g)} items in a row along the beach; one stop saves trips.",
                        "sites": ids})
        else:
            s = g[0]
            out.append({"level": "high" if s["band"] == "red" else "medium",
                        "title": f"{'Send a team to' if s['band'] == 'red' else 'Check'} {s['id']}",
                        "detail": f"Found {found(s)} (score {s['score']}).", "sites": ids})
    for t, why in HAZARD.items():
        ids = [s["id"] for s in sites if s["counts"].get(t) and s.get("review", {}).get("status") != "false_alarm"]
        if ids and t == "e_waste":
            out.append({"level": "high", "title": f"Hazardous waste at {', '.join(ids)}",
                        "detail": f"{why.capitalize()}: team needs gloves and a separate bag; batteries must not go to landfill.",
                        "sites": ids})
    if s1["sites"] and s2["sites"]:
        still = [r["id"] for r in compare(s1["sites"], s2["sites"]) if r["change"] == "still there"]
        if still:
            out.append({"level": "high", "title": f"Still dirty after clean-up: {', '.join(still)}",
                        "detail": "Litter was seen in both surveys. Re-clean and check why (missed, or dumped again).",
                        "sites": still})
    if s1["sites"] and not s2["sites"]:
        out.append({"level": "info", "title": "Fly Survey 2 after the clean-up",
                    "detail": "A second flight over the same points proves what was cleared.", "sites": []})
    fa = [s["id"] for s in sites if s.get("review", {}).get("status") == "false_alarm"]
    if fa:
        out.append({"level": "info", "title": f"Teach the AI: {len(fa)} false alarm(s) ({', '.join(fa)})",
                    "detail": "Add these photos to the next training run so it stops making this mistake.", "sites": fa})
    rank = {"emergency": 0, "high": 1, "medium": 2, "info": 3}
    return sorted(out, key=lambda a: rank[a["level"]])


def patterns(route, s1, s2):
    out = []
    every = s1["sites"] + s2["sites"]
    active = s2 if s2["sites"] else s1
    sites = active["sites"]
    if not sites:
        return [{"icon": "⏳", "title": "Waiting for data", "detail": "Patterns appear once the drone has sent photos."}]
    c = Counter()
    for s in sites:
        c.update({k: v for k, v in s["counts"].items() if v})
    total = sum(c.values())
    if total:
        t, n = c.most_common(1)[0]
        out.append({"icon": "🧴", "title": f"{nice(t).capitalize()} is {n / total:.0%} of everything found",
                    "detail": f"{n} of {total} items in {active['survey'].replace('survey', 'Survey ')}. "
                              + "; ".join(f"{nice(k)} {v}" for k, v in c.most_common()[1:4]), "share": round(n / total, 3)})
    order = {p["id"]: i for i, p in enumerate(route)}
    zone_items = []
    for name, a, b in ZONES:
        zs = [s for s in sites if a <= order[s["id"]] < b]
        zone_items.append((name, sum(sum(s["counts"].values()) for s in zs), len(zs)))
    zname, zn, zc = max(zone_items, key=lambda z: z[1])
    if zn:
        out.append({"icon": "📍", "title": f"Hotspot zone: {zname}",
                    "detail": f"{zn} items from {zc} site(s): " + ", ".join(f"{n.split(' (')[0]} {i}" for n, i, _ in zone_items) + ".",
                    "zones": [{"name": n, "items": i} for n, i, _ in zone_items]})
    oil = [s["id"] for s in every if s["counts"].get("oil_sheen")]
    if oil:
        rep = [k for k, v in Counter(oil).items() if v > 1]
        out.append({"icon": "🛢️", "title": "Oil seen once" if len(oil) == 1 else f"Oil seen {len(oil)} times",
                    "detail": "At " + ", ".join(sorted(set(oil))) + ". "
                    + (f"Oil came back at {', '.join(rep)}: that points to a leak or a boat dumping fuel, not a one-off."
                       if rep else "One sighting per site so far; if oil returns at the same spot it points to a leak or dumping.")})
    if s1["sites"] and s2["sites"]:
        rows = compare(s1["sites"], s2["sites"])
        both = {s["id"] for s in s1["sites"]} & {s["id"] for s in s2["sites"]}   # only compare sites flown twice
        cleared = [r["id"] for r in rows if r["change"] == "cleared"]
        back = [r["id"] for r in rows if r["change"] == "still there"]
        new = [r["id"] for r in rows if r["change"] == "new"]
        i1 = sum(sum(s["counts"].values()) for s in s1["sites"] if s["id"] in both)
        i2 = sum(sum(s["counts"].values()) for s in s2["sites"] if s["id"] in both)
        out.append({"icon": "📉", "title": (f"{abs(i1 - i2) / i1:.0%} {'fewer' if i2 <= i1 else 'more'} items in Survey 2" if i1 else "Survey comparison"),
                    "detail": f"At the {len(both)} sites flown twice: {i1} items before, {i2} after. Cleared: {', '.join(cleared) or 'none'}."})
        if back:
            out.append({"icon": "🔁", "title": f"Litter keeps returning at {', '.join(back)}",
                        "detail": "Dirty in both surveys. If this repeats, add a bin or a sign there."})
        if new:
            out.append({"icon": "🆕", "title": f"New litter appeared at {', '.join(new)}",
                        "detail": "Clean in Survey 1, dirty in Survey 2: likely fresh dumping or washed in by the tide."})
    fa = [s for s in sites if s.get("review", {}).get("status") == "false_alarm"]
    reviewed = [s for s in sites if "review" in s]
    if reviewed:
        out.append({"icon": "🧑‍⚖️", "title": f"Humans agreed with the AI on {1 - len(fa) / len(reviewed):.0%} of reviewed sites",
                    "detail": f"{len(reviewed)} reviewed, {len(fa)} false alarm(s)."})
    times = [(_t(s["review"]["at"]) - _t(s.get("photo_time"))).total_seconds() for s in reviewed
             if _t(s.get("review", {}).get("at")) and _t(s.get("photo_time"))]
    if times:
        out.append({"icon": "⏱️", "title": f"Photo to decision: {sum(times) / len(times) / 60:.1f} min on average",
                    "detail": f"Fastest {min(times) / 60:.1f} min. Oil emergencies skip the queue and alert at once."})
    return out
