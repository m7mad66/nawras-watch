"""Urgency score for one survey site.

How it works, in plain words:
1. Every litter type has an urgency level (Mohammad's rules, 14 Dec 2026):
     oil sheen          -> EMERGENCY (skips the score: the site is red and alerted at once)
     metal, e-waste     -> extra high
     plastic, glass     -> high
     other              -> medium
     paper, cloth       -> low
2. Each level has points. A site's score = for each type, (how many found) x (points).
3. The score decides the colour: red (send alert), amber (check soon), green (low priority).

Change the numbers in LEVEL_POINTS or BANDS to tune it; nothing else needs to change.

Usage (try it):  python app/scoring.py
"""
from __future__ import annotations

TYPE_LEVEL = {
    "oil_sheen": "emergency",
    "metal": "extra_high",
    "e_waste": "extra_high",
    "plastic": "high",
    "glass": "high",
    "other": "medium",
    "paper": "low",
    "cloth": "low",
}

LEVEL_POINTS = {"extra_high": 6, "high": 3, "medium": 2, "low": 1}

# score at or above this -> colour (checked from the top)
BANDS = [(10, "red"), (4, "amber"), (0, "green")]


def score_site(counts: dict[str, int]) -> dict:
    """counts: how many of each type were found at the site, e.g. {"plastic": 2, "metal": 1}.

    Returns {"score", "band", "emergency", "reason"}.
    """
    counts = {k: int(v) for k, v in counts.items() if int(v) > 0}
    unknown = [k for k in counts if k not in TYPE_LEVEL]
    if unknown:
        raise ValueError(f"Unknown litter type(s): {unknown}. Known: {sorted(TYPE_LEVEL)}")

    score = sum(n * LEVEL_POINTS[TYPE_LEVEL[t]] for t, n in counts.items() if TYPE_LEVEL[t] != "emergency")
    emergency = counts.get("oil_sheen", 0) > 0
    if emergency:
        band = "red"
        reason = "EMERGENCY: oil sheen found"
    else:
        band = next(name for limit, name in BANDS if score >= limit)
        top = max(counts, key=lambda t: LEVEL_POINTS[TYPE_LEVEL[t]], default=None)
        reason = f"highest urgency type: {top} ({TYPE_LEVEL[top].replace('_', ' ')})" if top else "nothing found"
    return {"score": score, "band": band, "emergency": emergency, "reason": reason}


if __name__ == "__main__":
    examples = {
        "two plastic bottles": {"plastic": 2},
        "a can and a bottle": {"metal": 1, "plastic": 1},
        "a battery and two cans": {"e_waste": 1, "metal": 2},
        "a rag and some paper": {"cloth": 1, "paper": 2},
        "oil sheen and one bottle": {"oil_sheen": 1, "plastic": 1},
        "nothing": {},
    }
    for name, c in examples.items():
        r = score_site(c)
        flag = "  <-- EMERGENCY" if r["emergency"] else ""
        print(f"{name:26s} score {r['score']:3d}  {r['band']:6s} {r['reason']}{flag}")
