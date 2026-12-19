import { AnimatePresence, motion } from "framer-motion";
import { Camera, CloudOff, MapPin, Smartphone, ChevronLeft, ChevronRight, KeyRound, Lock, RotateCcw, Send, Satellite } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DEMO_KEY, RoutePoint, Site, droneCheck, droneReset, droneUpload, getState, imgSrc, isDemo, serverOnline } from "../api";
import { isArabic, toggleLanguage, tr } from "../i18n";
import { Gps, gpsFromPhone, gpsFromPhoto } from "../gps";
import { joinLink, linkTarget, queueForLink, useLink } from "../link";
import { saveForOffline } from "../offline";
import { StatusBadge, TypeChips } from "../components/ui";

const SAMPLES = [["Oil", "/outputs/survey1/S03.jpg"], ["Beach litter", "/outputs/survey1/S05.jpg"], ["E-waste", "/outputs/survey1/S06.jpg"]];

/** Shrink the phone photo before sending (faster on mobile data). */
async function shrink(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || file), "image/jpeg", 0.86));
}

export default function DronePage() {
  const [key, setKey] = useState(sessionStorage.getItem("cw-key") || "");
  const [ok, setOk] = useState(false);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [online, setOnline] = useState(true);
  useEffect(() => { serverOnline().then((on) => { setOnline(on);
    if (!on) { setTyped((t) => t || DEMO_KEY); if (linkTarget()) setKey(DEMO_KEY); /* the QR code is the key */ import("../browserAi").then((m) => m.loadModel()).catch(() => {}); }   // start loading the AI early
  }); }, []);
  useEffect(() => { if (key) droneCheck(key).then((g) => { setOk(g); if (!g) sessionStorage.removeItem("cw-key"); }); }, [key]);

  if (!ok) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <motion.form className="card glow" style={{ width: "min(420px,100%)", textAlign: "center", padding: 32 }} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          onSubmit={async (e) => { e.preventDefault(); const g = await droneCheck(typed); setBad(!g); if (g) { sessionStorage.setItem("cw-key", typed); setKey(typed); } }}>
          <motion.div animate={{ rotate: [0, 8, -8, 0] }} transition={{ duration: 3, repeat: Infinity }}><Lock size={40} color="#e8b96a" /></motion.div>
          <div className="eyebrow" style={{ justifyContent: "center", marginTop: 16 }}>Drone uplink</div>
          <h2 className="h2" style={{ margin: "12px 0" }}>Connect Falcon 1</h2>
          <p className="muted" style={{ fontSize: ".9rem" }}>Only the drone can send photos. Enter the drone key.</p>
          <input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Drone key" autoComplete="off"
            style={{ width: "100%", padding: "14px 16px", borderRadius: 14, border: "1px solid rgba(233,216,166,.3)", background: "rgba(0,0,0,.3)", color: "#fff", fontSize: "1rem", marginTop: 8 }} />
          {bad && <p style={{ color: "#fca5a5", fontSize: ".85rem" }}>Wrong key.</p>}
          {!online && <p style={{ color: "#e8b96a", fontSize: ".85rem", lineHeight: 1.5 }}>The key for this public website is <b>{DEMO_KEY}</b>. Photos are analysed inside your browser, not on a server.</p>}
          <button className="btn gold" style={{ width: "100%", justifyContent: "center", marginTop: 14 }}><KeyRound size={16} /> Connect</button>
        </motion.form>
      </div>
    );
  }
  return <Uplink droneKey={key} />;
}

