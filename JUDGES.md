# Nawras Watch: proof of the working MVP

**Track 2: Community · Al Dhafra · Tatweer Hackathon 2026**

Nawras Watch finds litter and oil on the beach from drone photos, decides which site is most urgent, and tells a clean-up team where to go first. This page shows what works, how it works, and what is real.

| See it | Link |
|---|---|
| **Demo video** (recorded from the running app) | https://nawras-watch.vercel.app/video/nawras_watch_demo.mp4 |
| **Website** (saved results, nothing to install) | https://nawras-watch.vercel.app |
| **Run the AI yourself** | [Technical notes](#3-technical-notes) |

---

## 1. The system working

We built no custom hardware. **A phone plays the drone**: it opens a key-protected page, takes a photo at each site and sends it to the AI server on a laptop.

**A photo is sent from the drone page, and the website reacts.** Both windows were recorded at the same moment, with the real model running. The drone page here is a phone-sized browser window, and the photo is an oil picture from our test set.

![The drone page sends an oil photo and the website shows the emergency](docs/live_moment.jpg)

**What the model finds.** These are real outputs on photos it never trained on.

| Oil sheen, 94% confidence | Litter by type on a beach |
|---|---|
| ![Oil sheen detected](web/public/outputs/survey1/S03_boxes.jpg) | ![Beach litter detected by type](web/public/outputs/survey1/S05_boxes.jpg) |

**The map the reviewer uses.**

![Satellite map with sites coloured by urgency](docs/map.jpg)

## 2. How it works

```mermaid
flowchart LR
    P["Phone as drone<br/>/#/drone + key"] -->|"photo, site, survey"| S["FastAPI server<br/>server.py"]
    S --> D["detect.py<br/>YOLO11s, 8 classes"]
    D -->|"boxes, types, confidence"| U["scoring.py<br/>urgency score"]
    U -->|"oil = emergency"| T["alert.py<br/>Telegram"]
    U --> J[("outputs/surveyN/<br/>sites.json + photos")]
    J --> C["changes.py<br/>Survey 1 vs 2"]
    J --> I["insights.py<br/>actions, patterns"]
    J --> R["report*.py<br/>PDF reports"]
    C --> A["/api/state"]
    I --> A
    A -->|"every 3 seconds"| W["Website<br/>React + TypeScript"]
    H["Human reviewer"] -->|"Send team / False alarm"| W
    W -->|"/api/review"| J
```

**How the data is structured.** Each survey is one `sites.json` file. Each site in it looks like this (shortened):

```json
{
  "id": "S03",
  "lat": 24.100007, "lon": 53.503555, "location_simulated": true,
  "detections": [{"type": "oil_sheen", "conf": 0.94, "box": ["x1", "y1", "x2", "y2"]}],
  "counts": {"plastic": 0, "metal": 0, "oil_sheen": 1},
  "score": 0, "band": "red", "emergency": true,
  "reason": "EMERGENCY: oil sheen found",
  "review": {"status": "team_sent", "at": "2026-12-15T17:21:04"}
}
```

## 3. Technical notes

**How the code works**

1. [`app/server.py`](app/server.py) checks the drone key and receives the photo.
2. [`app/detect.py`](app/detect.py) runs our trained model and returns a type, a confidence and a box for each item.
3. [`app/scoring.py`](app/scoring.py) adds up points per item: metal and e-waste 6, plastic and glass 3, other 2, paper and cloth 1. A score of 10 or more is red, and 4 or more is amber. Oil skips the points and is always an emergency.
4. [`app/changes.py`](app/changes.py) compares the two surveys site by site.
5. [`app/insights.py`](app/insights.py) turns the results into an ordered action list and patterns, using plain rules.
6. [`web/`](web) shows everything and lets a person confirm or reject each site.

**How to run it** (Python 3.12, Node.js 20.19+ or 22.12+)

```bash
git clone https://github.com/m7mad66/nawras-watch.git
cd nawras-watch
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cd web && npm install && npm run build && cd ..
python -m uvicorn server:app --app-dir app --port 8000
```

- **Website:** http://localhost:8000. It starts empty, because no photos have been sent yet.
- **Drone page:** http://localhost:8000/#/drone. The default key is `demo-drone`.
- **Photos to try:** the plain `S01.jpg`, `S02.jpg`… files in [`web/public/outputs/survey1`](web/public/outputs/survey1).

**Check the whole chain with one command.** With the server running, open a second terminal in the same folder, activate the environment again, and run:

```bash
python scripts/smoke_test.py
```

It sends sample photos through the model, then checks the emergency rule, the survey comparison, the review and the PDF report.

**How good is the model?** We trained YOLO11s on 3,411 photos and tested it on photos it never saw.

| Test photos | Number | mAP50 | Precision | Recall |
|---|---|---|---|---|
| Oil on water | 75 | **0.743** | 0.870 | 0.739 |
| E-waste | 81 | **0.970** | 0.920 | 0.916 |
| Beach litter | 75 | 0.474 | 0.623 | 0.417 |
| Same test as our first model | 37 | 0.405 (first model: 0.255) | 0.655 | 0.340 |
| Crowded mixed litter (TACO) | 116 | 0.174 | 0.270 | 0.249 |

mAP50 runs from 0 to 1, and higher is better. The e-waste score is high partly because those photos are simple, often one item on a plain background.

**Where it fails:** it misses many small items in crowded scenes. In our own checks it also called a green bottle "metal" and a rocky island "oil". That is why a person reviews every site.

## 4. What is new in our approach

| Idea | Where to see it |
|---|---|
| **Ranked by danger, not by amount.** One oil sheen outranks a beach full of paper, and one battery outranks several paper cups. | [`app/scoring.py`](app/scoring.py) |
| **Litter and oil in one model.** One photo is checked for seven litter types and oil at the same time. | [`app/detect.py`](app/detect.py), [`notebooks/train_colab_v3.ipynb`](notebooks/train_colab_v3.ipynb) |
| **From detection to a work order.** Neighbouring dirty sites are grouped into one team trip, and oil stays at the top until a person reviews it. | `actions()` in [`app/insights.py`](app/insights.py) |
| **Mistakes become training material.** Sites marked as false alarms are listed as photos for the next training run. | `actions()` in [`app/insights.py`](app/insights.py) |
| **A five-source dataset with fair tests.** We mapped five public datasets to one set of types, removed duplicates between TACO and AquaTrash, and kept pieces of the same Roboflow photo out of both training and testing. | [`scripts/dataset/`](scripts/dataset) |

## 5. What is real and what is simulated

| Part | Status |
|---|---|
| AI detection, scoring, comparison, action list, PDF reports | **Real.** The code runs on every photo sent. |
| Drone page to website, updating live | **Real.** Works when the server is running on a computer. |
| Model test scores | **Real.** Measured on photos kept out of training. |
| Public website on Vercel | **Saved results.** There is no AI server behind it. It is marked DEMO SNAPSHOT, and review clicks are saved only in your own browser. |
| Photos in the demo | **Sample data.** Public test photos, not taken in Al Dhafra. |
| Survey 1 and Survey 2 in the demo | **Sample data.** They use different photos, so the comparison shows the tool working, not a real clean-up. |
| GPS positions and drone route | **Simulated.** 15 points traced along Al Mirfa beach on satellite images. |
| Drone | **A phone stands in for it.** Falcon 2 and Falcon 3 are planned and marked as simulated. |
| Telegram alerts | **Built, not connected.** The code is in [`app/alert.py`](app/alert.py), but we haven't sent a real alert yet. It needs a bot token. |

**Next steps:** fly a real drone over an Al Dhafra beach, connect the Telegram bot, and train on local photos.
