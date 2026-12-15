// Types and calls for the Nawras Watch Python server.
import { useEffect, useRef, useState } from "react";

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

export async function getState(): Promise<State> {
  const r = await fetch("/api/state", { cache: "no-store" });
  if (!r.ok) throw new Error("server");
  return r.json();
}

export async function postReview(survey: string, site: string, status: Review["status"] | null) {
  const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ survey, site, status }) });
  if (!r.ok) throw new Error("review failed");
  return r.json();
}

export async function droneCheck(key: string) {
  const f = new FormData(); f.append("key", key);
  return (await fetch("/api/drone/check", { method: "POST", body: f })).ok;
}

export async function droneUpload(key: string, survey: string, site: string, photo: Blob): Promise<Site> {
  const f = new FormData();
  f.append("key", key); f.append("survey", survey); f.append("site", site); f.append("photo", photo, "photo.jpg");
  const r = await fetch("/api/drone/upload", { method: "POST", body: f });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || "upload failed");
  return r.json();
}

export async function droneReset(key: string, survey: string) {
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