function Uplink({ droneKey }: { droneKey: string }) {
  const [route, setRoute] = useState<RoutePoint[]>([]);
  const [survey, setSurvey] = useState<"survey1" | "survey2">("survey1");
  const [done, setDone] = useState<Record<string, Site>>({});
  const [idx, setIdx] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Site | null>(null);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [gps, setGps] = useState<Gps | null>(null);               // real position of this photo, if known
  const [phoneGps, setPhoneGps] = useState(localStorage.getItem("nw-phone-gps") === "1");
  const [offline, setOffline] = useState(false);
  const link = useLink();
  useEffect(() => { if (isDemo() && linkTarget()) joinLink(linkTarget()); }, []);
  const [ai, setAi] = useState(1);                                // public website: how much of the AI model is loaded
  useEffect(() => {
    if (!isDemo()) return;
    const t = window.setInterval(() => import("../browserAi").then((m) => { setAi(m.modelProgress()); if (m.modelProgress() === 1) { window.clearInterval(t); saveForOffline().then(setOffline); } }), 300);
    return () => window.clearInterval(t);
  }, []);

  const refresh = async (sv = survey, jump = true) => {
    const st = await getState();
    setRoute(st.route);
    const d = Object.fromEntries(st.surveys[sv].sites.map((s) => [s.id, s]));
    setDone(d);
    if (jump) { const n = st.route.findIndex((p) => !d[p.id]); setIdx(n < 0 ? 0 : n); }
  };
  useEffect(() => { refresh(survey); }, [survey]);
  const site = route[idx];

  const pick = async (f?: File) => {
    if (!f) return;
    setResult(null); setErr("");
    const pos = gpsFromPhoto(f), b = await shrink(f); setBlob(b); setPreview(URL.createObjectURL(b));   // read GPS from the original file
    setGps(await pos ?? (phoneGps ? await gpsFromPhone().catch((e) => { setErr(e.message); return null; }) : null));
  };
  const send = async () => {
    if (!blob || !site) return;
    setSending(true); setErr("");
    try {
      const r = await droneUpload(droneKey, survey, site.id, blob, gps);
      queueForLink(survey, r.id);
      setResult(r); setPreview(null); setBlob(null);
      if (navigator.vibrate) navigator.vibrate(r.emergency ? [200, 100, 200, 100, 400] : 80);
      await refresh(survey, false);
    } catch (e) { setErr(String((e as Error).message)); } finally { setSending(false); }
  };
  const next = () => { setResult(null); const n = route.findIndex((p) => !done[p.id]); setIdx(n < 0 ? idx : n); };

  return (
    <div style={{ minHeight: "100vh", padding: "18px 16px 40px", maxWidth: 560, margin: "0 auto" }}>
      <AnimatePresence>
        {result?.emergency && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 0.55, 0.15, 0.5, 0] }} transition={{ duration: 2.2 }}
            style={{ position: "fixed", inset: 0, background: "#dc2626", pointerEvents: "none", zIndex: 40 }} />
        )}
      </AnimatePresence>

      <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src="/brand/icon.png" style={{ width: 40, height: 40, borderRadius: 11 }} />
        <div style={{ flex: 1 }}>
          <b style={{ fontFamily: "var(--display)", fontSize: "1.15rem" }}>Falcon 1 · Uplink</b>
          <div className="live" style={{ marginTop: 3 }}>{link.status === "off" ? <><span className="dot" /> CONNECTED TO NAWRAS WATCH</>
            : link.status === "linked" ? <><Smartphone size={13} /> LINKED TO THE WEBSITE</>
            : <span style={{ color: "#e8b96a" }}>{link.status === "connecting" ? "LINKING TO THE WEBSITE…" : `NO LINK${link.pending ? `: ${link.pending} PHOTO${link.pending > 1 ? "S" : ""} WAITING` : ""}`}</span>}</div>
        </div>
        <button className="lang" lang={isArabic() ? "en" : "ar"} onClick={toggleLanguage}>{isArabic() ? "English" : "العربية"}</button>
      </header>

      <div className="seg" style={{ marginTop: 18, width: "100%" }}>
        {(["survey1", "survey2"] as const).map((s) => (
          <button key={s} style={{ flex: 1, padding: 12 }} className={survey === s ? "on" : ""} onClick={() => { setSurvey(s); setResult(null); }}>
            {s === "survey1" ? "Survey 1 · before" : "Survey 2 · after"}
          </button>
        ))}
      </div>

      {/* progress along the route */}
      <div style={{ display: "flex", gap: 4, marginTop: 16 }}>
        {route.map((p, i) => (
          <motion.div key={p.id} onClick={() => { setIdx(i); setResult(null); }} style={{ flex: 1, height: 8, borderRadius: 4, cursor: "pointer",
            background: done[p.id] ? (done[p.id].emergency || done[p.id].band === "red" ? "#ef4444" : done[p.id].band === "amber" ? "#f59e0b" : "#22c55e") : "rgba(255,255,255,.1)",
            outline: i === idx ? "2px solid #e8b96a" : "none", outlineOffset: 2 }} layout />
        ))}
      </div>
      <p className="mono muted" style={{ fontSize: ".7rem", letterSpacing: ".1em" }}>{Object.keys(done).length} / {route.length} SITES SENT</p>

      {site && (
        <div className="card" style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, padding: 14 }}>
          <button className="btn" style={{ padding: 10 }} onClick={() => { setIdx((idx - 1 + route.length) % route.length); setResult(null); }}><ChevronLeft size={18} /></button>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ fontFamily: "var(--display)", fontWeight: 800, fontSize: "1.6rem" }}>{site.id}</div>
            <div className="muted" style={{ fontSize: ".78rem" }}>{site.spot}</div>
            <div className="mono muted" style={{ fontSize: ".66rem" }}>{"\u2066"}{(done[site.id]?.gps ? done[site.id] : site).lat.toFixed(5)}, {(done[site.id]?.gps ? done[site.id] : site).lon.toFixed(5)}{"\u2069"} · {done[site.id]?.gps ? "REAL" : "SIMULATED"} GPS {done[site.id] ? "· ✓ SENT" : ""}</div>
          </div>
          <button className="btn" style={{ padding: 10 }} onClick={() => { setIdx((idx + 1) % route.length); setResult(null); }}><ChevronRight size={18} /></button>
        </div>
      )}

      <input ref={input} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={(e) => pick(e.target.files?.[0] || undefined)} />

      <AnimatePresence mode="wait">
        {result ? (
          <motion.div key="res" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="card glow" style={{ marginTop: 16, padding: 0 }}>
            <img src={imgSrc(result.annotated_image) + (isDemo() ? "" : "?t=" + Date.now())} style={{ width: "100%", display: "block" }} />
            <div style={{ padding: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
                <b style={{ fontFamily: "var(--display)", fontSize: "1.3rem" }}>{result.id} received ✓</b><StatusBadge site={result} />
              </div>
              {result.emergency && <p style={{ color: "#fca5a5", fontWeight: 700 }}>🚨 Oil sheen. {result.auto_alert?.sent ? "Clean-up team alerted automatically." : "Alert the team now (Telegram not set up)."}</p>}
              <div style={{ marginTop: 8 }}><TypeChips counts={result.counts} /></div>
              <button className="btn gold" style={{ width: "100%", justifyContent: "center", marginTop: 16 }} onClick={next}>Next site <ChevronRight size={16} /></button>
              {isDemo() && link.status !== "off" && <p className="muted" style={{ fontSize: ".85rem", margin: "12px 0 0", textAlign: "center" }}>{link.pending ? "Saved on this phone. It will be sent when the link is back." : "Delivered to the linked website."}</p>}
              {isDemo() && link.status === "off" && <a className="btn" href="#/" style={{ width: "100%", justifyContent: "center", marginTop: 10, textDecoration: "none" }}>See it on the website</a>}
            </div>
          </motion.div>
        ) : preview ? (
          <motion.div key="prev" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ marginTop: 16 }}>
            <div style={{ position: "relative", borderRadius: 20, overflow: "hidden" }}>
              <img src={preview} style={{ width: "100%", display: "block" }} />
              {sending && (
                <motion.div style={{ position: "absolute", left: 0, right: 0, height: 3, background: "#2dd4bf", boxShadow: "0 0 20px #2dd4bf" }}
                  animate={{ top: ["0%", "100%", "0%"] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
              )}
            </div>
            <p className="muted" style={{ fontSize: ".82rem", margin: "10px 0 0" }}><MapPin size={13} /> {gps ? `Real GPS from the ${gps.source}: ${gps.lat.toFixed(5)}, ${gps.lon.toFixed(5)}` : "No GPS in this photo. The simulated point of this site is used."}</p>
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button className="btn" onClick={() => input.current?.click()} disabled={sending}><RotateCcw size={16} /> Retake</button>
              <button className="btn gold" style={{ flex: 1, justifyContent: "center" }} onClick={send} disabled={sending}>
                {sending ? <><Satellite size={16} /> {isDemo() ? "Analysing in your browser…" : "Transmitting & analysing…"}</> : <><Send size={16} /> Send to Nawras Watch</>}
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="shoot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: "grid", placeItems: "center", marginTop: 36 }}>
            <motion.button onClick={() => input.current?.click()} whileTap={{ scale: 0.92 }}
              style={{ width: 170, height: 170, borderRadius: "50%", border: "3px solid #e8b96a", background: "radial-gradient(circle, rgba(232,185,106,.25), rgba(5,13,22,.6) 70%)", display: "grid", placeItems: "center", position: "relative" }}>
              <motion.span style={{ position: "absolute", inset: -14, borderRadius: "50%", border: "2px solid rgba(232,185,106,.5)" }}
                animate={{ scale: [1, 1.18], opacity: [0.8, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />
              <Camera size={58} color="#e8b96a" />
            </motion.button>
            <p className="muted" style={{ marginTop: 18, textAlign: "center" }}>Hold the phone over the site and take the photo.</p>
            <label className="muted" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".85rem", cursor: "pointer", marginTop: 4 }}>
              <input type="checkbox" checked={phoneGps} onChange={(e) => { setPhoneGps(e.target.checked); localStorage.setItem("nw-phone-gps", e.target.checked ? "1" : "0"); if (e.target.checked) gpsFromPhone().catch((x) => setErr(x.message)); }} />
              Use this phone's real GPS
            </label>
            {isDemo() && (
              <div style={{ textAlign: "center", marginTop: 6 }}>
                <p className="muted" style={{ fontSize: ".82rem" }}>No photo ready? Use a test photo the AI never trained on:</p>
                <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                  {SAMPLES.map(([name, src]) => <button key={name} className="btn" onClick={async () => pick(new File([await (await fetch(src)).blob()], "sample.jpg", { type: "image/jpeg" }))}>{name}</button>)}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {ai < 1 && (
        <div style={{ marginTop: 18 }} role="status">
          <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,.1)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.round(ai * 100)}%`, background: "#2dd4bf", transition: "width .3s" }} />
          </div>
          <p className="muted" style={{ textAlign: "center", fontSize: ".82rem" }}>Loading the AI model: {Math.round(ai * 100)}%. This happens once per visit.{sending ? " Your photo is next." : ""}</p>
        </div>
      )}
      {offline && <p className="muted" style={{ textAlign: "center", fontSize: ".78rem", marginTop: 18 }}><CloudOff size={13} /> Saved on this device: works with no signal.</p>}
      {err && <p style={{ color: "#fca5a5", textAlign: "center" }}>{err}</p>}

      <details style={{ marginTop: 40 }} className="muted">
        <summary style={{ cursor: "pointer", fontSize: ".8rem" }}>Mission settings</summary>
        <button className="btn danger" style={{ marginTop: 12 }} onClick={async () => {
          if (confirm(((q) => (isArabic() ? tr(q) : q))(`Delete all photos of ${survey === "survey1" ? "Survey 1" : "Survey 2"}?`))) { await droneReset(droneKey, survey); setResult(null); refresh(survey); }
        }}><RotateCcw size={15} /> Restart this survey</button>
      </details>
    </div>
  );
}
