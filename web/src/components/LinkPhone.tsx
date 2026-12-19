import { motion } from "framer-motion";
import { Smartphone, X } from "lucide-react";
import qrcode from "qrcode-generator";
import { useEffect, useState } from "react";
import { startHost, useLink } from "../link";

const svg = (text: string) => { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); };

/** Shows a QR code. The phone that scans it becomes the drone for this website. */
export default function LinkPhone({ onClose }: { onClose: () => void }) {
  const { status } = useLink();
  const [url, setUrl] = useState(""), [err, setErr] = useState("");
  useEffect(() => { startHost().then(setUrl, (e) => setErr(e.message)); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label="Connect a phone" onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(2,8,14,.78)", display: "grid", placeItems: "center", padding: 20, overflowY: "auto" }}>
      <motion.div className="card glow" onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        style={{ width: "min(430px,100%)", padding: 26, textAlign: "center", background: "#0a1826", position: "relative" }}>
        <button className="btn" aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 14, top: 14, padding: 8 }}><X size={16} /></button>
        <div className="eyebrow" style={{ justifyContent: "center" }}>Connect a phone</div>
        <h2 className="h2" style={{ margin: "12px 0" }}>{status === "linked" ? "Phone connected" : "Scan to fly the drone"}</h2>
        {err ? <p style={{ color: "#fca5a5" }}>{err}</p> : status === "linked" ? (
          <>
            <Smartphone size={64} color="#2dd4bf" style={{ margin: "18px auto" }} />
            <p className="muted">Take a photo on the phone. It appears here as soon as the AI has checked it.</p>
            <button className="btn gold" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} onClick={onClose}>Watch the website</button>
          </>
        ) : (
          <>
            <div style={{ background: "#fff", borderRadius: 16, width: 240, height: 240, margin: "0 auto", overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: url && svg(url) }} />
            <p className="muted" style={{ fontSize: ".9rem" }}>{url ? "Open your phone's camera and point it at the code. Keep this page open." : "Getting a code…"}</p>
            {url && <button className="btn" style={{ fontSize: ".82rem" }} onClick={(e) => { navigator.clipboard.writeText(url); (e.target as HTMLElement).textContent = "Link copied"; }}>Copy the link instead</button>}
          </>
        )}
        <p className="muted" style={{ fontSize: ".75rem", marginBottom: 0 }}>The AI runs on the phone. The photo goes straight from the phone to this browser.</p>
      </motion.div>
    </div>
  );
}
