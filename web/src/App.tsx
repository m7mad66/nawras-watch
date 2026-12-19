import type React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BarChart3, Smartphone, Map as MapIcon, Radar, Satellite } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Site, isDemo, useLiveState } from "./api";
import LinkPhone from "./components/LinkPhone";
import { Sky } from "./components/ui";
import { isArabic, toggleLanguage } from "./i18n";
import { useLink } from "./link";
import DronePage from "./pages/DronePage";
import Drones from "./pages/Drones";
import MapView from "./pages/MapView";
import ReportPage from "./pages/ReportPage";
import Reports from "./pages/Reports";

type Tab = "reports" | "map" | "drones";
const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "reports", label: "Reports", icon: <BarChart3 size={16} /> },
  { id: "map", label: "Live map", icon: <MapIcon size={16} /> },
  { id: "drones", label: "Drones & insights", icon: <Radar size={16} /> },
];

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => setH(location.hash); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return h;
}

export default function App() {
  const hash = useHash();
  if (hash.startsWith("#/drone")) return <><Sky /><DronePage /></>;
  if (hash.startsWith("#/report")) return <ReportPage />;
  return <Dashboard />;
}

function Dashboard() {
  const { state, error, reload } = useLiveState(3000);
  const [tab, setTab] = useState<Tab>("reports");
  const [survey, setSurvey] = useState<"survey1" | "survey2">("survey1");
  const [toasts, setToasts] = useState<{ id: number; site: Site }[]>([]);
  const seen = useRef<Map<string, string> | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const link = useLink();

  // new drone photo -> toast (and jump to the survey it belongs to)
  useEffect(() => {
    if (!state) return;
    const all = [...state.surveys.survey1.sites.map((s) => ["survey1", s] as const), ...state.surveys.survey2.sites.map((s) => ["survey2", s] as const)];
    const now = new Map(all.map(([sv, s]) => [`${sv}/${s.id}`, s.photo_time || ""]));
    if (seen.current) {
      for (const [sv, s] of all) {
        const k = `${sv}/${s.id}`;
        if (seen.current.get(k) !== s.photo_time) {
          const id = Date.now() + Math.random();
          setToasts((t) => [...t, { id, site: s }]);
          setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
          setSurvey(sv);
        }
      }
    }
    seen.current = now;
  }, [state]);

  // default to Survey 2 once it has data
  useEffect(() => { if (state && state.surveys.survey2.sites.length && !seen.current) setSurvey("survey2"); }, [state]);

  const openSite = (id: string) => { setFocus(id); setTab("map"); };
  const mine = state ? [...state.surveys.survey1.sites, ...state.surveys.survey2.sites].filter((s) => s.annotated_image.startsWith("data:")).length : 0;

  return (
    <>
      <Sky />
      <nav className="nav">
        <div className="brand">
          <img src="/brand/icon.png" alt="" />
          <div><b>Nawras Watch</b><small>AL DHAFRA · TATWEER</small></div>
        </div>
        <div className="pills">
          {TABS.map((t) => (
            <button key={t.id} className={`pill-btn ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
              {tab === t.id && <motion.div layoutId="pill" className="pill-bg" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
              {t.icon}<span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="nav-right">
          <button className="lang" lang={isArabic() ? "en" : "ar"} onClick={toggleLanguage}>{isArabic() ? "English" : "العربية"}</button>
          <div className="seg">
            <button className={survey === "survey1" ? "on" : ""} onClick={() => setSurvey("survey1")}>Survey 1</button>
            <button className={survey === "survey2" ? "on" : ""} onClick={() => setSurvey("survey2")}>Survey 2</button>
          </div>
          <div className="live" title={isDemo() ? "Starts with sample results. New photos are analysed by our AI inside the browser, not on a server." : ""}>{error ? <><AlertTriangle size={14} color="#f59e0b" /> OFFLINE</> : link.status === "linked" ? <><Smartphone size={14} color="#2dd4bf" /> PHONE LINKED</> : isDemo() ? <><span className="dot" style={{ background: "#e8b96a" }} /> {mine ? `SAMPLE + ${mine} NEW` : "SAMPLE DATA"}</> : <><span className="dot" /> LIVE</>}</div>
        </div>
      </nav>

      {!state ? (
        <div className="wrap" style={{ padding: "120px 0", textAlign: "center" }}>
          <Satellite size={40} className="muted" />
          <p className="muted mono">{error ? "Can't reach the Nawras Watch server." : "Connecting to the drone network…"}</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.main key={tab} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}>
            {tab === "reports" && <Reports state={state} survey={survey} reload={reload} openSite={openSite} connect={() => setLinking(true)} />}
            {tab === "map" && <MapView state={state} survey={survey} reload={reload} focus={focus} setFocus={setFocus} />}
            {tab === "drones" && <Drones state={state} survey={survey} openSite={openSite} />}
          </motion.main>
        </AnimatePresence>
      )}

      {linking && <LinkPhone onClose={() => setLinking(false)} />}
      <div className="toasts">
        <AnimatePresence>
          {toasts.map(({ id, site }) => (
            <motion.div key={id} className={`toast ${site.emergency ? "em" : ""}`} initial={{ opacity: 0, x: 60, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 60 }} onClick={() => openSite(site.id)} style={{ cursor: "pointer" }}>
              <Satellite size={22} color={site.emergency ? "#fca5a5" : "#2dd4bf"} />
              <div>
                <div style={{ fontWeight: 700 }}>{site.emergency ? `🚨 Oil sheen at ${site.id}` : `New drone photo · ${site.id}`}</div>
                <div className="muted" style={{ fontSize: ".85rem" }}>{site.emergency ? "emergency" : `score ${site.score}`} · tap to view on the map</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <footer className="wrap muted mono" style={{ fontSize: ".7rem", letterSpacing: ".1em", padding: "40px 28px 30px", opacity: .7 }}>
        MVP · A PHONE ACTS AS THE DRONE · {isDemo() ? "SAMPLE SITES USE PUBLIC TEST PHOTOS · " : ""}ROUTE SIMULATED ALONG AL MIRFA BEACH · AI MODEL {state?.model ?? ""}
      </footer>
    </>
  );
}
