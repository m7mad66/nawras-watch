import { AnimatePresence, motion } from "framer-motion";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, Navigation, Plane, Truck, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Site, State, TYPE_COLOR, hhmm, imgSrc, nice, postReview } from "../api";
import { StatusBadge, TypeChips, levelText } from "../components/ui";

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs"); // map engine helper, served from web/public
const SAT = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const colorOf = (s?: Site) => (!s ? "#64748b" : s.emergency ? "#b91c1c" : s.band === "red" ? "#ef4444" : s.band === "amber" ? "#f59e0b" : "#22c55e");

export default function MapView({ state, survey, reload, focus, setFocus }: {
  state: State; survey: "survey1" | "survey2"; reload: () => void; focus: string | null; setFocus: (id: string | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const drone = useRef<maplibregl.Marker | null>(null);
  const [follow, setFollow] = useState(false);
  const followRef = useRef(false);
  followRef.current = follow;
  const data = state.surveys[survey];
  const byId = useMemo(() => new Map(data.sites.map((s) => [s.id, s])), [data]);
  const sel = focus ? byId.get(focus) : undefined;
  const selPoint = focus ? state.route.find((p) => p.id === focus) : undefined;
  const coords = state.route.map((p) => [p.lon, p.lat] as [number, number]);

  // build the map once
  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: {
        version: 8,
        sources: { sat: { type: "raster", tiles: [SAT], tileSize: 256, maxzoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" } },
        layers: [{ id: "sat", type: "raster", source: "sat", paint: { "raster-saturation": -0.15, "raster-contrast": 0.08 } }],
      },
      center: [53.2, 23.9], zoom: 8.2, pitch: 0, bearing: 0, attributionControl: { compact: true },
    });
    map.current = m;
    (window as unknown as { __cwMap: maplibregl.Map }).__cwMap = m; // for debugging in the browser console
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    m.on("load", () => {
      m.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
      m.addLayer({ id: "route-glow", type: "line", source: "route", paint: { "line-color": "#2dd4bf", "line-width": 14, "line-blur": 10, "line-opacity": 0.45 } });
      m.addLayer({ id: "route-base", type: "line", source: "route", paint: { "line-color": "#e9d8a6", "line-width": 3, "line-opacity": 0.5 } });
      m.addLayer({ id: "route-ants", type: "line", source: "route", paint: { "line-color": "#ffffff", "line-width": 3, "line-dasharray": [0, 4, 3] } });
      // footprint: photo strip ~42 m wide (simulated flight at 30 m)
      m.addSource("strip", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
      m.addLayer({ id: "strip", type: "line", source: "strip", paint: { "line-color": "#e8b96a", "line-opacity": 0.12, "line-width": ["interpolate", ["exponential", 2], ["zoom"], 12, 3, 18, 230] } }, "route-glow");
      m.flyTo({ center: [53.5105, 24.0978], zoom: 15.4, pitch: 58, bearing: -28, duration: 4200, essential: true, curve: 1.6 });
      // marching ants
      const steps = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
      let k = 0;
      const ants = window.setInterval(() => { if (m.getLayer("route-ants")) m.setPaintProperty("route-ants", "line-dasharray", steps[(k = (k + 1) % steps.length)]); }, 70);
      m.once("remove", () => window.clearInterval(ants));
    });
    // drone patrol animation along the route
    const el = document.createElement("div");
    el.className = "drone-marker";
    el.innerHTML = `<div><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2dd4bf" stroke-width="2.5"><path d="M12 2 L15 10 L22 12 L15 14 L12 22 L9 14 L2 12 L9 10 Z"/></svg></div>`;
    drone.current = new maplibregl.Marker({ element: el }).setLngLat(coords[0]).addTo(m);
    let raf = 0; const t0 = performance.now(); const period = 26000;
    const seg = coords.slice(1).map((c, i) => Math.hypot(c[0] - coords[i][0], c[1] - coords[i][1]));
    const total = seg.reduce((a, b) => a + b, 0);
    const tick = (t: number) => {
      const ph = ((t - t0) % period) / period; const back = ph > 0.5; let d = (back ? 1 - ph : ph) * 2 * total; let i = 0;
      while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const f = Math.min(1, d / seg[i]); const a = coords[i], b = coords[i + 1];
      const pos: [number, number] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      drone.current!.setLngLat(pos);
      if (followRef.current) m.easeTo({ center: pos, duration: 0 });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); m.remove(); markers.current.clear(); };
  }, []);

  // site markers follow the live data
  useEffect(() => {
    const m = map.current; if (!m) return;
    state.route.forEach((p) => {
      const s = byId.get(p.id);
      let mk = markers.current.get(p.id);
      if (!mk) {
        // outer element belongs to the map engine (it positions it); we only style the inner dot
        const outer = document.createElement("div");
        const dot = document.createElement("div");
        dot.innerHTML = `<span class="lbl">${p.id}</span>`;
        outer.appendChild(dot);
        outer.addEventListener("click", (e) => { e.stopPropagation(); setFocus(p.id); });
        mk = new maplibregl.Marker({ element: outer }).setLngLat([p.lon, p.lat]).addTo(m);
        markers.current.set(p.id, mk);
      }
      mk.setLngLat(s ? [s.lon, s.lat] : [p.lon, p.lat]);      // a photo with real GPS moves its dot to the real place
      const el = mk.getElement().firstElementChild as HTMLDivElement;
      el.className = `marker ${s ? (s.emergency ? "oil" : s.band) : "none"}`;
      el.style.background = colorOf(s);
      el.style.width = el.style.height = s ? (s.band === "red" ? "24px" : "20px") : "13px";
      el.style.opacity = s ? "1" : "0.75";
    });
  }, [byId]);

  useEffect(() => {
    if (map.current && selPoint) map.current.flyTo({ center: sel ? [sel.lon, sel.lat] : [selPoint.lon, selPoint.lat], zoom: 17.2, pitch: 62, bearing: -20, duration: 1800, offset: [-160, 0] });
  }, [focus]);

  const review = async (status: "team_sent" | "false_alarm" | null) => { if (sel) { await postReview(survey, sel.id, status); reload(); } };
  const overview = () => { setFollow(false); setFocus(null); map.current?.flyTo({ center: [53.5105, 24.0978], zoom: 15.4, pitch: 58, bearing: -28, duration: 2000 }); };

  return (
    <div style={{ position: "relative", height: "calc(100vh - 70px)", minHeight: 560 }}>
      <div ref={box} style={{ position: "absolute", inset: 0 }} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(180deg, rgba(5,13,22,.55) 0%, transparent 22%, transparent 78%, rgba(5,13,22,.6) 100%)" }} />

      {/* top-left: title + legend */}
      <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }} className="card"
        style={{ position: "absolute", left: 20, top: 20, maxWidth: 330, padding: 18 }}>
        <div className="eyebrow">Live map · {survey === "survey1" ? "Survey 1" : "Survey 2"}</div>
        <h2 className="h2" style={{ margin: "10px 0 4px" }}>Al Mirfa shoreline</h2>
        <p className="muted" style={{ fontSize: ".85rem", margin: 0 }}>{data.sites.length} of {state.route.length} sites surveyed · tap a dot to review it</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
          <span className="badge b-oil">Oil</span><span className="badge b-red">Clean up now</span><span className="badge b-amber">Check soon</span>
          <span className="badge b-green">Low</span><span className="badge b-grey">Not yet</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button className={`btn ${follow ? "teal" : ""}`} onClick={() => { setFollow(!follow); setFocus(null); if (!follow) map.current?.easeTo({ zoom: 17, pitch: 65, duration: 1200 }); }}><Plane size={15} /> {follow ? "Following drone" : "Follow drone"}</button>
          <button className="btn" onClick={overview}><Crosshair size={15} /> Overview</button>
        </div>
        <p className="mono muted" style={{ fontSize: ".62rem", letterSpacing: ".1em", margin: "12px 0 0" }}>ROUTE + DRONE PATH SIMULATED · IMAGERY ESRI</p>
      </motion.div>

      {/* site drawer */}
      <AnimatePresence>
        {selPoint && (
          <motion.aside key={selPoint.id} initial={{ x: 420, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 420, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }} className="card"
            style={{ position: "absolute", right: 16, top: 16, bottom: 16, width: "min(400px, calc(100% - 32px))", overflowY: "auto", padding: 0, background: "rgba(8,20,32,.9)" }}>
            <button className="btn" style={{ position: "absolute", right: 12, top: 12, zIndex: 2, padding: 8 }} onClick={() => setFocus(null)}><X size={16} /></button>
            {sel ? <img src={imgSrc(sel.annotated_image)} style={{ width: "100%", display: "block" }} /> : <div style={{ height: 120 }} />}
            <div style={{ padding: 20 }}>
              <div className="eyebrow">{sel?.gps ? "Photo location" : selPoint.spot}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "10px 0" }}>
                <h2 className="h2" style={{ margin: 0 }}>{selPoint.id}</h2><StatusBadge site={sel} />
              </div>
              <p className="mono muted" style={{ fontSize: ".75rem" }}><Navigation size={11} /> {"\u2066"}{(sel ?? selPoint).lat.toFixed(5)}, {(sel ?? selPoint).lon.toFixed(5)}{"\u2069"} {sel?.gps ? `(real GPS from the ${sel.gps})` : "(simulated)"}</p>
              {sel ? (
                <>
                  <p style={{ margin: "6px 0" }}>Score <b>{sel.score}</b> · {sel.reason}</p>
                  <p className="muted" style={{ fontSize: ".85rem", margin: "4px 0 10px" }}>Photo {hhmm(sel.photo_time)} · change since last survey: <b>{sel.change}</b></p>
                  <TypeChips counts={sel.counts} />
                  {sel.detections.length > 0 && (
                    <div style={{ marginTop: 16, display: "grid", gap: 6 }}>
                      <div className="eyebrow" style={{ fontSize: ".62rem" }}>Each item the AI found</div>
                      {sel.detections.map((d, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: ".85rem" }}>
                          <span style={{ width: 8, height: 8, borderRadius: 2, background: TYPE_COLOR[d.type] }} />
                          <span style={{ flex: 1, textTransform: "capitalize" }}>{nice(d.type)}</span>
                          <span className="muted">{levelText(d.type)}</span>
                          <div style={{ width: 70, height: 6, borderRadius: 6, background: "rgba(255,255,255,.08)" }}>
                            <div style={{ width: `${d.conf * 100}%`, height: "100%", borderRadius: 6, background: TYPE_COLOR[d.type] }} />
                          </div>
                          <b className="mono" style={{ width: 38, textAlign: "right" }}>{Math.round(d.conf * 100)}%</b>
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
                    {sel.review ? (
                      <>
                        <span className={`badge ${sel.review.status === "team_sent" ? "b-green" : "b-grey"}`} style={{ flex: 1, justifyContent: "center", padding: 10 }}>
                          {sel.review.status === "team_sent" ? `Team sent ${hhmm(sel.review.at)}` : "False alarm"}
                        </span>
                        <button className="btn" onClick={() => review(null)}><Undo2 size={15} /></button>
                      </>
                    ) : (
                      <>
                        <button className="btn gold" style={{ flex: 1, justifyContent: "center" }} onClick={() => review("team_sent")}><Truck size={16} /> Send team</button>
                        <button className="btn" onClick={() => review("false_alarm")}><X size={16} /> False alarm</button>
                      </>
                    )}
                  </div>
                </>
              ) : <p className="muted">The drone hasn't photographed this point in this survey yet.</p>}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
