import { motion } from "framer-motion";
import { Check, Download, FileText, Flame, Layers, ShieldAlert, Trash2, Truck, Undo2, X, ScanSearch, Smartphone } from "lucide-react";
import { useState } from "react";
import { State, TYPES, TYPE_COLOR, bandText, hhmm, imgSrc, isDemo, items, postReview, reportUrl, totals } from "../api";
import { BeforeAfter, Bars, Donut, RouteRadar } from "../components/charts";
import { CountUp, Reveal, StatusBadge, TypeChips } from "../components/ui";

export default function Reports({ state, survey, reload, openSite, connect }: { state: State; survey: "survey1" | "survey2"; reload: () => void; openSite: (id: string) => void; connect: () => void }) {
  const data = state.surveys[survey];
  const sites = [...data.sites].sort((a, b) => Number(b.emergency) - Number(a.emergency) || b.score - a.score);
  const t = totals(data.sites);
  const nItems = Object.values(t).reduce((a, b) => a + b, 0);
  const reds = data.sites.filter((s) => s.band === "red").length;
  const ems = data.sites.filter((s) => s.emergency).length;
  const waiting = data.sites.filter((s) => s.band !== "green" && !s.review).length;
  const [filter, setFilter] = useState<"waiting" | "all">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const s1 = state.surveys.survey1.sites, s2 = state.surveys.survey2.sites;
  const both = s1.filter((a) => s2.some((b) => b.id === a.id)).map((a) => a.id);
  const [baSite, setBaSite] = useState<string | null>(null);
  const ba = baSite ?? both[0];
  // compare only the sites flown in both surveys, otherwise a shorter Survey 2 looks like a clean-up
  const sumBoth = (l: typeof s1) => l.filter((s) => both.includes(s.id)).reduce((a, s) => a + items(s), 0);
  const i1 = sumBoth(s1), i2 = sumBoth(s2);

  const review = async (id: string, status: "team_sent" | "false_alarm" | null) => {
    setBusy(id); try { await postReview(survey, id, status); await reload(); } finally { setBusy(null); }
  };
  const shown = sites.filter((s) => filter === "all" || (s.band !== "green" && !s.review));

  return (
    <div className="wrap">
      {/* HERO */}
      <section style={{ display: "grid", gridTemplateColumns: "minmax(0,1.15fr) minmax(0,1fr)", gap: 30, alignItems: "center", padding: "56px 0 20px" }} className="hero">
        <div>
          <motion.div className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Built for Al Dhafra · Tatweer 2026</motion.div>
          <h1 className="h-hero">
            {["Every metre", "of coast,"].map((w, i) => (
              <motion.span key={w} style={{ display: "block" }} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.12, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>{w}</motion.span>
            ))}
            <motion.span className="grad-gold" style={{ display: "block" }} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.36, duration: 0.8 }}>watched from above,</motion.span>
            <motion.span className="grad-teal" style={{ display: "block" }} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.48, duration: 0.8 }}>cleaned in time.</motion.span>
          </h1>
          <motion.p className="lead" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
            A drone photographs the shoreline, our AI finds litter by type and oil sheens, ranks every site by urgency and
            tells clean-up teams where to go first. A second flight compares each site before and after.
          </motion.p>
          <motion.div style={{ display: "flex", gap: 12, marginTop: 26, flexWrap: "wrap" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            {isDemo() && <a className="btn gold" href="#/drone" style={{ textDecoration: "none" }}><ScanSearch size={17} /> Try the AI on a photo</a>}
            {isDemo() && <button className="btn teal" onClick={connect}><Smartphone size={17} /> Connect a phone</button>}
            <a className={`btn ${isDemo() ? "" : "gold"}`} href={isDemo() ? `#/report?${survey}` : reportUrl(survey, "detailed")} target={isDemo() ? undefined : "_blank"} style={{ textDecoration: "none", pointerEvents: data.sites.length ? "auto" : "none", opacity: data.sites.length ? 1 : .5 }}>
              <FileText size={17} /> {isDemo() ? "Survey report" : "Detailed report (PDF)"}
            </a>
            <button className="btn" onClick={() => document.getElementById("sites")?.scrollIntoView({ behavior: "smooth" })}><Layers size={17} /> Review sites</button>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}>
          <RouteRadar route={state.route} sites={data.sites} />
        </motion.div>
      </section>
      <style>{`@media (max-width: 980px) { .hero { grid-template-columns: 1fr !important; padding-top: 28px !important; } }`}</style>

      {/* KPIs */}
      <div className="grid g4" style={{ marginTop: 18 }}>
        {[
          { v: data.sites.length, l: `of ${state.route.length} sites surveyed`, c: "#e9d8a6", ic: <Layers /> },
          { v: nItems, l: "items found by the AI", c: "#38bdf8", ic: <Trash2 /> },
          { v: reds, l: "red sites · clean up now", c: "#ef4444", ic: <ShieldAlert /> },
          { v: ems, l: "oil emergencies", c: ems ? "#ef4444" : "#22c55e", ic: <Flame /> },
        ].map((k, i) => (
          <Reveal key={k.l} delay={i * 0.07}>
            <div className="card glow kpi">
              <span className="ic" style={{ color: k.c }}>{k.ic}</span>
              <div className="v" style={{ color: k.c }}><CountUp to={k.v} /></div>
              <div className="l">{k.l}</div>
            </div>
          </Reveal>
        ))}
      </div>

      {/* CHARTS */}
      <div className="grid g3 section">
        <Reveal><div className="card" style={{ height: "100%" }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>What the AI found</div>
          <Donut data={TYPES.map((type) => ({ type, n: t[type] }))} />
        </div></Reveal>
        <Reveal delay={0.08}><div className="card" style={{ height: "100%" }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>Sites by urgency</div>
          <Bars rows={[
            { label: "Oil emergency", v: ems, color: "#ef4444", note: "alert at once" },
            { label: bandText.red, v: reds - ems, color: "#f87171" },
            { label: bandText.amber, v: data.sites.filter((s) => s.band === "amber").length, color: "#f59e0b" },
            { label: bandText.green, v: data.sites.filter((s) => s.band === "green").length, color: "#22c55e" },
            { label: "Waiting for review", v: waiting, color: "#e8b96a" },
          ]} max={Math.max(1, data.sites.length)} />
        </div></Reveal>
        <Reveal delay={0.16}><div className="card" style={{ height: "100%" }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>How well the AI was tested</div>
          <Bars rows={state.exams.map((e) => ({ label: e.name, v: e.map50, color: e.map50 > 0.6 ? "#2dd4bf" : e.map50 > 0.3 ? "#e8b96a" : "#f87171" }))} max={1} fmt={(v) => v.toFixed(2)} />
          <p className="muted" style={{ fontSize: ".75rem", marginTop: 14 }}>mAP50 on photos it never saw in training (run 4). Same 37-photo exam: run 1 scored 0.255.</p>
        </div></Reveal>
      </div>

      {/* BEFORE / AFTER */}
      <section className="section">
        <div className="section-head">
          <div><div className="eyebrow">Survey comparison</div><h2 className="h2" style={{ marginTop: 10 }}>Before and after</h2></div>
          {both.length > 0 && <div className="seg">{both.map((id) => <button key={id} className={ba === id ? "on" : ""} onClick={() => setBaSite(id)}>{id}</button>)}</div>}
        </div>
        {both.length && ba ? (
          <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 18 }}>
            <BeforeAfter before={imgSrc(s1.find((s) => s.id === ba)!.annotated_image)} after={imgSrc(s2.find((s) => s.id === ba)!.annotated_image)} />
            <div className="card glow">
              <div className="kpi"><div className={`v ${i2 <= i1 ? "grad-teal" : "grad-gold"}`}><CountUp to={i1 ? Math.round((Math.abs(i1 - i2) / i1) * 100) : 0} suffix="%" /></div><div className="l">{i2 <= i1 ? "fewer" : "more"} items at the {both.length} sites flown twice · {i1} → {i2}</div></div>
              {isDemo() && <p className="muted" style={{ fontSize: ".78rem", margin: "12px 0 0" }}>Sample data: both surveys use different public test photos, so this shows the comparison tool, not a real clean-up.</p>}
              <div style={{ marginTop: 22, display: "grid", gap: 10 }}>
                {state.compare.map((r) => (
                  <div key={r.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", borderRadius: 12, background: "rgba(255,255,255,.03)" }}>
                    <b className="mono">{r.id}</b><span className="muted">{r.before} → {r.now}</span>
                    <span className={`badge ${r.change === "cleared" ? "b-green" : r.change === "still there" ? "b-red" : r.change === "new" ? "b-amber" : "b-grey"}`}>{r.change}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="card muted">Fly Survey 1, clean up, then fly Survey 2 over the same points. The drag-to-compare view appears here.</div>
        )}
      </section>

      {/* SITES */}
      <section className="section" id="sites">
        <div className="section-head">
          <div><div className="eyebrow">Human review</div><h2 className="h2" style={{ marginTop: 10 }}>Every site the drone sent</h2></div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div className="seg">
              <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All ({sites.length})</button>
              <button className={filter === "waiting" ? "on" : ""} onClick={() => setFilter("waiting")}>Waiting ({waiting})</button>
            </div>
            <a className="btn" href={isDemo() ? `#/report?${survey}` : reportUrl(survey, "short")} target={isDemo() ? undefined : "_blank"} style={{ textDecoration: "none" }}><Download size={16} /> {isDemo() ? "Report" : "Short PDF"}</a>
          </div>
        </div>
        {!shown.length && <div className="card muted">{data.sites.length ? "Nothing waiting. 🎉" : "No drone photos yet for this survey. They appear here live."}</div>}
        <div className="grid g3">
          {shown.map((s, i) => (
            <motion.div key={s.id} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card" style={{ padding: 0, borderColor: s.emergency ? "rgba(239,68,68,.6)" : undefined }}>
              <div style={{ position: "relative", cursor: "pointer" }} onClick={() => openSite(s.id)}>
                <img src={imgSrc(s.annotated_image)} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", display: "block" }} />
                <div style={{ position: "absolute", left: 12, top: 12 }}><StatusBadge site={s} /></div>
                <div className="mono" style={{ position: "absolute", right: 12, top: 12, background: "rgba(5,13,22,.75)", padding: "4px 10px", borderRadius: 8, fontSize: ".8rem" }}>{s.id} · {hhmm(s.photo_time)}</div>
              </div>
              <div style={{ padding: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <b style={{ fontFamily: "var(--display)", fontSize: "1.25rem", color: s.emergency ? "#fca5a5" : undefined }}>{s.emergency ? "Oil · emergency" : `Score ${s.score}`}</b>
                  <span className="muted" style={{ fontSize: ".8rem" }}>{s.change}</span>
                </div>
                <div style={{ marginTop: 6 }}><TypeChips counts={s.counts} /></div>
                <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                  {s.review ? (
                    <>
                      <span className={`badge ${s.review.status === "team_sent" ? "b-green" : "b-grey"}`} style={{ flex: 1, justifyContent: "center", padding: "10px" }}>
                        {s.review.status === "team_sent" ? <><Truck size={14} /> Team sent {hhmm(s.review.at)}</> : <><X size={14} /> False alarm</>}
                      </span>
                      <button className="btn" disabled={busy === s.id} onClick={() => review(s.id, null)} title="Undo"><Undo2 size={15} /></button>
                    </>
                  ) : (
                    <>
                      <button className="btn gold" style={{ flex: 1, justifyContent: "center" }} disabled={busy === s.id} onClick={() => review(s.id, "team_sent")}><Truck size={16} /> Send team</button>
                      <button className="btn" disabled={busy === s.id} onClick={() => review(s.id, "false_alarm")}><X size={16} /> False alarm</button>
                    </>
                  )}
                </div>
                {s.review?.message && <p className="muted" style={{ fontSize: ".75rem", margin: "8px 0 0" }}><Check size={12} /> {s.review.message}</p>}
              </div>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
