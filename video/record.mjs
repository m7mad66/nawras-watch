// Records raw demo footage of Nawras Watch with headless Chrome (no extra installs: Node's built-in WebSocket + Chrome DevTools).
// Usage: node video/record.mjs <oil_photo.jpg>   (the app must be running on http://127.0.0.1:8000)
// Output: video/raw/frames/<scene>/ (jpg frames + meta.json); then run: python video/make_demo.py video/raw/frames demo.mp4
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const OUT = path.join(ROOT, "video", "raw", "frames");
const URL0 = "http://127.0.0.1:8000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OIL = path.resolve(process.argv[2]);
const KEY = (fs.readFileSync(path.join(ROOT, ".env"), "utf8").match(/^DRONE_KEY=(.*)$/m) || [])[1]?.trim() || "demo-drone";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.cb = new Map(); this.on = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.cb.has(m.id)) { const { res, rej } = this.cb.get(m.id); this.cb.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
      else if (m.method) (this.on.get(m.method) || []).forEach((f) => f(m.params));
    };
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.cb.set(id, { res, rej })); }
  listen(m, f) { if (!this.on.has(m)) this.on.set(m, []); this.on.get(m).push(f); }
}

// visible cursor + tap ripple, injected into every page
const CURSOR = `(() => { const add = () => {
  if (document.getElementById('cw-cur')) return;
  const st = document.createElement('style');
  st.textContent = '#cw-cur{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2.5px solid #e8b96a;background:rgba(232,185,106,.18);box-shadow:0 0 18px rgba(232,185,106,.6);z-index:2147483647;pointer-events:none;transition:transform .7s cubic-bezier(.4,0,.2,1)}'
   + '.cw-rip{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #e8b96a;z-index:2147483647;pointer-events:none;animation:cwr .6s ease-out forwards}'
   + '@keyframes cwr{to{transform:scale(3.2);opacity:0}}';
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id = 'cw-cur'; c.style.transform = 'translate(' + innerWidth * .62 + 'px,' + innerHeight * .55 + 'px)';
  if (window.__cwTouch) c.style.display = 'none';
  document.body.appendChild(c);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add(); })()`;

async function launch(port, w, h, mobile) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "cwrec-"));
  const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${w},${h}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
  let t;
  for (let i = 0; i < 50 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  const c = new CDP(ws);
  await c.send("Page.enable"); await c.send("Runtime.enable"); await c.send("DOM.enable");
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await c.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cwTouch = true;" });
  await c.send("Page.addScriptToEvaluateOnNewDocument", { source: CURSOR });
  const b = { c, proc, w, h, rec: null };
  c.listen("Page.screencastFrame", (p) => {
    c.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
    if (!b.rec) return;
    const f = `${String(b.rec.frames.length).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(b.rec.dir, f), Buffer.from(p.data, "base64"));
    b.rec.frames.push({ f, t: p.metadata.timestamp });
  });
  return b;
}

const ev = (b, expression) => b.c.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }).then((r) => r.result.value);
async function go(b, url) { await b.c.send("Page.navigate", { url }); await sleep(2500); await ev(b, CURSOR); }
async function start(b, name) {
  const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  b.rec = { name, dir, frames: [], t0: Date.now() / 1000 };
  await b.c.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1, maxWidth: b.w * 2, maxHeight: b.h * 2 });
  await ev(b, "window.scrollBy(0,1);window.scrollBy(0,-1)"); // force a first frame
}
async function stop(b) {
  const r = b.rec; await sleep(300); await b.c.send("Page.stopScreencast"); b.rec = null;
  fs.writeFileSync(path.join(r.dir, "meta.json"), JSON.stringify({ t0: r.t0, t1: Date.now() / 1000, frames: r.frames }));
  console.log(`  ${r.name}: ${r.frames.length} frames, ${(Date.now() / 1000 - r.t0).toFixed(1)} s`);
}
const findBtn = (t) => `[...document.querySelectorAll('button,a')].find(b => b.textContent.trim().includes(${JSON.stringify(t)}))`;
async function centre(b, findExpr) {
  return ev(b, `(() => { const el = ${findExpr}; if (!el) return null; el.scrollIntoView({block:'nearest'}); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
}
async function cursorTo(b, x, y) { await ev(b, `(() => { const c = document.getElementById('cw-cur'); if (c) c.style.transform = 'translate(${x}px,${y}px)'; })()`); await sleep(800); }
async function click(b, findExpr, label) {
  const p = await centre(b, findExpr); if (!p) throw new Error("not found: " + label);
  const [x, y] = p; await cursorTo(b, x, y);
  await ev(b, `(() => { const r = document.createElement('div'); r.className = 'cw-rip'; r.style.left = '${x}px'; r.style.top = '${y}px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); })()`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await b.c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  await sleep(350);
}
async function drag(b, x1, y, x2, ms) {
  await cursorTo(b, x1, y);
  await b.c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y, button: "left", buttons: 1, clickCount: 1 });
  const n = Math.round(ms / 16);
  for (let i = 1; i <= n; i++) {
    const k = i / n, e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, x = x1 + (x2 - x1) * e;
    await b.c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 });
    await ev(b, `document.getElementById('cw-cur').style.cssText += ';transition:none;transform:translate(${x}px,${y}px)'`);
    await sleep(16);
  }
  await b.c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y, button: "left", buttons: 0, clickCount: 1 });
  await ev(b, `document.getElementById('cw-cur').style.transition = 'transform .7s cubic-bezier(.4,0,.2,1)'`);
}
// smooth scroll so an element's top lands near the top of the screen
async function scrollTo(b, findExpr, ms = 1800, offset = 90) {
  await ev(b, `new Promise(res => { const el = ${findExpr}; const y0 = scrollY, y1 = el ? y0 + el.getBoundingClientRect().top - ${offset} : y0; const t0 = performance.now();
    const step = t => { const k = Math.min(1, (t - t0) / ${ms}), e = k < .5 ? 4*k*k*k : 1 - (-2*k+2)**3/2; scrollTo(0, y0 + (y1 - y0) * e); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); })`);
}
const byText = (sel, t) => `[...document.querySelectorAll('${sel}')].find(e => e.textContent.trim().includes(${JSON.stringify(t)}))`;
const marker = (id) => `[...document.querySelectorAll('.marker')].find(e => e.textContent === '${id}')`;

