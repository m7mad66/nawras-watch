"""Compare this survey with the last one, site by site.

In plain words: a site is the same GPS point in both surveys.
  litter now, none before  -> "new"
  litter before and now    -> "still there"
  litter before, none now  -> "cleared"
  nothing either time      -> "clean"
"""
from __future__ import annotations


def total(counts: dict | None) -> int:
    return sum(int(v) for v in (counts or {}).values())


def compare(previous_sites: list[dict], current_sites: list[dict]) -> list[dict]:
    """Returns one row per site id found in either survey: {id, before, now, change}."""
    prev = {s["id"]: s for s in previous_sites}
    cur = {s["id"]: s for s in current_sites}
    rows = []
    for sid in sorted(set(prev) | set(cur)):
        b = total(prev.get(sid, {}).get("counts"))
        n = total(cur.get(sid, {}).get("counts"))
        if sid not in prev:
            change = "new" if n else "clean"
        elif sid not in cur:
            change = "not surveyed"
        elif b and n:
            change = "still there"
        elif b and not n:
            change = "cleared"
        elif n:
            change = "new"
        else:
            change = "clean"
        rows.append({"id": sid, "before": b, "now": n, "change": change})
    return rows
