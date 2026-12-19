<p align="center"><img src="app/assets/banner.png" alt="Nawras Watch" width="100%"></p>

# Nawras Watch

**An AI drone that watches the coast of Al Dhafra.** A drone photographs the shoreline. Our AI finds litter by type and oil sheens, ranks every site by urgency, and tells clean-up teams where to go first. A second flight then compares each site before and after.

> **Judges: start with [JUDGES.md](JUDGES.md).** It has the proof of the working MVP, the data flow, how to run it, and what is real or simulated.
**Try it now:** https://nawras-watch.vercel.app/#/drone. Our AI runs inside your browser, with nothing to install. Scan the QR code on https://nawras-watch.vercel.app to use a real phone as the drone.

Built for the **Tatweer Hackathon 2026, Al Dhafra**.

---

## What it does

| | |
|---|---|
| **Finds litter by type** | Plastic, metal, glass, paper, cloth, e-waste and other, plus **oil sheen** on water (8 classes, YOLO11s). |
| **Ranks by urgency** | Each type has a danger level: oil is always an emergency, metal and e-waste are extra high, plastic and glass high, paper and cloth low. Sites turn red, amber or green. |
| **Alerts teams** | Oil triggers a Telegram alert automatically, and **Send team** triggers one for any other site. The code is built, but no bot is connected yet. |
| **Human review** | A reviewer confirms each site (**Send team** or **False alarm**), so a person stays in the loop. |
| **Compares surveys** | Survey 1 (before) vs Survey 2 (after), compared site by site: cleared, still there, or new. |
| **Notices patterns** | Rule-based insights: hotspot zones, litter that keeps returning, repeated oil, response time. Every line can be traced back to a photo. |
| **Reports** | A short PDF and a detailed PDF (one page per site) for the municipality. |

## Two sides

- **Website** (`/`) for the team and decision makers. It has three tabs: **Reports** (charts, before/after slider, site gallery), **Live map** (3D satellite map with the drone route) and **Drones & insights** (fleet, recommended actions, pattern noticer). It updates by itself every 3 seconds.
- **Drone page** (`/#/drone`), protected by a key. In the prototype, a phone plays the drone. It takes a photo at each site and sends it, and the AI result comes back in seconds.

## How it works

```
phone / drone ──photo──▶  FastAPI server (app/server.py)
                            ├─ detect.py          YOLO11s, 8 classes
                            ├─ scoring.py         urgency score + band
                            ├─ changes.py         before / after compare
                            ├─ insights.py        actions, patterns, fleet
                            ├─ alert.py           Telegram alerts
                            └─ report*.py         PDF reports
                                  │  JSON (/api/state)
website (React + TypeScript, web/) ◀┘   MapLibre + Esri imagery, framer-motion
```

## The AI model (run 4, real results)

These are mAP50 scores on photos the model never saw in training.

| Exam | mAP50 | Precision | Recall |
|---|---|---|---|
| Mixed test set | 0.427 | 0.396 | 0.487 |
| Oil photos | 0.711 | 0.808 | 0.750 |
| E-waste photos | 0.978 | 0.963 | 0.891 |
| Beach photos | 0.480 | 0.528 | 0.465 |
| Crowded mixed litter (TACO) | 0.173 | 0.268 | 0.234 |
| Drone beach photos | 0.672 | 0.727 | 0.600 |

Run 1 scored 0.255 on the same mixed test set. Training notebooks are in `notebooks/` (Google Colab, free GPU).

**Known limits:** crowded scenes with lots of small litter are hard, and some colours confuse it (for example, a green bottle called metal). It was trained on public photos, not on real Al Dhafra drone footage yet.

## Honest about the prototype

- In the demo, a **phone plays the drone**. The **sample GPS points are simulated**: 15 sites along Al Mirfa beach, in `data/flight_log.csv`. New photos use real GPS when the photo or the phone provides it.
- Falcon 2 and Falcon 3 on the Drones tab are **planned drones**, marked as simulated.
- The photos in the demo are **public test photos**, not taken in Al Dhafra. Survey 1 and Survey 2 use different photos, so the comparison shows the tool, not a real clean-up.
- The detections and test scores come from real runs of the model.

## Run it

You need Python 3.12 and Node.js 20.19+ or 22.12+.

```bash
# 1. Python packages
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt

# 2. Settings: copy the example and fill it in (never commit .env)
copy .env.example .env            # macOS/Linux: cp .env.example .env
#   DRONE_KEY=          the key the drone page asks for
#   TELEGRAM_BOT_TOKEN= and TELEGRAM_CHAT_ID=   optional, for alerts

# 3. Build the website
cd web && npm install && npm run build && cd ..

# 4. Start
python -m uvicorn server:app --app-dir app --port 8000
```

Open <http://localhost:8000> for the website and <http://localhost:8000/#/drone> for the drone page. If you leave `DRONE_KEY` empty, the key is `demo-drone`.

To check everything at once, run `python scripts/smoke_test.py` in a second terminal while the server is running.

The model files are in `models/`. The app uses `best_litter_v4.pt` (run 4) and falls back to `best.pt` (run 1).

**Public website (Vercel):** with no server, the website starts with saved sample results from `web/public/demo/` (made by `python scripts/export_demo.py`) and runs the same model in the browser (`web/src/browserAi.ts`). Photos and reviews then stay on that device. On Vercel, set Root Directory to `web`.

**Full app online:** `hosting/` has a Dockerfile for Hugging Face Spaces. Run `python scripts/make_space.py` to collect the files into `hosting/space/`.

## Folders

| Folder | What's inside |
|---|---|
| `app/` | Python server, AI detection, scoring, alerts, reports, brand assets |
| `web/` | The website (React + TypeScript + Vite) |
| `models/` | Trained YOLO weights |
| `data/` | Drone route (simulated GPS) |
| `notebooks/` | Colab training notebooks (runs 1–3) |
| `scripts/` | End-to-end test, demo snapshot, and `dataset/` (how the training data was built) |
| `hosting/` | Docker setup |
| `docs/` | Pictures for JUDGES.md |
| `video/` | Scripts that record the demo video |

## Credits

- Training data: [Unified Coastal Waste Dataset](https://zenodo.org/records/20630252), [TACO](http://tacodataset.org/), AquaTrash, and the Roboflow Universe sets "E-waste detection model" (TRCProject), "beach4" and "Oil Spill detection" (mon), all CC BY 4.0.
- Satellite imagery: Esri World Imagery (Esri, Maxar, Earthstar Geographics).
- Built with Ultralytics YOLO, ONNX Runtime Web, PeerJS, FastAPI, React, MapLibre GL and framer-motion.