// ---------------------------------------------------------------- scenes
const lap = await launch(9333, 1920, 1080, false);
const phone = await launch(9334, 390, 844, true);
console.log("browsers ready");

// optional second argument: which scenes to record, e.g. "02,04" (default: all)
const want = (n) => !process.argv[3] || process.argv[3].includes(n);

if (want("01")) {
// 01: Reports tab
await go(lap, URL0 + "/");
await start(lap, "01_reports");
await sleep(6500);                                                 // hero + radar
await scrollTo(lap, byText(".eyebrow", "What the AI found"), 2200, 330); await sleep(4500);   // KPI count-up + charts
await scrollTo(lap, byText("h2", "Before and after"), 2000); await sleep(1500);
{ const p = await centre(lap, `[...document.querySelectorAll('div')].find(d => d.style.cursor === 'ew-resize')`);
  const r = await ev(lap, `(() => { const r = [...document.querySelectorAll('div')].find(d => d.style.cursor === 'ew-resize').getBoundingClientRect(); return [r.left, r.right]; })()`);
  await drag(lap, p[0], p[1], r[0] + (r[1] - r[0]) * .1, 1600); await sleep(600);
  await drag(lap, r[0] + (r[1] - r[0]) * .1, p[1], r[0] + (r[1] - r[0]) * .9, 2200); await sleep(600);
  await drag(lap, r[0] + (r[1] - r[0]) * .9, p[1], p[0], 1200); await sleep(1500); }
await scrollTo(lap, byText("h2", "Every site the drone sent"), 2200); await sleep(3500);
await scrollTo(lap, `document.querySelector('footer') || document.body.lastElementChild`, 3000, 700); await sleep(2500);
await stop(lap);
}

if (want("02")) {
// 02: Live map (fly-in, oil site, send team, follow drone)
await go(lap, URL0 + "/");
await start(lap, "02_map");
await sleep(1200);
await click(lap, findBtn("Live map"), "Live map");
await sleep(9000);                                                 // fly-in + tiles
await click(lap, marker("S03"), "S03"); await sleep(5500);         // oil drawer
await click(lap, findBtn("Send team"), "Send team"); await sleep(3500);
await click(lap, `[...document.querySelectorAll('button')].find(b => b.style.right === '12px' && b.style.top === '12px')`, "close"); await sleep(1500);
await click(lap, findBtn("Follow drone"), "Follow"); await sleep(9000);
await click(lap, findBtn("Overview"), "Overview"); await sleep(4500);
await stop(lap);
}

if (want("03")) {
// 03: Drones & insights
await go(lap, URL0 + "/");
await click(lap, findBtn("Drones & insights"), "Drones"); await sleep(1000);
await start(lap, "03_drones");
await ev(lap, "scrollTo(0,0)"); await sleep(5500);
await scrollTo(lap, byText("h2", "What to do, in order"), 2400); await sleep(5000);
await scrollTo(lap, byText(".eyebrow", "Items by beach zone"), 2600, 500); await sleep(4000);
await stop(lap);
}

if (want("04")) {
// 04: the live moment, both screens at once. Website on the map; phone sends an oil photo.
await go(lap, URL0 + "/");
await click(lap, findBtn("Live map"), "Live map"); await sleep(9000);
await go(phone, URL0 + "/#/drone");
await start(lap, "04_live_website"); await start(phone, "04_live_phone");
await sleep(2500);
await click(phone, `document.querySelector('input[type=password]')`, "key");
for (const ch of KEY) { await phone.c.send("Input.insertText", { text: ch }); await sleep(70); }
await sleep(500);
await click(phone, findBtn("Connect"), "Connect"); await sleep(3500);
{ // tap the camera button; the "file picker" it opens is answered with the test photo (like choosing a photo on the phone)
  await phone.c.send("Page.setInterceptFileChooserDialog", { enabled: true });
  const chosen = new Promise((res) => phone.c.listen("Page.fileChooserOpened", res));
  await click(phone, `document.querySelector('input[type=file]').nextElementSibling.querySelector('button') || document.querySelector('input[type=file]').nextElementSibling`, "shutter");
  const fc = await Promise.race([chosen, sleep(4000).then(() => null)]);
  if (fc) await phone.c.send("DOM.setFileInputFiles", { backendNodeId: fc.backendNodeId, files: [OIL] });
  else { const doc = await phone.c.send("DOM.getDocument", { depth: -1 }); const q = await phone.c.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "input[type=file]" });
         await phone.c.send("DOM.setFileInputFiles", { nodeId: q.nodeId, files: [OIL] }); } }
await sleep(3000);
await click(phone, findBtn("Send to Nawras Watch"), "Send"); await sleep(9000);   // scan, result, red flash; website toast
const sent = await ev(lap, `!!document.querySelector('.toast')`);
await sleep(1500);
await stop(phone);
await click(lap, `[...document.querySelectorAll('.marker.oil')].pop()`, "new oil site"); await sleep(6000);
await stop(lap);
console.log("website showed the toast:", sent);
}

lap.proc.kill(); phone.proc.kill();
console.log("done");
process.exit(0);
