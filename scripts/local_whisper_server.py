"""
Local Offline Whisper Transcription Server (100% FREE, zero API calls).

Uses your cached OpenAI Whisper model (e.g. ~/.cache/whisper/base.pt) and exposes
an OpenAI-compatible POST /v1/audio/transcriptions endpoint with CORS enabled so
PulseEngine (http://localhost:5173) and the Meet Recorder Chrome extension can
transcribe meetings completely free and offline.

Usage:
    python scripts/local_whisper_server.py
    # Optional: set WHISPER_MODEL=small or WHISPER_PORT=8765
"""

import os
import tempfile
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import whisper

MODEL_NAME = os.environ.get("WHISPER_MODEL", "base")
PORT = int(os.environ.get("WHISPER_PORT", "8765"))

print(f"[LocalWhisper] Loading Whisper model '{MODEL_NAME}' (offline/free)...")
t0 = time.perf_counter()
model = whisper.load_model(MODEL_NAME)
print(f"[LocalWhisper] Loaded '{MODEL_NAME}' in {time.perf_counter() - t0:.2f}s — ready on http://localhost:{PORT}")

app = FastAPI(title="PulseEngine Local Whisper Server")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME, "free": True}


@app.post("/v1/audio/transcriptions")
async def transcribe(
    file: UploadFile = File(...),
    language: str = Form(default=""),
):
    suffix = Path(file.filename or "audio.webm").suffix or ".webm"
    start = time.perf_counter()

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        data = await file.read()
        tmp.write(data)
        tmp_path = tmp.name

    try:
        kwargs = {"fp16": False, "temperature": 0}
        if language.strip():
            kwargs["language"] = language.strip()
        result = model.transcribe(tmp_path, **kwargs)
        text = (result.get("text") or "").strip()
        ms = round((time.perf_counter() - start) * 1000)
        return {
            "text": text,
            "model": MODEL_NAME,
            "latency_ms": ms,
            "provider": "local-whisper",
        }
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
