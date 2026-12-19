// Types and calls for the Nawras Watch Python server.
import { useEffect, useRef, useState } from "react";
import type { Gps } from "./gps";
import { actions, compare, liveDrone, patterns, scoreSite } from "./rules";

export type Band = "red" | "amber" | "green";
export type LitterType = "plastic" | "metal" | "glass" | "paper" | "cloth" | "e_waste" | "other" | "oil_sheen";
export const TYPES: LitterType[] = ["oil_sheen", "e_waste", "metal", "plastic", "glass", "other", "paper", "cloth"];

export interface Detection { type: LitterType; conf: number; box: [number, number, number, number]; }
export interface Review { status: "team_sent" | "false_alarm"; at: string; message?: string; }
export interface Site {
  id: string; lat: number; lon: number; location_simulated: boolean; gps?: "photo" | "phone";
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

export async function droneUpload(key: string, survey: string, site: string, photo: Blob, gps: Gps | null = null): Promise<Site> {
  if (demo) return addInBrowser(survey, site, photo, gps);
  const f = new FormData();
  f.append("key", key); f.append("survey", survey); f.append("site", site); f.append("photo", photo, "photo.jpg");
  if (gps) { f.append("lat", String(gps.lat)); f.append("lon", String(gps.lon)); f.append("gps", gps.source); }
  const r = await fetch("/api/drone/upload", { method: "POST", body: f });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || "upload failed");
  return r.json();
}

async function addInBrowser(survey: string, id: string, photo: Blob, gps: Gps | null): Promise<Site> {
  const { detectInBrowser } = await import("./browserAi");
  const p = (await getState()).route.find((r) => r.id === id)!;
  const { detections, annotated } = await detectInBrowser(photo);
  const sc = scoreSite(detections), now = localIso();
  const site: Site = { id, lat: gps?.lat ?? p.lat, lon: gps?.lon ?? p.lon, location_simulated: !gps, ...(gps && { gps: gps.source }), image: annotated, annotated_image: annotated, detections, ...sc,
    change: detections.length ? "new" : "clean", photo_time: now };
  if (sc.emergency) site.auto_alert = { sent: false, message: "Telegram not set up, so no message was sent.", at: now };
  store(survey, site);
  return site;
}

function store(survey: string, site: Site) {
  const all = loadPhotos(), rev = loadReviews();
  (all[survey] ??= {})[site.id] = site;
  try { localStorage.setItem(PHOTOS, JSON.stringify(all)); } catch { throw new Error("This browser's storage is full. Open Mission settings and restart the survey."); }
  if (rev[survey]) { delete rev[survey][site.id]; localStorage.setItem(REVIEWS, JSON.stringify(rev)); }   // a new photo needs a new review
  window.dispatchEvent(new Event("nw-data"));
}

/** The results made in (or sent to) this browser, by site. */
export const sitesInBrowser = (survey: string): Record<string, Site> => loadPhotos()[survey] || {};

/** A result sent by a linked phone. Nothing is trusted: every field is checked and the score is worked out again here. */
export async function addLinkedSite(survey?: string, s?: Site): Promise<boolean> {
  const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && v >= lo && v <= hi;
  if ((survey !== "survey1" && survey !== "survey2") || !s || !(await getState()).route.some((p) => p.id === s.id)) return false;
  if (typeof s.annotated_image !== "string" || s.annotated_image.length > 900_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s.annotated_image)) return false;
  if (!Array.isArray(s.detections) || s.detections.length > 300 || !s.detections.every((d) => TYPES.includes(d?.type) && num(d.conf, 0, 1) && Array.isArray(d.box) && d.box.length === 4 && d.box.every((v) => num(v, 0, 100_000)))) return false;
  if (!num(s.lat, -90, 90) || !num(s.lon, -180, 180) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(s.photo_time ?? "")) return false;
  if (sitesInBrowser(survey)[s.id]?.photo_time === s.photo_time) return true;      // already received
  const detections = s.detections.map(({ type, conf, box }) => ({ type, conf, box })), sc = scoreSite(detections), real = s.gps === "photo" || s.gps === "phone";
  store(survey, { id: s.id, lat: s.lat, lon: s.lon, location_simulated: !real, ...(real && { gps: s.gps }), image: s.annotated_image, annotated_image: s.annotated_image, detections, ...sc,
    change: detections.length ? "new" : "clean", photo_time: s.photo_time,
    ...(sc.emergency && { auto_alert: { sent: false, message: "Telegram not set up, so no message was sent.", at: s.photo_time! } }) });
  return true;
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
    window.addEventListener("nw-data", load); window.addEventListener("storage", load);       // new photo in this browser: show it at once
    return () => { window.clearInterval(timer.current); window.removeEventListener("nw-data", load); window.removeEventListener("storage", load); };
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
