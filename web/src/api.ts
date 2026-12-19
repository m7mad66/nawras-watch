// Types and calls for the Nawras Watch Python server.
import { useEffect, useRef, useState } from "react";
import { actions, compare, liveDrone, patterns, scoreSite } from "./rules";

export type Band = "red" | "amber" | "green";
export type LitterType = "plastic" | "metal" | "glass" | "paper" | "cloth" | "e_waste" | "other" | "oil_sheen";
export const TYPES: LitterType[] = ["oil_sheen", "e_waste", "metal", "plastic", "glass", "other", "paper", "cloth"];

export interface Detection { type: LitterType; conf: number; box: [number, number, number, number]; }
export interface Review { status: "team_sent" | "false_alarm"; at: string; message?: string; }
export interface Site {
  id: string; lat: number; lon: number; location_simulated: boolean;
  image: string; annotated_image: string; counts: Record<LitterType, number>; detections: Detection[];
  score: number; band: Band; emergency: boolean; reason: string; change?: string; photo_time?: string;
  review?: Review; auto_alert?: { sent: boolean; message: string; at: string };
}
export interface Survey { survey: string; previous_survey: string | null; started_at: string | null; finished_at: string | null; model: string | null; sites: Site[]; }
export interface RoutePoint { id: string; lat: number; lon: number; spot: string; }
export interface Drone {
  id: string; name: string; kind: string; simulated: boolean; status: string; survey?: string; zone?: string; note?: string;
  sites_done?: number; sites_total?: number; photos?: number; last_seen?: string | null; seconds_per_site?: number | null;
  lat?: number; lon?: number; covered_km?: number; route_km?: number; area_m2?: number;
}
export interface Action { level: "emergency" | "high" | "medium" | "info"; title: string; detail: string; sites: string[]; }
export interface Pattern { icon: string; title: string; detail: string; share?: number; zones?: { name: string; items: number }[]; }
export interface State {
  now: string; model: string; telegram: boolean; route: RoutePoint[];
  surveys: { survey1: Survey; survey2: Survey };
  compare: { id: string; before: number; now: number; change: string }[];
  drones: Drone[]; actions: Action[]; patterns: Pattern[];
  rules: { type_level: Record<LitterType, string>; level_points: Record<string, number> };
  exams: { name: string; map50: number }[];
}

export const LEVEL: Record<LitterType, "emergency" | "extra_high" | "high" | "medium" | "low"> = {
  oil_sheen: "emergency", metal: "extra_high", e_waste: "extra_high", plastic: "high", glass: "high", other: "medium", paper: "low", cloth: "low",
};
export const TYPE_COLOR: Record<LitterType, string> = {
  oil_sheen: "#ef4444", e_waste: "#f472b6", metal: "#fbbf24", plastic: "#38bdf8", glass: "#2dd4bf", other: "#fb923c", paper: "#e2e8f0", cloth: "#a78bfa",
};
export const nice = (t: string) => t.replace("_", " ");
export const bandText: Record<Band, string> = { red: "Clean up now", amber: "Check soon", green: "Low priority" };

// ---- Browser mode: with no AI server (the public website) the site starts from saved sample results
// (web/public/demo/state.json, made by scripts/export_demo.py). New photos are analysed by the same model inside the
// browser (browserAi.ts) and, like the reviews, are kept in this browser only.
let demo = false;
export const isDemo = () => demo;
const REVIEWS = "nw-demo-reviews";
const PHOTOS = "nw-demo-photos";
export const DEMO_KEY = "demo-drone";
type DemoReviews = Record<string, Record<string, Review>>;
type DemoPhotos = Record<string, Record<string, Site>>;
const loadPhotos = (): DemoPhotos => { try { return JSON.parse(localStorage.getItem(PHOTOS) || "{}"); } catch { return {}; } };
/** Photos made in the browser are data: URLs; the others are files on the server. */
export const imgSrc = (p: string) => (p.startsWith("data:") ? p : "/" + p);
const localIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };
const loadReviews = (): DemoReviews => { try { return JSON.parse(localStorage.getItem(REVIEWS) || "{}"); } catch { return {}; } };

async function liveState(): Promise<State | null> {
  try {
    const r = await fetch("/api/state", { cache: "no-store" });
    if (r.ok && (r.headers.get("content-type") || "").includes("json")) return r.json();
  } catch { /* no server */ }
  return null;
}

