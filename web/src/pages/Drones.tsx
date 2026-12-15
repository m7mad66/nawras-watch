import type React from "react";
import { motion } from "framer-motion";
import { Activity, AlertOctagon, ArrowRight, BatteryMedium, Clock, Info, MapPin, Radar, Route, ScanLine, Sparkles, Target, Zap } from "lucide-react";
import { Action, Drone, State, hhmm } from "../api";
import { Bars } from "../components/charts";
import { CountUp, Reveal } from "../components/ui";

const LV: Record<Action["level"], { c: string; bg: string; icon: React.ReactNode; label: string }> = {
  emergency: { c: "#fca5a5", bg: "linear-gradient(135deg, rgba(127,29,29,.55), rgba(185,28,28,.25))", icon: <AlertOctagon size={20} />, label: "EMERGENCY" },
  high: { c: "#fcd34d", bg: "rgba(245,158,11,.08)", icon: <Zap size={20} />, label: "HIGH" },
  medium: { c: "#93c5fd", bg: "rgba(56,189,248,.07)", icon: <Target size={20} />, label: "MEDIUM" },
  info: { c: "#5eead4", bg: "rgba(45,212,191,.06)", icon: <Info size={20} />, label: "NEXT" },
};

function Ring({ v, size = 132 }: { v: number; size?: number }) {
  const r = size / 2 - 10, C = 2 * Math.PI * r;
  return (
    <svg width={size} height={size}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.07)" strokeWidth="9" fill="none" />
      <motion.circle cx={size / 2} cy={size / 2} r={r} stroke="url(#g)" strokeWidth="9" fill="none" strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeDasharray={C} initial={{ strokeDashoffset: C }}
        animate={{ strokeDashoffset: C * (1 - v) }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} />
      <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#e8b96a" /><stop offset="1" stopColor="#2dd4bf" /></linearGradient></defs>
      <text x="50%" y="50%" textAnchor="middle" dy="6" fill="#eef2f0" style={{ font: "800 26px Sora" }}>{Math.round(v * 100)}%</text>
    </svg>
  );
}

