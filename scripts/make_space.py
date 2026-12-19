"""Collect everything the online app needs into hosting/space/ (upload that folder's CONTENTS to Hugging Face).
Needs the website built first (web/dist: npm run build). Never copies .env. Usage: python scripts/make_space.py"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "hosting" / "space"
if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "app").mkdir(parents=True)
for f in ["server.py", "core.py", "insights.py", "detect.py", "scoring.py", "changes.py", "report.py", "report_detailed.py", "alert.py"]:
    shutil.copy(ROOT / "app" / f, OUT / "app" / f)
shutil.copytree(ROOT / "app" / "assets", OUT / "app" / "assets")
assert (ROOT / "web" / "dist" / "index.html").is_file(), "build the website first: cd web; npm run build"
shutil.copytree(ROOT / "web" / "dist", OUT / "web" / "dist")
(OUT / "data").mkdir()
shutil.copy(ROOT / "data" / "flight_log.csv", OUT / "data")
(OUT / "models").mkdir()
for m in ["best_litter_v4.pt", "best_litter_v3_types.pt", "best.pt"]:
    if (ROOT / "models" / m).is_file():
        shutil.copy(ROOT / "models" / m, OUT / "models" / m)
        break
for f in ["Dockerfile", "requirements.txt", "README.md"]:
    shutil.copy(ROOT / "hosting" / f, OUT / f)
assert not list(OUT.rglob(".env")), ".env must never be uploaded"
n = sum(1 for p in OUT.rglob("*") if p.is_file())
mb = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) / 1e6
print(f"hosting/space ready: {n} files, {mb:.1f} MB")
