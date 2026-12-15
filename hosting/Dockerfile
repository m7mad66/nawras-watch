# Nawras Watch for Hugging Face Spaces (Docker, CPU). Python API + prebuilt TypeScript website (web/dist).
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user
WORKDIR /home/user/app
COPY requirements.txt .
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt
COPY --chown=user . .
USER user
ENV YOLO_CONFIG_DIR=/home/user/app/.ultralytics
EXPOSE 7860
CMD ["python", "-m", "uvicorn", "server:app", "--app-dir", "app", "--host", "0.0.0.0", "--port", "7860"]
