# Nawras Watch: proof of the working MVP

**Al Dhafra · Tatweer Hackathon 2026**

Nawras Watch finds litter and oil on the beach from drone photos, decides which site is most urgent, and tells a clean-up team where to go first. This page shows what works, how it works, and what is real.

| See it | Link |
|---|---|
| **Try the AI now** (nothing to install) | https://nawras-watch.vercel.app/#/drone |
| **Demo video** (recorded from the running app) | https://nawras-watch.vercel.app/video/nawras_watch_demo.mp4 |
| **Website** for the reviewer | https://nawras-watch.vercel.app |
| **Run the full server yourself** | [Technical notes](#3-technical-notes) |

**Two-minute test:**

1. Open https://nawras-watch.vercel.app/#/drone and press **Connect**. The key is already filled in.
2. Press **Oil**, **Beach litter** or **E-waste**, or take your own photo. Then press **Send to Nawras Watch**. The AI model (about 20 MB) loads first, with a progress bar.
3. Press **See it on the website**. Your site is now on the map, in the numbers and in the to-do list under **Drones & insights**.
4. Open the site and choose **Send team** or **False alarm**. Then open **Survey report** to see it in a report you can print or save as a PDF.

**In Arabic:** press **العربية** at the top. Every page, the to-do list and the report switch to Arabic, right to left.

**With a real phone:** open https://nawras-watch.vercel.app on a computer, press **Connect a phone** and scan the QR code. Photos you take on the phone appear on the computer by themselves.

---

## 1. The system working

We built no custom hardware. **A phone plays the drone**: it opens a key-protected page, takes a photo at each site and sends it to the AI.

**A photo is sent from the drone page, and the website reacts.** Both windows were recorded at the same moment, with the real model running. The drone page here is a phone-sized browser window, and the photo is an oil picture from our test set.

![The drone page sends an oil photo and the website shows the emergency](docs/live_moment.jpg)

**A phone linked to the website, with and without internet.** Left: the website shows an alarm for a photo analysed on the linked device. Right: the same device with no internet. The AI still works, and the photo waits until the link is back.

![Website alarm from a linked phone, and the phone working offline](docs/phone_link.jpg)

**What the model finds.** These are real outputs on photos it never trained on.

| Oil sheen, 94% confidence | Litter by type on a beach |
|---|---|
| ![Oil sheen detected](web/public/outputs/survey1/S03_boxes.jpg) | ![Beach litter detected by type](web/public/outputs/survey1/S05_boxes.jpg) |

**The map the reviewer uses.**

![Satellite map with sites coloured by urgency](docs/map.jpg)

## 2. How it works

```mermaid
flowchart TB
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

**Two ways to run it.** The diagram shows the full version, where a phone and a laptop share one server. The public website has no server, so the same trained model runs inside the visitor's browser ([`web/src/browserAi.ts`](web/src/browserAi.ts)) with the same rules ([`web/src/rules.ts`](web/src/rules.ts)). There, photos and reviews stay on the visitor's device, unless a phone is linked by QR code. Then the result goes straight from the phone to that one browser ([`web/src/link.ts`](web/src/link.ts)). The free PeerJS service introduces the two devices.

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

**Is the browser version the same?** We compared them:

- **Rules:** `python scripts/check_rules.py` runs both versions on 300 random surveys. The answers are identical.
- **AI:** we ran the browser's model file on the 20 sample photos, following the same steps as the browser. It finds the same items as the Python server on 17. On the other 3 it differs by one or two items, because photos are resized slightly differently. Every oil result matches.

**Does the phone link really work?** `node scripts/check_phone_link.mjs` tests the public website with two separate browsers, one as the computer and one as the phone. It links them, sends a photo with real GPS, cuts the phone's internet, takes another photo, and checks that it arrives once the signal returns. Our team also linked a real phone by QR code on 19 December 2026, and it worked. It needs Google Chrome on Windows, or the `CHROME` variable set to Chrome's location.

**How good is the model?** We trained YOLO11s on about 7,400 photos and photo crops, including drone photos of real beaches, and tested it on photos it never saw.

| Test photos | Number | mAP50 | Precision | Recall |
|---|---|---|---|---|
| Oil on water | 75 | 0.711 | 0.808 | 0.750 |
| E-waste | 81 | 0.978 | 0.963 | 0.891 |
| Beach litter | 75 | 0.480 | 0.528 | 0.465 |
| Same test as our first model | 37 | 0.427 (first model: 0.255) | 0.396 | 0.487 |
| Crowded mixed litter (TACO) | 116 | 0.173 | 0.268 | 0.234 |
| Drone photos of beaches, whole and zoomed in | 332 | 0.672 | 0.727 | 0.600 |

mAP50 runs from 0 to 1, and higher is better.

**Updated at 23:50 on 19 December.** We added drone photos of beaches to the training. The score on drone photos rose from 0.23 to 0.67. Training on those photos alone made the model forget some oil, so we use a blend of the two models (40% previous, 60% new weights). With the blend, the oil alarm still fires on 74 of 75 oil test photos, the same as before. Our form text has the previous model's scores: oil 0.74, e-waste 0.97, beach 0.47, crowded litter 0.17.

 The e-waste score is high partly because those photos are simple, often one item on a plain background.

**Where it fails:** it misses many small items in crowded scenes. In our own checks it also called a green bottle "metal" and a rocky island "oil". That is why a person reviews every site.

## 4. What is new in our approach

| Idea | Where to see it |
|---|---|
| **Ranked by danger, not by amount.** One oil sheen outranks a beach full of paper, and one battery outranks several paper cups. | [`app/scoring.py`](app/scoring.py) |
| **Works on a beach with no signal.** After one visit, the page and the AI are saved on the phone. Photos are analysed there and delivered when the signal returns. | [`web/public/sw.js`](web/public/sw.js), [`web/src/link.ts`](web/src/link.ts) |
| **The AI runs on the phone, not on a server.** | [`web/src/browserAi.ts`](web/src/browserAi.ts), [`scripts/export_browser_model.py`](scripts/export_browser_model.py) |
| **Litter and oil in one model.** One photo is checked for seven litter types and oil at the same time. | [`app/detect.py`](app/detect.py), [`notebooks/train_colab_v3.ipynb`](notebooks/train_colab_v3.ipynb) |
| **Arabic for the people who do the work.** The sentences the system writes, such as the to-do list and the report, are in Arabic too. | [`web/src/i18n.ts`](web/src/i18n.ts) |
| **From detection to a work order.** Neighbouring dirty sites are grouped into one team trip, and oil stays at the top until a person reviews it. | `actions()` in [`app/insights.py`](app/insights.py) |
| **Mistakes become training material.** Sites marked as false alarms are listed as photos for the next training run. | `actions()` in [`app/insights.py`](app/insights.py) |
| **A six-source dataset with fair tests.** We mapped six public datasets to one set of types, removed duplicates between TACO and AquaTrash, and kept pieces of the same Roboflow photo out of both training and testing. | [`scripts/dataset/`](scripts/dataset) |

## 5. What is real and what is simulated

| Part | Status |
|---|---|
| AI detection, scoring, comparison, action list, PDF reports | **Real.** The code runs on every photo sent. |
| AI on the public website | **Real.** Our trained model runs in your browser on any photo you give it. |
| Survey report on the public website | **Real.** Made from the current results, including your own photos. |
| Phone to website on another device | **Real.** On the public website, by QR code. Some strict networks block direct links between devices. With the Python server, through the server. |
| Working offline | **Real** after one visit with internet. The satellite pictures still need internet. |
| Model test scores | **Real.** Measured on photos kept out of training. |
| Sites already on the public website | **Saved results** from our model, marked SAMPLE DATA. |
| Photos in the demo | **Sample data.** Public test photos, not taken in Al Dhafra. |
| Survey 1 and Survey 2 in the demo | **Sample data.** They use different photos, so the comparison shows the tool working, not a real clean-up. |
| GPS of new photos | **Real** when the photo file contains GPS, as drone photos do, or when you turn on the phone's GPS. |
| GPS of the sample sites, and the drone route | **Simulated.** 15 points traced along Al Mirfa beach on satellite images. |
| Drone | **A phone stands in for it.** Falcon 2 and Falcon 3 are planned and marked as simulated. |
| Telegram alerts | **Built, not connected.** The code is in [`app/alert.py`](app/alert.py), but we haven't sent a real alert yet. It needs a bot token. |

**Next steps:** fly a real drone over an Al Dhafra beach, connect the Telegram bot, and train on local photos.
