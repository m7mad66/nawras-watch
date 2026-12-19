// Links a phone to the website on another device with a QR code: the phone plays the drone, the website updates live.
// The photo result travels directly between the two browsers (WebRTC). The free PeerJS service only introduces them.
import type { DataConnection, Peer } from "peerjs";
import { useSyncExternalStore } from "react";
import { type Site, addLinkedSite, sitesInBrowser } from "./api";

export type LinkStatus = "off" | "connecting" | "waiting" | "linked" | "lost";
let status: LinkStatus = "off";
let pending = 0;                                   // phone side: results not yet delivered
const listeners = new Set<() => void>();
const changed = () => { snap = { status, pending }; listeners.forEach((f) => f()); };
let snap: { status: LinkStatus; pending: number } = { status: "off", pending: 0 };
const set = (s: LinkStatus) => { status = s; changed(); };
export const useLink = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => snap);

// ---------------------------------------------------------------- website side
let host: Peer | null = null;
const newId = () => "nawras-" + [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Start listening for a phone. Returns the address to show as a QR code. */
export async function startHost(): Promise<string> {
  const { Peer } = await import("peerjs");
  let id = sessionStorage.getItem("nw-link") || newId();
  const open = () => new Promise<void>((res, rej) => {
    set("connecting");
    const p = new Peer(id); host = p;
    p.on("open", () => { sessionStorage.setItem("nw-link", id); set("waiting"); res(); });
    p.on("error", (e) => { if (e.type === "unavailable-id") { p.destroy(); id = newId(); open().then(res, rej); } else if (status === "connecting") { p.destroy(); host = null; set("off"); rej(new Error("Could not reach the linking service. Check the internet connection.")); } });
    p.on("disconnected", () => { if (!p.destroyed) window.setTimeout(() => !p.destroyed && p.reconnect(), 2000); });
    p.on("connection", (c) => {
      c.on("open", () => set("linked"));
      c.on("close", () => set("waiting"));
      c.on("data", async (d) => {
        const m = d as { kind?: string; n?: number; survey?: string; site?: Site };
        if (m?.kind !== "photo") return;
        const ok = await addLinkedSite(m.survey, m.site).catch(() => false);   // checked before it is stored
        c.send({ kind: "ack", n: m.n, ok });
      });
    });
  });
  if (!host || host.destroyed) await open();
  return `${location.origin}/#/drone?link=${id}`;
}

// ---------------------------------------------------------------- phone side
const OUTBOX = "nw-outbox";
const outbox = (): string[] => { try { return JSON.parse(localStorage.getItem(OUTBOX) || "[]"); } catch { return []; } };
const saveOutbox = (l: string[]) => { localStorage.setItem(OUTBOX, JSON.stringify(l)); pending = l.length; changed(); };
let peer: Peer | null = null, conn: DataConnection | null = null, target = "", timer = 0, flushing = false;

export const linkTarget = () => new URLSearchParams(location.hash.split("?")[1] || "").get("link") || "";

/** Connect this phone to the website that showed the QR code, and keep trying if the signal drops. */
export async function joinLink(id: string) {
  if (!/^nawras-[0-9a-f]{20}$/.test(id) || target === id) return;
  target = id; pending = outbox().length; set("connecting");
  const { Peer } = await import("peerjs");
  const dial = () => {
    if (conn?.open) return;
    if (!peer || peer.destroyed) {
      peer = new Peer();
      peer.on("open", dial); peer.on("error", () => { if (!conn?.open) set("lost"); });
      return;
    }
    if (peer.disconnected) { try { peer.reconnect(); } catch { peer.destroy(); } return; }
    const c = peer.connect(target, { reliable: true }); if (!c) return;
    c.on("open", () => { conn = c; set("linked"); flush(); });
    c.on("close", () => { if (conn === c) { conn = null; set("lost"); } });
  };
  dial();
  window.clearInterval(timer); timer = window.setInterval(dial, 5000);
  window.addEventListener("online", dial); document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && dial());
}

/** Remember a result for the linked website. It is sent now, or as soon as there is a signal again. */
export function queueForLink(survey: string, id: string) {
  if (!target) return;
  saveOutbox([...outbox().filter((k) => k !== `${survey}/${id}`), `${survey}/${id}`]); flush();
}

async function flush() {
  if (flushing || !conn?.open) return;
  flushing = true;
  try {
    for (const k of outbox()) {
      const [survey, id] = k.split("/"), site = sitesInBrowser(survey)[id], c = conn;
      if (site) {
        const n = Math.random();
        await new Promise<void>((res, rej) => {
          const t = window.setTimeout(() => rej(new Error("no answer")), 15000);
          const got = (d: unknown) => { const m = d as { kind?: string; n?: number }; if (m?.kind === "ack" && m.n === n) { window.clearTimeout(t); c.off("data", got); res(); } };
          c.on("data", got); c.send({ kind: "photo", n, survey, site });
        });
      }
      saveOutbox(outbox().filter((x) => x !== k));
    }
  } catch { /* stays in the outbox, tried again on the next connection */ conn?.close(); } finally { flushing = false; }
  if (conn?.open && outbox().length) flush();
}
