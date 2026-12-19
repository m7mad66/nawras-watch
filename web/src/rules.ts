// The same plain rules as the Python server (app/scoring.py, changes.py, insights.py), for when the site runs without it.
// scripts/check_rules.py checks that both versions give the same answers.
import type { Action, Detection, Drone, LitterType, Pattern, RoutePoint, Site, State, Survey } from "./api";

type Level = "emergency" | "extra_high" | "high" | "medium" | "low";
const ORDER: LitterType[] = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"];
const TYPE_LEVEL: Record<LitterType, Level> = { oil_sheen: "emergency", metal: "extra_high", e_waste: "extra_high", plastic: "high", glass: "high", other: "medium", paper: "low", cloth: "low" };
const POINTS: Record<Level, number> = { emergency: 0, extra_high: 6, high: 3, medium: 2, low: 1 };
const ZONES: [string, number, number][] = [["West (Beach Bay - Mughira Park)", 0, 5], ["Centre (Mosque - Corniche)", 5, 10], ["East (Promenade)", 10, 15]];
const STRIP_M = 42.2;
const nice = (t: string) => t.replace("_", " ");
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const count = (s: { counts: Record<string, number> }) => Object.values(s.counts).reduce((a, b) => a + b, 0);
const total = (l: Site[]) => l.reduce((a, s) => a + count(s), 0);
// round exact halves to the even number, like Python does
const even = (x: number) => (x - Math.floor(x) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x));
const pct = (v: number) => `${even(v * 100)}%`;
const one = (v: number) => (even(v * 10) / 10).toFixed(1);
const ids = (l: string[]) => l.join(", ");

export function scoreSite(dets: Detection[]) {
  const counts = Object.fromEntries(ORDER.map((t) => [t, 0])) as Record<LitterType, number>;
  dets.forEach((d) => counts[d.type]++);
  const score = ORDER.reduce((a, t) => a + counts[t] * POINTS[TYPE_LEVEL[t]], 0);
  if (counts.oil_sheen) return { counts, score, band: "red" as const, emergency: true, reason: "EMERGENCY: oil sheen found" };
  const top = ORDER.filter((t) => counts[t]).reduce<LitterType | null>((a, t) => (a && POINTS[TYPE_LEVEL[a]] >= POINTS[TYPE_LEVEL[t]] ? a : t), null);
  return { counts, score, band: score >= 10 ? ("red" as const) : score >= 4 ? ("amber" as const) : ("green" as const), emergency: false,
    reason: top ? `highest urgency type: ${top} (${TYPE_LEVEL[top].replace("_", " ")})` : "nothing found" };
}

export function compare(s1: Site[], s2: Site[]): State["compare"] {
  const a = new Map(s1.map((s) => [s.id, count(s)])), b = new Map(s2.map((s) => [s.id, count(s)]));
  return [...new Set([...a.keys(), ...b.keys()])].sort().map((id) => {
    const before = a.get(id) ?? 0, now = b.get(id) ?? 0;
    const change = !a.has(id) ? (now ? "new" : "clean") : !b.has(id) ? "not surveyed" : before && now ? "still there" : before ? "cleared" : now ? "new" : "clean";
    return { id, before, now, change };
  });
}

