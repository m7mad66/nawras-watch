import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { LitterType, RoutePoint, Site, TYPE_COLOR, nice } from "../api";

/** Animated donut of items per type. */
export function Donut({ data }: { data: { type: LitterType; n: number }[] }) {
  const total = data.reduce((a, b) => a + b.n, 0) || 1;
  const R = 70, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div style={{ display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap" }}>
      <svg width="190" height="190" viewBox="0 0 190 190">
        <circle cx="95" cy="95" r={R} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="22" />
        {data.filter((d) => d.n).map((d, i) => {
          const frac = d.n / total; const off = acc; acc += frac;
          return (
            <motion.circle key={d.type} cx="95" cy="95" r={R} fill="none" stroke={TYPE_COLOR[d.type]} strokeWidth="22"
              strokeDasharray={`${frac * C} ${C}`} transform={`rotate(${off * 360 - 90} 95 95)`}
              initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${Math.max(0, frac * C - 2)} ${C}` }}
              transition={{ duration: 1, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }} />
          );
        })}
        <text x="95" y="92" textAnchor="middle" fill="#eef2f0" style={{ font: "800 34px Sora" }}>{data.reduce((a, b) => a + b.n, 0)}</text>
        <text x="95" y="114" textAnchor="middle" fill="#8ea3b3" style={{ font: "600 10px JetBrains Mono", letterSpacing: 2 }}>ITEMS</text>
      </svg>
      <div style={{ display: "grid", gap: 7, minWidth: 160 }}>
        {data.filter((d) => d.n).map((d) => (
          <div key={d.type} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: ".9rem" }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: TYPE_COLOR[d.type] }} />
            <span style={{ flex: 1, textTransform: "capitalize" }}>{nice(d.type)}</span>
            <b>{d.n}</b><span className="muted" style={{ width: 42, textAlign: "right" }}>{Math.round((d.n / total) * 100)}%</span>
          </div>
        ))}
        {!data.some((d) => d.n) && <span className="muted">Nothing found yet.</span>}
      </div>
    </div>
  );
}

/** Horizontal animated bars. */
export function Bars({ rows, max, fmt = (v: number) => String(v) }: { rows: { label: string; v: number; color: string; note?: string }[]; max?: number; fmt?: (v: number) => string }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.v));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {rows.map((r, i) => (
        <div key={r.label}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: ".88rem", marginBottom: 6 }}>
            <span>{r.label} {r.note && <span className="muted" style={{ fontSize: ".75rem" }}>· {r.note}</span>}</span><b>{fmt(r.v)}</b>
          </div>
          <div style={{ height: 9, borderRadius: 9, background: "rgba(255,255,255,.06)", overflow: "hidden" }}>
            <motion.div initial={{ width: 0 }} whileInView={{ width: `${(r.v / m) * 100}%` }} viewport={{ once: true }}
              transition={{ duration: 1.1, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              style={{ height: "100%", borderRadius: 9, background: `linear-gradient(90deg, ${r.color}99, ${r.color})`, boxShadow: `0 0 14px ${r.color}66` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Radar sweeping over the real survey route; dots are the real sites. */
export function RouteRadar({ route, sites }: { route: RoutePoint[]; sites: Site[] }) {
  const W = 520, H = 520, pad = 70;
  const lats = route.map((p) => p.lat), lons = route.map((p) => p.lon);
  const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const span = Math.max(la1 - la0, lo1 - lo0);
  const xy = (p: { lat: number; lon: number }) => [pad + ((p.lon - lo0) / span) * (W - 2 * pad), H / 2 + 60 - ((p.lat - (la0 + la1) / 2) / span) * (W - 2 * pad)];
  const by = new Map(sites.map((s) => [s.id, s]));
  const path = route.map((p, i) => `${i ? "L" : "M"}${xy(p).join(",")}`).join(" ");
  const col = (s?: Site) => (!s ? "#64748b" : s.emergency ? "#ef4444" : s.band === "red" ? "#ef4444" : s.band === "amber" ? "#f59e0b" : "#22c55e");
  return (
    <div style={{ position: "relative", width: "100%", maxWidth: 520, aspectRatio: "1", margin: "0 auto" }}>
      <div style={{ position: "absolute", inset: "4%", borderRadius: "50%", background: "radial-gradient(circle at 50% 45%, #0f3a52 0%, #071a28 60%, #050d16 100%)", boxShadow: "0 0 80px rgba(45,212,191,.18), inset 0 0 60px rgba(0,0,0,.6)", border: "1px solid rgba(45,212,191,.25)" }} />
      <motion.div style={{ position: "absolute", inset: "4%", borderRadius: "50%", background: "conic-gradient(from 0deg, rgba(45,212,191,.0) 0deg, rgba(45,212,191,.0) 300deg, rgba(45,212,191,.35) 360deg)" }}
        animate={{ rotate: 360 }} transition={{ duration: 6, repeat: Infinity, ease: "linear" }} />
      <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        {[0.25, 0.5, 0.75].map((r) => <circle key={r} cx={W / 2} cy={H / 2} r={(W / 2 - 22) * r} fill="none" stroke="rgba(45,212,191,.12)" strokeDasharray="3 6" />)}
        <defs><clipPath id="radarClip"><circle cx={W / 2} cy={H / 2} r={W / 2 - 21} /></clipPath></defs>
        <path d={`${path} L${W},${xy(route[route.length - 1])[1]} L${W},${H} L0,${H} L0,${xy(route[0])[1]} Z`} fill="rgba(233,216,166,.10)" clipPath="url(#radarClip)" />
        <motion.path d={path} fill="none" stroke="#e9d8a6" strokeWidth="2.2" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.2, ease: "easeInOut" }} />
        {route.map((p, i) => {
          const [x, y] = xy(p); const s = by.get(p.id);
          return (
            <g key={p.id}>
              {s && (s.band === "red" || s.emergency) && (
                <motion.circle cx={x} cy={y} r="8" fill="none" stroke={col(s)} strokeWidth="2"
                  animate={{ r: [8, 26], opacity: [0.9, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />
              )}
              <motion.circle cx={x} cy={y} r={s ? 7 : 4} fill={col(s)} stroke="#050d16" strokeWidth="2"
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1 + i * 0.06 }} />
              {(i % 2 === 0 || s) && <text x={x} y={y - 13} textAnchor="middle" fill="#cbd5e1" style={{ font: "600 10px JetBrains Mono" }}>{p.id}</text>}
            </g>
          );
        })}
        <text x={W / 2} y={H - 18} textAnchor="middle" fill="#8ea3b3" style={{ font: "600 10px JetBrains Mono", letterSpacing: 3 }}>AL MIRFA · AL DHAFRA · 24.10°N 53.51°E</text>
      </svg>
    </div>
  );
}

/** Drag the handle to compare Survey 1 and Survey 2 photos of one site. */
export function BeforeAfter({ before, after }: { before: string; after: string }) {
  const [x, setX] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setX(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div ref={box} className="ltr" style={{ position: "relative", borderRadius: 18, overflow: "hidden", aspectRatio: "4/3", cursor: "ew-resize", userSelect: "none", touchAction: "none", background: "#000" }}
      onPointerMove={(e) => e.buttons && move(e.clientX)} onPointerDown={(e) => move(e.clientX)}>
      <img src={after} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} draggable={false} />
      <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${100 - x}% 0 0)` }}>
        <img src={before} style={{ width: "100%", height: "100%", objectFit: "cover" }} draggable={false} />
      </div>
      <div style={{ position: "absolute", top: 0, bottom: 0, left: `${x}%`, width: 3, background: "#e8b96a", boxShadow: "0 0 18px #e8b96a" }}>
        <div style={{ position: "absolute", top: "50%", left: -17, width: 36, height: 36, borderRadius: "50%", background: "#e8b96a", display: "grid", placeItems: "center", color: "#1a1206", fontWeight: 800 }}>⇆</div>
      </div>
      <span className="badge b-grey" style={{ position: "absolute", left: 12, top: 12 }}>BEFORE · Survey 1</span>
      <span className="badge b-green" style={{ position: "absolute", right: 12, top: 12 }}>AFTER · Survey 2</span>
    </div>
  );
}