function LiveDrone({ d }: { d: Drone }) {
  const flying = d.status === "in flight";
  return (
    <div className="card glow" style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 24, alignItems: "center" }}>
      <div style={{ position: "relative" }}>
        <Ring v={(d.sites_done || 0) / (d.sites_total || 1)} />
        {flying && <motion.div style={{ position: "absolute", inset: -6, borderRadius: "50%", border: "2px solid rgba(45,212,191,.5)" }}
          animate={{ scale: [1, 1.15], opacity: [0.8, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
      </div>
      <div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <h2 className="h2" style={{ margin: 0 }}>{d.name}</h2>
          <span className={`badge ${flying ? "b-green" : "b-grey"}`}>{flying ? <><span className="dot" style={{ width: 6, height: 6 }} /> IN FLIGHT</> : d.status.toUpperCase()}</span>
          <span className="mono muted" style={{ fontSize: ".75rem" }}>{d.id}</span>
        </div>
        <p className="muted" style={{ margin: "6px 0 16px" }}>{d.kind} · {d.survey === "survey2" ? "Survey 2" : "Survey 1"}</p>
        <div className="grid g4" style={{ gap: 10 }}>
          {[
            { ic: <ScanLine size={15} />, v: `${d.sites_done}/${d.sites_total}`, l: "sites photographed" },
            { ic: <Route size={15} />, v: `${d.covered_km} km`, l: `of ${d.route_km} km route` },
            { ic: <MapPin size={15} />, v: `${((d.area_m2 || 0) / 10000).toFixed(1)} ha`, l: "shore covered (42 m strip)" },
            { ic: <Clock size={15} />, v: d.seconds_per_site ? `${d.seconds_per_site}s` : "–", l: `per site · last ${hhmm(d.last_seen)}` },
          ].map((x) => (
            <div key={x.l} style={{ background: "rgba(255,255,255,.035)", borderRadius: 14, padding: "12px 14px" }}>
              <div className="muted" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: ".72rem" }}>{x.ic}{x.l}</div>
              <div style={{ fontFamily: "var(--display)", fontWeight: 700, fontSize: "1.25rem", marginTop: 4 }}>{x.v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Drones({ state, survey, openSite }: { state: State; survey: string; openSite: (id: string) => void }) {
  const [live, ...planned] = state.drones;
  const zones = state.patterns.find((p) => p.zones)?.zones;
  return (
    <div className="wrap" style={{ paddingTop: 44 }}>
      <Reveal>
        <div className="eyebrow">Fleet · operations · intelligence</div>
        <h1 className="h-hero" style={{ fontSize: "clamp(2.2rem,4.6vw,3.8rem)" }}>
          Drones in the air, <span className="grad-gold">decisions</span> <span className="grad-teal">on the ground.</span>
        </h1>
      </Reveal>

      {/* FLEET */}
      <section style={{ marginTop: 26 }}>
        <div className="section-head"><div className="eyebrow"><Radar size={14} /> Drones deployed</div></div>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr)", gap: 18 }}>
          <Reveal><LiveDrone d={live} /></Reveal>
          <div className="grid" style={{ gap: 14 }}>
            {planned.map((d, i) => (
              <Reveal key={d.id} delay={0.1 + i * 0.08}>
                <div className="card" style={{ padding: 18, opacity: 0.85 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b style={{ fontFamily: "var(--display)", fontSize: "1.1rem" }}>{d.name}</b><span className="sim">SIMULATED · PLANNED</span>
                  </div>
                  <p className="muted" style={{ fontSize: ".82rem", margin: "8px 0 4px" }}>{d.zone}</p>
                  <p className="muted" style={{ fontSize: ".75rem", margin: 0 }}><BatteryMedium size={12} /> {d.note}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ACTIONS + PATTERNS */}
      <div className="grid section" style={{ gridTemplateColumns: "minmax(0,1.25fr) minmax(0,1fr)", gap: 22 }}>
        <section>
          <div className="section-head">
            <div><div className="eyebrow"><Activity size={14} /> Recommended actions</div><h2 className="h2" style={{ marginTop: 10 }}>What to do, in order</h2></div>
            <span className="badge b-grey">{state.actions.length} actions</span>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {state.actions.length === 0 && <div className="card muted">No actions yet. They appear as soon as the drone sends photos.</div>}
            {state.actions.map((a, i) => (
              <motion.div key={a.title} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }}
                className="card" style={{ background: LV[a.level].bg, borderColor: a.level === "emergency" ? "rgba(248,113,113,.6)" : undefined, padding: 18, display: "flex", gap: 14 }}>
                <div style={{ color: LV[a.level].c, paddingTop: 2 }}>{LV[a.level].icon}</div>
                <div style={{ flex: 1 }}>
                  <div className="mono" style={{ fontSize: ".62rem", letterSpacing: ".18em", color: LV[a.level].c }}>{i + 1} · {LV[a.level].label}</div>
                  <div style={{ fontWeight: 700, fontSize: "1.02rem", margin: "4px 0" }}>{a.title}</div>
                  <div className="muted" style={{ fontSize: ".88rem", lineHeight: 1.5 }}>{a.detail}</div>
                </div>
                {a.sites.length > 0 && <button className="btn" style={{ alignSelf: "center" }} onClick={() => openSite(a.sites[0])}>Map <ArrowRight size={14} /></button>}
              </motion.div>
            ))}
          </div>
        </section>

        <section>
          <div className="section-head">
            <div><div className="eyebrow"><Sparkles size={14} /> Pattern noticer</div><h2 className="h2" style={{ marginTop: 10 }}>What the data is telling us</h2></div>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {state.patterns.map((p, i) => (
              <motion.div key={p.title} className="card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08 }} style={{ padding: 18 }}>
                <div style={{ display: "flex", gap: 14 }}>
                  <div style={{ fontSize: "1.6rem" }}>{p.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>{p.title}</div>
                    <div className="muted" style={{ fontSize: ".86rem", marginTop: 4, lineHeight: 1.5 }}>{p.detail}</div>
                    {p.share !== undefined && (
                      <div style={{ marginTop: 10, height: 8, borderRadius: 8, background: "rgba(255,255,255,.07)" }}>
                        <motion.div initial={{ width: 0 }} animate={{ width: `${p.share * 100}%` }} transition={{ duration: 1.2 }} style={{ height: "100%", borderRadius: 8, background: "linear-gradient(90deg,#e8b96a,#2dd4bf)" }} />
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
            {zones && (
              <div className="card" style={{ padding: 18 }}>
                <div className="eyebrow" style={{ marginBottom: 14 }}>Items by beach zone</div>
                <Bars rows={zones.map((z) => ({ label: z.name.split(" (")[0], note: z.name.match(/\((.*)\)/)?.[1], v: z.items, color: "#e8b96a" }))} />
              </div>
            )}
            <p className="muted" style={{ fontSize: ".75rem" }}>Actions and patterns are simple rules applied to the real survey data, so every line can be traced back to a photo.</p>
          </div>
        </section>
      </div>
      <style>{`@media (max-width: 980px) { .section.grid, .grid[style*="2fr"] { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  );
}