export function actions(route: RoutePoint[], S1: Survey, S2: Survey): Action[] {
  const out: Action[] = [], s1 = S1.sites, s2 = S2.sites, sites = s2.length ? s2 : s1;
  const order = new Map(route.map((p, i) => [p.id, i])), seen = new Set(sites.map((s) => s.id));
  for (const s of [...sites, ...(s2.length ? s1.filter((x) => !seen.has(x.id)) : [])]) if (s.emergency && !s.review)
    out.push({ level: "emergency", title: `Oil sheen at ${s.id}: send oil containment now`, sites: [s.id],
      detail: "Deploy a boom and absorbent pads, keep people out of the water, report to the environment authority. " + (s.auto_alert?.sent ? "Team was alerted automatically." : "No automatic alert went out (Telegram not set up).") });
  const waiting = sites.filter((s) => !s.emergency && s.band !== "green" && !s.review).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  const groups: Site[][] = [];
  for (const s of waiting) { const g = groups[groups.length - 1]; if (g && order.get(s.id)! - order.get(g[g.length - 1].id)! <= 1) g.push(s); else groups.push([s]); }
  const gs = (g: Site[]) => g.reduce((a, s) => a + s.score, 0);
  for (const g of groups.sort((a, b) => gs(b) - gs(a))) {
    const s = g[0], l = g.map((x) => x.id);
    if (g.length > 1) out.push({ level: "high", title: `Hotspot ${l[0]}-${l[l.length - 1]}: one team for ${g.length} neighbouring sites`, detail: `${total(g)} items in a row along the beach; one stop saves trips.`, sites: l });
    else out.push({ level: s.band === "red" ? "high" : "medium", title: `${s.band === "red" ? "Send a team to" : "Check"} ${s.id}`,
      detail: `Found ${ORDER.filter((t) => s.counts[t]).map((t) => `${s.counts[t]} ${nice(t)}`).join(", ") || "nothing"} (score ${s.score}).`, sites: l });
  }
  const ew = sites.filter((s) => s.counts.e_waste && s.review?.status !== "false_alarm").map((s) => s.id);
  if (ew.length) out.push({ level: "high", title: `Hazardous waste at ${ids(ew)}`, detail: "E-waste (batteries, electronics): team needs gloves and a separate bag; batteries must not go to landfill.", sites: ew });
  if (s1.length && s2.length) {
    const still = compare(s1, s2).filter((r) => r.change === "still there").map((r) => r.id);
    if (still.length) out.push({ level: "high", title: `Still dirty after clean-up: ${ids(still)}`, detail: "Litter was seen in both surveys. Re-clean and check why (missed, or dumped again).", sites: still });
  }
  if (s1.length && !s2.length) out.push({ level: "info", title: "Fly Survey 2 after the clean-up", detail: "A second flight over the same points proves what was cleared.", sites: [] });
  const fa = sites.filter((s) => s.review?.status === "false_alarm").map((s) => s.id);
  if (fa.length) out.push({ level: "info", title: `Teach the AI: ${fa.length} false alarm(s) (${ids(fa)})`, detail: "Add these photos to the next training run so it stops making this mistake.", sites: fa });
  const rank = { emergency: 0, high: 1, medium: 2, info: 3 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

export function patterns(route: RoutePoint[], S1: Survey, S2: Survey): Pattern[] {
  const out: Pattern[] = [], s1 = S1.sites, s2 = S2.sites, act = s2.length ? S2 : S1, sites = act.sites;
  if (!sites.length) return [{ icon: "⏳", title: "Waiting for data", detail: "Patterns appear once the drone has sent photos." }];
  const c = new Map<string, number>();
  sites.forEach((s) => Object.entries(s.counts).forEach(([t, n]) => n && c.set(t, (c.get(t) ?? 0) + n)));
  const common = [...c].sort((a, b) => b[1] - a[1]), all = total(sites);
  if (all) out.push({ icon: "🧴", title: `${cap(nice(common[0][0]))} is ${pct(common[0][1] / all)} of everything found`, share: even((common[0][1] / all) * 1000) / 1000,
    detail: `${common[0][1]} of ${all} items in ${act.survey.replace("survey", "Survey ")}. ` + common.slice(1, 4).map(([t, n]) => `${nice(t)} ${n}`).join("; ") });
  const order = new Map(route.map((p, i) => [p.id, i]));
  const z = ZONES.map(([name, a, b]) => { const l = sites.filter((s) => order.get(s.id)! >= a && order.get(s.id)! < b); return { name, items: total(l), n: l.length }; });
  const hot = z.reduce((a, b) => (b.items > a.items ? b : a));
  if (hot.items) out.push({ icon: "📍", title: `Hotspot zone: ${hot.name}`, zones: z.map(({ name, items }) => ({ name, items })),
    detail: `${hot.items} items from ${hot.n} site(s): ` + z.map((q) => `${q.name.split(" (")[0]} ${q.items}`).join(", ") + "." });
  const oil = [...s1, ...s2].filter((s) => s.counts.oil_sheen).map((s) => s.id);
  if (oil.length) {
    const rep = [...new Set(oil.filter((o, i) => oil.indexOf(o) !== i))];
    out.push({ icon: "🛢️", title: oil.length === 1 ? "Oil seen once" : `Oil seen ${oil.length} times`, detail: `At ${ids([...new Set(oil)].sort())}. ` +
      (rep.length ? `Oil came back at ${ids(rep)}: that points to a leak or a boat dumping fuel, not a one-off.` : "One sighting per site so far; if oil returns at the same spot it points to a leak or dumping.") });
  }
  if (s1.length && s2.length) {
    const rows = compare(s1, s2), by = (k: string) => rows.filter((r) => r.change === k).map((r) => r.id);
    const both = new Set(s1.filter((a) => s2.some((b) => b.id === a.id)).map((s) => s.id)), i1 = total(s1.filter((s) => both.has(s.id))), i2 = total(s2.filter((s) => both.has(s.id)));
    out.push({ icon: "📉", title: i1 ? `${pct(Math.abs(i1 - i2) / i1)} ${i2 <= i1 ? "fewer" : "more"} items in Survey 2` : "Survey comparison", detail: `At the ${both.size} sites flown twice: ${i1} items before, ${i2} after. Cleared: ${ids(by("cleared")) || "none"}.` });
    if (by("still there").length) out.push({ icon: "🔁", title: `Litter keeps returning at ${ids(by("still there"))}`, detail: "Dirty in both surveys. If this repeats, add a bin or a sign there." });
    if (by("new").length) out.push({ icon: "🆕", title: `New litter appeared at ${ids(by("new"))}`, detail: "Clean in Survey 1, dirty in Survey 2: likely fresh dumping or washed in by the tide." });
  }
  const rev = sites.filter((s) => s.review), fa = rev.filter((s) => s.review!.status === "false_alarm");
  if (rev.length) out.push({ icon: "🧑‍⚖️", title: `Humans agreed with the AI on ${pct(1 - fa.length / rev.length)} of reviewed sites`, detail: `${rev.length} reviewed, ${fa.length} false alarm(s).` });
  const mins = rev.filter((s) => s.photo_time).map((s) => (Date.parse(s.review!.at) - Date.parse(s.photo_time!)) / 60000);
  if (mins.length) out.push({ icon: "⏱️", title: `Photo to decision: ${one(mins.reduce((a, b) => a + b, 0) / mins.length)} min on average`, detail: `Fastest ${one(Math.min(...mins))} min. Oil emergencies skip the queue and alert at once.` });
  return out;
}

const km = (a: RoutePoint, b: RoutePoint) => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
/** Progress of the phone-as-drone, from the photos of the active survey. */
export function liveDrone(d: Drone, route: RoutePoint[], S1: Survey, S2: Survey): Drone {
  const act = S2.sites.length ? S2 : S1, n = act.sites.length, far = Math.max(0, ...act.sites.map((s) => route.findIndex((p) => p.id === s.id)));
  const seg = route.slice(1).map((p, i) => km(route[i], p)), sum = (l: number[]) => l.reduce((a, b) => a + b, 0), covered = n ? sum(seg.slice(0, far)) : 0;
  const last = act.sites.map((s) => s.photo_time ?? "").sort().pop() || null;
  return { ...d, survey: act.survey, sites_done: n, photos: n, last_seen: last, covered_km: Math.round(covered * 100) / 100, area_m2: Math.round(covered * 1000 * STRIP_M),
    status: last && Date.now() - Date.parse(last) < 180000 ? "in flight" : last ? "landed" : "ready" };
}
