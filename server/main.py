"""FastAPI application entry point.

Run with: uvicorn server.main:app --reload
"""
from __future__ import annotations

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from sign_language.config import FEATURES, SEQUENCE
from sign_language.session import RecognitionSession
from sign_language.vocabulary import load_recognisable_signs, load_signable_tokens

from .gesture_predictor import GesturePredictorService
from .gloss import GlossService
from .schemas import (
    GlossRequest,
    GlossResponse,
    PredictRequest,
    PredictResponse,
    TranscribeResponse,
    VocabularyResponse,
)
from .transcribe import GroqTranscribeService

load_dotenv()

app = FastAPI(title="SLI Two-Way ISL Interpreter Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = GesturePredictorService()
transcribe_service = GroqTranscribeService()
gloss_service = GlossService()


@app.get("/api/health")
def health() -> dict[str, object]:
    return {"status": "ok", "model_ready": predictor.is_ready}


@app.get("/api/vocabulary", response_model=VocabularyResponse)
def get_vocabulary() -> VocabularyResponse:
    return VocabularyResponse(
        recognisable_signs=load_recognisable_signs(),
        signable_tokens=load_signable_tokens(),
    )


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def api_transcribe(
    audio: UploadFile = File(...),
    language: str = Form(default="en"),
) -> TranscribeResponse:
    audio_bytes = await audio.read()
    return transcribe_service.transcribe(
        audio_bytes=audio_bytes,
        filename=audio.filename or "audio.webm",
        content_type=audio.content_type or "audio/webm",
        language=language,
    )


@app.post("/api/gloss", response_model=GlossResponse)
def api_gloss(req: GlossRequest) -> GlossResponse:
    return gloss_service.convert(req.text, language=req.language)


@app.post("/predict", response_model=PredictResponse)
def predict_gesture(req: PredictRequest) -> PredictResponse:
    if not predictor.is_ready:
        raise HTTPException(status_code=500, detail="Model not loaded")

    if len(req.sequence) < SEQUENCE.seq_len:
        return PredictResponse(prediction="", confidence=0.0)

    prediction, confidence = predictor.predict(req.sequence)
    return PredictResponse(prediction=prediction, confidence=confidence)


def _validate_hand_landmarks(hand: object) -> list[list[float]] | None:
    if hand is None:
        return None
    if not isinstance(hand, list) or len(hand) != FEATURES.num_landmarks:
        raise ValueError(f"Expected {FEATURES.num_landmarks} landmarks per hand")
    cleaned: list[list[float]] = []
    for lm in hand:
        if not isinstance(lm, list) or len(lm) != FEATURES.coords_per_landmark:
            raise ValueError(f"Expected {FEATURES.coords_per_landmark} coordinates per landmark")
        cleaned.append([float(lm[0]), float(lm[1]), float(lm[2])])
    return cleaned


@app.websocket("/api/session")
async def session_websocket(ws: WebSocket) -> None:
    await ws.accept()
    session = RecognitionSession()
    await ws.send_json(session.snapshot(status="connected"))

    try:
        while True:
            payload = await ws.receive_json()
            msg_type = payload.get("type")

            if msg_type == "command":
                cmd = payload.get("command")
                if cmd == "delete_last":
                    session.delete_last()
                    await ws.send_json(session.snapshot(status="ok"))
                elif cmd == "clear":
                    session.clear()
                    await ws.send_json(session.snapshot(status="ok"))
                elif cmd == "reset":
                    session.reset_tracking_state()
                    await ws.send_json(session.snapshot(status="ok"))
                elif cmd == "send":
                    state = session.snapshot(status="sent")
                    session.clear()
                    await ws.send_json(state)
                else:
                    await ws.send_json(session.snapshot(status="unknown_command"))
                continue

            if msg_type == "frame":
                try:
                    right = _validate_hand_landmarks(payload.get("right"))
                    left = _validate_hand_landmarks(payload.get("left"))
                except ValueError as err:
                    await ws.send_json(session.snapshot(status=f"invalid_frame: {err}"))
                    continue

                seq_id = payload.get("seq")
                ready_seq, status = session.ingest_landmarks(
                    right,
                    left,
                    seq_id=int(seq_id) if seq_id is not None else None,
                )
                if status == "stale_dropped":
                    continue

                if ready_seq is not None:
                    if not predictor.is_ready:
                        await ws.send_json(session.snapshot(status="model_unavailable"))
                        continue
                    pred, conf = predictor.predict(ready_seq)
                    session.record_prediction(pred, conf)

                await ws.send_json(session.snapshot(status=status))
            else:
                await ws.send_json(session.snapshot(status="unknown_message"))
    except WebSocketDisconnect:
        return