export async function getState(): Promise<State> {
  if (!demo) { const s = await liveState(); if (s) return s; }
  const r = await fetch("/demo/state.json", { cache: "no-store" });
  if (!r.ok) throw new Error("server");
  demo = true;
  const s: State = await r.json();
  const rev = loadReviews(), added = loadPhotos();
  (["survey1", "survey2"] as const).forEach((k) => {
    const mine = added[k] || {};
    s.surveys[k].sites = [...s.surveys[k].sites.filter((x) => !mine[x.id]), ...Object.values(mine)].sort((a, b) => a.id.localeCompare(b.id));
    s.surveys[k].sites.forEach((site) => {
      if (site.id in (rev[k] || {})) { const v = rev[k][site.id]; if (v) site.review = v; else delete site.review; }
    });
  });
  const { survey1: a, survey2: b } = s.surveys;
  s.compare = a.sites.length && b.sites.length ? compare(a.sites, b.sites) : [];
  b.sites.forEach((x) => { x.change = s.compare.find((r) => r.id === x.id)?.change ?? x.change; });
  s.actions = actions(s.route, a, b); s.patterns = patterns(s.route, a, b);
  s.drones = s.drones.map((d) => (d.simulated ? d : liveDrone(d, s.route, a, b)));
  return s;
}

export async function postReview(survey: string, site: string, status: Review["status"] | null) {
  if (demo) {
    const rev = loadReviews(); rev[survey] = rev[survey] || {};
    (rev[survey] as Record<string, Review | null>)[site] = status ? { status, at: localIso() } : null;
    localStorage.setItem(REVIEWS, JSON.stringify(rev));
    return { ok: true };
  }
  const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ survey, site, status }) });
  if (!r.ok) throw new Error("review failed");
  return r.json();
}

export const reportUrl = (survey: string, kind: "detailed" | "short") =>
  demo ? `/demo/${kind}_report_${survey}.pdf` : `/api/report/${survey}?kind=${kind}`;

/** true if the AI server is reachable; otherwise the drone page uses the AI in the browser. */
export async function serverOnline() { const on = (await liveState()) !== null; demo = !on; return on; }

export async function droneCheck(key: string) {
  if (!(await serverOnline())) return key === DEMO_KEY;
  const f = new FormData(); f.append("key", key);
  try { return (await fetch("/api/drone/check", { method: "POST", body: f })).ok; } catch { return false; }
}

export async function droneUpload(key: string, survey: string, site: string, photo: Blob): Promise<Site> {
  if (demo) return addInBrowser(survey, site, photo);
  const f = new FormData();
  f.append("key", key); f.append("survey", survey); f.append("site", site); f.append("photo", photo, "photo.jpg");
  const r = await fetch("/api/drone/upload", { method: "POST", body: f });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || "upload failed");
  return r.json();
}

async function addInBrowser(survey: string, id: string, photo: Blob): Promise<Site> {
  const { detectInBrowser } = await import("./browserAi");
  const p = (await getState()).route.find((r) => r.id === id)!;
  const { detections, annotated } = await detectInBrowser(photo);
  const sc = scoreSite(detections), now = localIso();
  const site: Site = { id, lat: p.lat, lon: p.lon, location_simulated: true, image: annotated, annotated_image: annotated, detections, ...sc,
    change: detections.length ? "new" : "clean", photo_time: now };
  if (sc.emergency) site.auto_alert = { sent: false, message: "Telegram not set up, so no message was sent.", at: now };
  const all = loadPhotos(), rev = loadReviews();
  (all[survey] ??= {})[id] = site;
  if (rev[survey]) { delete rev[survey][id]; localStorage.setItem(REVIEWS, JSON.stringify(rev)); }   // a new photo needs a new review
  try { localStorage.setItem(PHOTOS, JSON.stringify(all)); } catch { throw new Error("This browser's storage is full. Open Mission settings and restart the survey."); }
  return site;
}

export async function droneReset(key: string, survey: string) {
  if (demo) {                                                    // back to the sample data
    const all = loadPhotos(), rev = loadReviews(); delete all[survey]; delete rev[survey];
    localStorage.setItem(PHOTOS, JSON.stringify(all)); localStorage.setItem(REVIEWS, JSON.stringify(rev));
    return true;
  }
  const f = new FormData(); f.append("key", key); f.append("survey", survey);
  return (await fetch("/api/drone/reset", { method: "POST", body: f })).ok;
}

/** Polls the server every few seconds so the website updates by itself when the drone sends a photo. */
export function useLiveState(ms = 3000) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const load = async () => {
    try { setState(await getState()); setError(false); } catch { setError(true); }
  };
  useEffect(() => {
    load();
    timer.current = window.setInterval(load, ms);
    return () => window.clearInterval(timer.current);
  }, [ms]);
  return { state, error, reload: load };
}

export function totals(sites: Site[]) {
  const t = Object.fromEntries(TYPES.map((k) => [k, 0])) as Record<LitterType, number>;
  sites.forEach((s) => TYPES.forEach((k) => (t[k] += s.counts[k] || 0)));
  return t;
}
export const items = (s: Site) => Object.values(s.counts).reduce((a, b) => a + b, 0);
export const hhmm = (ts?: string | null) => (ts ? ts.slice(11, 16) : "–");
