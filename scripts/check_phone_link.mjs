// Full test of the public website with two separate browsers: a "laptop" and a "phone" (headless Chrome, no extra installs).
// Laptop shows the QR link -> phone opens it -> photo with real GPS is analysed on the phone -> laptop shows it ->
// phone goes offline, takes another photo -> signal returns -> the photo arrives on its own.
// Usage: node scripts/check_phone_link.mjs [https://nawras-watch.vercel.app] [folder for screenshots]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const URL0 = (process.argv[2] || "https://nawras-watch.vercel.app").replace(/\/$/, ""), SHOTS = process.argv[3];
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OIL = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "../web/public/outputs/survey1/S03.jpg");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on("exit", () => procs.forEach((p) => p.kill()));
const check = (name, ok, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`); if (!ok) { procs.forEach((p) => p.kill()); process.exit(1); } };

/** Copy of a JPEG with a GPS position written into it, like a drone does (minimal EXIF block). */
function withGps(file, lat, lon) {
  const jpg = fs.readFileSync(file), t = Buffer.alloc(26 + 2 + 4 * 12 + 4 + 48), dms = (v) => { const d = Math.floor(v), m = Math.floor((v - d) * 60); return [[d, 1], [m, 1], [Math.round(((v - d) * 60 - m) * 60 * 10000), 10000]]; };
  t.write("MM\0*", 0, "latin1"); t.writeUInt32BE(8, 4); t.writeUInt16BE(1, 8);                       // TIFF header, one entry
  t.writeUInt16BE(0x8825, 10); t.writeUInt16BE(4, 12); t.writeUInt32BE(1, 14); t.writeUInt32BE(26, 18);   // pointer to the GPS block
  t.writeUInt16BE(4, 26); const data = 26 + 2 + 48 + 4;
  const tag = (i, id, type, n, put) => { const o = 28 + i * 12; t.writeUInt16BE(id, o); t.writeUInt16BE(type, o + 2); t.writeUInt32BE(n, o + 4); put(o + 8); };
  tag(0, 1, 2, 2, (o) => t.write("N", o)); tag(1, 2, 5, 3, (o) => t.writeUInt32BE(data, o)); tag(2, 3, 2, 2, (o) => t.write("E", o)); tag(3, 4, 5, 3, (o) => t.writeUInt32BE(data + 24, o));
  [...dms(lat), ...dms(lon)].forEach(([a, b], i) => { t.writeUInt32BE(a, data + i * 8); t.writeUInt32BE(b, data + i * 8 + 4); });
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t]), head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nwgps-")), "gps.jpg");
  fs.writeFileSync(out, Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)])); return out;
}

async function browser(port, w, h, mobile) {
  procs.push(spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "nwlink-"))}`, `--window-size=${w},${h}`, "--no-first-run", "--hide-scrollbars", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" }));
  let t; for (let i = 0; i < 50 && !t; i++) { await sleep(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const cb = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (cb.has(m.id)) { cb.get(m.id)(m); cb.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { cb.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
  const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value; };
  const until = async (expr, s = 20) => { for (let i = 0; i < s * 4; i++) { const v = await ev(expr).catch(() => null); if (v) return v; await sleep(250); } return null; };
  const click = (text) => ev(`[...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(text)})).click()`);
  const pick = async (file) => { const d = await send("DOM.getDocument"), q = await send("DOM.querySelector", { nodeId: d.result.root.nodeId, selector: "input[type=file]" }); await send("DOM.setFileInputFiles", { nodeId: q.result.nodeId, files: [file] }); };
  const shot = async (name) => { if (!SHOTS) return; const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 85 }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.result.data, "base64")); };
  return { send, ev, until, click, pick, shot, go: (url) => send("Page.navigate", { url }) };
}
const has = (t) => `document.body.innerText.toUpperCase().includes(${JSON.stringify(t.toUpperCase())})`;

const laptop = await browser(9351, 1280, 800, false), phone = await browser(9352, 390, 844, true);
await laptop.go(URL0 + "/"); await laptop.until(has("Connect a phone")); await laptop.click("Connect a phone");
check("website shows a QR code", await laptop.until("document.querySelector('[role=dialog] svg path') && sessionStorage.getItem('nw-link')"));
await laptop.shot("1_qr.jpg");
const id = await laptop.ev("sessionStorage.getItem('nw-link')");
await phone.go(`${URL0}/#/drone?link=${id}`);
check("phone opens the drone page without typing a key", await phone.until(has("SITES SENT")));
check("phone and website are linked", (await phone.until(has("LINKED TO THE WEBSITE"), 25)) && (await laptop.until(has("Phone connected"))));
await laptop.click("Watch the website");
await phone.pick(withGps(OIL, 24.0972, 53.5093));
check("real GPS is read from the photo file", await phone.until(has("Real GPS from the photo: 24.0972")));
await phone.click("Send to Nawras Watch");
check("AI on the phone finds the oil", await phone.until(has("EMERGENCY"), 120));
check("website raises the alarm", await laptop.until(has("Oil sheen at S14"), 20)); await laptop.shot("2_alarm.jpg"); await phone.shot("2_phone.jpg");
const got = JSON.parse(await laptop.ev("JSON.stringify(Object.values(JSON.parse(localStorage['nw-demo-photos']).survey1)[0])"));
check("website stored the real position", got.gps === "photo" && Math.abs(got.lat - 24.0972) < 1e-4 && got.location_simulated === false, `${got.lat.toFixed(5)}, ${got.lon.toFixed(5)}`);
check("phone can work offline", await phone.until(has("works with no signal"), 60));
await phone.send("Network.enable"); await phone.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await phone.go("about:blank"); await sleep(400); await phone.go(`${URL0}/#/drone?link=${id}`);
check("drone page opens with no internet", await phone.until(has("SITES SENT"), 20));
await phone.pick(OIL); await phone.until(has("Send to Nawras Watch")); await phone.click("Send to Nawras Watch");
check("AI works with no internet, photo waits on the phone", await phone.until(has("It will be sent when the link is back"), 60)); await phone.shot("3_offline.jpg");
check("website has not received it yet", !(await laptop.ev("JSON.parse(localStorage['nw-demo-photos']).survey1.S15")));
await phone.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
check("photo arrives by itself when the signal returns", await laptop.until("JSON.parse(localStorage['nw-demo-photos']).survey1.S15 && true", 45));
await laptop.go(`${URL0}/#/report?survey1`); check("report includes the new photos", await laptop.until(has("real GPS from the photo"))); await laptop.shot("4_report.jpg");
console.log("All checks passed."); procs.forEach((p) => p.kill()); process.exit(0);
