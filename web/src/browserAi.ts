// Runs our trained model inside the visitor's browser (ONNX Runtime Web), so the public website needs no AI server.
// Same model (run 4), same settings as app/detect.py: 640 px, confidence 0.25, overlap (IoU) 0.7.
import type { InferenceSession } from "onnxruntime-web/wasm";
import type { Detection, LitterType } from "./api";

const CLASSES: LitterType[] = ["plastic", "metal", "glass", "paper", "cloth", "e_waste", "other", "oil_sheen"];
const COLOURS: Record<LitterType, string> = {
  plastic: "#1e90ff", metal: "#ffd000", glass: "#00d68f", paper: "#f5f5f5", cloth: "#ff4fd8", e_waste: "#ff3b3b", other: "#ff9100", oil_sheen: "#ff0000",
};
const SIZE = 640, CONF = 0.25, IOU = 0.7;

const MODEL = "/model/nawras_v4_fp16.onnx", MODEL_BYTES = 19_100_000;

let progress = 0;
/** 0 to 1: how much of the AI model is downloaded and ready. */
export const modelProgress = () => progress;

async function download(url: string) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error("The AI model could not be downloaded. Check the connection and try again.");
  const size = Number(r.headers.get("content-length")) || MODEL_BYTES, parts: Uint8Array[] = [], rd = r.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); got += value.length; progress = Math.min(0.95, (got / size) * 0.95);
  }
  const all = new Uint8Array(got); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

let loading: Promise<{ ort: typeof import("onnxruntime-web/wasm"); session: InferenceSession }> | null = null;
export function loadModel() {
  loading ??= (async () => {
    const [ort, model] = await Promise.all([import("onnxruntime-web/wasm"), download(MODEL)]);
    ort.env.wasm.numThreads = 1;                 // more threads need special server headers
    const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
    progress = 1;
    return { ort, session };
  })().catch((e) => { loading = null; progress = 0; throw e; });
  return loading;
}

const iou = (a: number[], b: number[]) => {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const i = w * h;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i || 1);
};

/** Find litter and oil in one photo. Also returns a copy of the photo with the boxes drawn on it. */
export async function detectInBrowser(photo: Blob): Promise<{ detections: Detection[]; annotated: string }> {
  const [{ ort, session }, bmp] = await Promise.all([loadModel(), createImageBitmap(photo)]);
  // letterbox: fit into 640 x 640 and pad with grey, exactly like the training code
  const k = Math.min(SIZE / bmp.width, SIZE / bmp.height), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const px = Math.round((SIZE - w) / 2 - 0.1), py = Math.round((SIZE - h) / 2 - 0.1);
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "rgb(114,114,114)"; g.fillRect(0, 0, SIZE, SIZE); g.drawImage(bmp, px, py, w, h);
  const rgba = g.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE, x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { x[i] = rgba[i * 4] / 255; x[n + i] = rgba[i * 4 + 1] / 255; x[2 * n + i] = rgba[i * 4 + 2] / 255; }

  const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, SIZE, SIZE]) }))[session.outputNames[0]];
  const d = out.data as Float32Array, boxes = out.dims[2];        // [1, 4 + 8 classes, boxes]
  const found: { cls: number; conf: number; box: number[] }[] = [];
  for (let i = 0; i < boxes; i++) {
    let cls = 0, conf = 0;
    for (let j = 0; j < CLASSES.length; j++) { const v = d[(4 + j) * boxes + i]; if (v > conf) { conf = v; cls = j; } }
    if (conf <= CONF) continue;
    const cx = d[i], cy = d[boxes + i], bw = d[2 * boxes + i], bh = d[3 * boxes + i];
    found.push({ cls, conf, box: [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2] });
  }
  // keep the surest box when several boxes of one type cover the same item
  found.sort((a, b) => b.conf - a.conf);
  const keep: typeof found = [];
  for (const f of found) if (!keep.some((q) => q.cls === f.cls && iou(q.box, f.box) > IOU)) keep.push(f);
  const clamp = (v: number, hi: number) => Math.round(Math.min(hi, Math.max(0, v)) * 10) / 10;
  const detections: Detection[] = keep.map((f) => ({
    type: CLASSES[f.cls], conf: Math.round(f.conf * 1000) / 1000,
    box: [clamp((f.box[0] - px) / k, bmp.width), clamp((f.box[1] - py) / k, bmp.height), clamp((f.box[2] - px) / k, bmp.width), clamp((f.box[3] - py) / k, bmp.height)],
  }));
  return { detections, annotated: draw(bmp, detections) };
}

function draw(bmp: ImageBitmap, dets: Detection[]) {
  const s = Math.min(1, 720 / Math.max(bmp.width, bmp.height));    // small enough to keep in browser storage
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const g = c.getContext("2d")!; g.drawImage(bmp, 0, 0, c.width, c.height);
  const fs = Math.max(12, Math.round(c.width / 45)); g.font = `${fs}px Arial, sans-serif`; g.lineWidth = Math.max(2, c.width / 250); g.textBaseline = "top";
  for (const { type, conf, box } of dets) {
    const [x1, y1, x2, y2] = box.map((v) => v * s), label = `${type.replace("_", " ")} ${Math.round(conf * 100)}%`, y = Math.max(0, y1 - fs - 4);
    g.strokeStyle = g.fillStyle = COLOURS[type]; g.strokeRect(x1, y1, x2 - x1, y2 - y1);
    g.fillRect(x1, y, g.measureText(label).width + 6, fs + 4);
    g.fillStyle = type === "oil_sheen" ? "#fff" : "#000"; g.fillText(label, x1 + 3, y + 2);
  }
  return c.toDataURL("image/jpeg", 0.72);
}
