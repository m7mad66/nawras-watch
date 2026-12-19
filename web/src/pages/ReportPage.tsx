// Survey report made in the browser from the current results, including photos just taken. Print it or save it as a PDF.
import { Printer } from "lucide-react";
import { LitterType, Site, bandText, hhmm, imgSrc, isDemo, items, nice, totals, useLiveState } from "../api";
import { levelText } from "../components/ui";
import { isArabic } from "../i18n";

const tag = (s: Site) => (s.emergency ? "EMERGENCY: OIL" : bandText[s.band]);
const color = (s: Site) => (s.emergency ? "#991b1b" : s.band === "red" ? "#dc2626" : s.band === "amber" ? "#b45309" : "#15803d");
const found = (s: Site) => Object.entries(s.counts).filter(([, n]) => n).map(([t, n]) => `${n} ${nice(t)}`).join(", ") || "nothing";
const decision = (s: Site) => (s.review ? (s.review.status === "team_sent" ? `Team sent ${hhmm(s.review.at)}` : "False alarm") : "Waiting for review");

export default function ReportPage() {
  const { state } = useLiveState(60000);
  const survey = location.hash.includes("survey2") ? "survey2" : "survey1";
  if (!state) return <p style={{ padding: 40 }}>Preparing the report…</p>;
  const sites = [...state.surveys[survey].sites].sort((a, b) => Number(b.emergency) - Number(a.emergency) || b.score - a.score);
  const t = totals(sites), types = (Object.keys(t) as LitterType[]).filter((k) => t[k]), real = sites.filter((s) => s.gps).length;
  const kpi: [string, number][] = [["sites surveyed", sites.length], ["items found", sites.reduce((a, s) => a + items(s), 0)], ["red sites", sites.filter((s) => s.band === "red").length], ["oil emergencies", sites.filter((s) => s.emergency).length]];
  return (
    <div className="report">
      <style>{`
        body { background: #e5e9ed !important; }
        .report { background: #fff; color: #16202b; max-width: 820px; margin: 24px auto; padding: 36px 40px; font: 14px/1.5 Inter, system-ui, sans-serif; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .report h1, .report h2 { font-family: Sora, Inter, sans-serif; margin: 0; } .report h2 { font-size: 18px; margin: 28px 0 10px; color: #0b4f6c; }
        .report table { width: 100%; border-collapse: collapse; font-size: 13px; } .report th { text-align: start; background: #0b4f6c; color: #fff; padding: 7px 9px; }
        .report td { padding: 7px 9px; border-bottom: 1px solid #dde3e8; vertical-align: top; } .report tr { break-inside: avoid; }
        .report .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 18px; } .report .kpis div { background: #f3f6f8; border-radius: 10px; padding: 12px; } .report .kpis b { display: block; font: 800 26px Sora, sans-serif; }
        .report .site { display: grid; grid-template-columns: 300px 1fr; gap: 18px; padding: 16px 0; border-bottom: 1px solid #dde3e8; break-inside: avoid; } .report .site img { width: 300px; height: 210px; object-fit: contain; background: #f3f6f8; border-radius: 8px; }
        .report .bar { display: flex; gap: 10px; justify-content: flex-end; } .report .bar a, .report .bar button { border: 1px solid #b8c4ce; background: #fff; color: #16202b; border-radius: 10px; padding: 9px 14px; font: 600 14px Inter, sans-serif; text-decoration: none; display: inline-flex; gap: 8px; align-items: center; cursor: pointer; } .report .bar button { background: #0b4f6c; color: #fff; }
        @media (max-width: 640px) { .report { padding: 20px; margin: 0; } .report .kpis { grid-template-columns: 1fr 1fr; } .report .site { grid-template-columns: 1fr; } .report .site img { width: 100%; } .report .wide { display: none; } }
        @media print { body { background: #fff !important; } .report { margin: 0; padding: 0; max-width: none; } .report .bar { display: none; } @page { size: A4; margin: 14mm; } }`}</style>
      <div className="bar"><a href="#/">Back to the website</a><button onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></div>
      <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 8 }}>
        <img src="/brand/icon.png" width={52} height={52} alt="" style={{ borderRadius: 12 }} />
        <div><h1 style={{ fontSize: 24 }}>Coastal survey report: {survey === "survey1" ? "Survey 1" : "Survey 2"}</h1><div>Nawras Watch · made {new Date().toLocaleString(isArabic() ? "ar-AE-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</div></div>
      </div>
      <div className="kpis">{kpi.map(([l, n]) => <div key={l}><b>{n}</b>{l}</div>)}</div>

      <h2>Sites in order of urgency</h2>
      <table><thead><tr><th>Site</th><th>Status</th><th>Score</th><th>Found</th><th>Decision</th></tr></thead>
        <tbody>{sites.map((s) => <tr key={s.id}><td><b>{s.id}</b></td><td style={{ color: color(s), fontWeight: 700 }}>{tag(s)}</td><td>{s.emergency ? "-" : s.score}</td><td>{found(s)}</td><td>{decision(s)}</td></tr>)}</tbody></table>

      <h2>Items by type</h2>
      <table><thead><tr><th>Type</th><th>Items</th><th>Urgency</th></tr></thead><tbody>{types.map((k) => <tr key={k}><td style={{ textTransform: "capitalize" }}>{nice(k)}</td><td>{t[k]}</td><td>{levelText(k)}</td></tr>)}</tbody></table>

      <h2>Each site</h2>
      {sites.map((s) => (
        <div className="site" key={s.id}>
          <img src={imgSrc(s.annotated_image)} alt={`Photo of ${s.id} with the items the AI found`} />
          <div>
            <b style={{ fontSize: 18 }}>{s.id}</b> <b style={{ color: color(s) }}>{tag(s)}</b>
            <div>Found: {found(s)}{s.emergency ? "" : ` (score ${s.score})`}</div>
            <div>Position: {"\u2066"}{s.lat.toFixed(5)}, {s.lon.toFixed(5)}{"\u2069"} ({s.gps ? `real GPS from the ${s.gps}` : "simulated"})</div>
            <div>Photo: {"\u2066"}{s.photo_time?.replace("T", " ")}{"\u2069"}</div>
            {s.detections.length > 0 && <div>Confidence: {s.detections.map((d) => `${nice(d.type)} ${Math.round(d.conf * 100)}%`).slice(0, 12).join(", ")}{s.detections.length > 12 ? "…" : ""}</div>}
            <div>Decision: <b>{decision(s)}</b></div>
          </div>
        </div>
      ))}
      <h2>How to read this report</h2>
      <p>The AI (YOLO11s, trained on about 7,400 public photos and crops) marks items it is at least 25% sure about. It can miss small items in crowded scenes, so a person checks each site. {real ? `${real} of ${sites.length} sites have real GPS; the others use simulated points.` : "The GPS points are simulated."}
        {isDemo() && " Sites that you did not photograph yourself are sample results from public test photos."}</p>
    </div>
  );
}
