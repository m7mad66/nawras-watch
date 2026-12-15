import { animate, motion, useInView, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef } from "react";
import { Band, LEVEL, LitterType, Site, TYPE_COLOR, bandText, nice } from "../api";

/** Number that counts up when it scrolls into view. */
export function CountUp({ to, decimals = 0, suffix = "" }: { to: number; decimals?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: false });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, to, { duration: 1.4, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [to, inView]);
  return <motion.span ref={ref}>{text}</motion.span>;
}

export function StatusBadge({ site }: { site?: Site }) {
  if (!site) return <span className="badge b-grey">not surveyed</span>;
  if (site.emergency) return <span className="badge b-oil">● EMERGENCY · OIL</span>;
  const cls: Record<Band, string> = { red: "b-red", amber: "b-amber", green: "b-green" };
  return <span className={`badge ${cls[site.band]}`}>{bandText[site.band]}</span>;
}

export function TypeChips({ counts }: { counts: Record<string, number> }) {
  const order: LitterType[] = ["oil_sheen", "e_waste", "metal", "plastic", "glass", "other", "paper", "cloth"];
  const list = order.filter((t) => counts[t]);
  if (!list.length) return <span className="muted" style={{ fontSize: ".85rem" }}>nothing found</span>;
  return (
    <span>
      {list.map((t) => (
        <span key={t} className="chip" style={{ color: TYPE_COLOR[t], background: TYPE_COLOR[t] + "1f", borderColor: TYPE_COLOR[t] + "55" }}>
          {counts[t]} × {nice(t)}
        </span>
      ))}
    </span>
  );
}

export const levelText = (t: LitterType) => nice(LEVEL[t]);

/** Fade/slide in as it appears. */
export function Reveal({ children, delay = 0, y = 24 }: { children: React.ReactNode; delay?: number; y?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}

/** Twinkling stars behind the page. */
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const ctx = c.getContext("2d")!;
    let raf = 0; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const stars = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.2, p: Math.random() * 6.28, s: 0.4 + Math.random() }));
    const size = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; };
    size(); addEventListener("resize", size);
    const draw = (t: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const s of stars) {
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.p + (t / 1000) * s.s));
        ctx.fillStyle = `rgba(233,216,166,${a})`;
        ctx.beginPath(); ctx.arc(s.x * c.width, s.y * c.height, s.r * dpr, 0, 6.283); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", size); };
  }, []);
  return <div className="sky"><canvas ref={ref} /></div>;
}
