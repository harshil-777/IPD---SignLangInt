"""FastAPI application entry point.

Run with: uvicorn server.main:app --reload
"""
from __future__ import annotations

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException

from sign_language.config import SEQUENCE

from .gesture_predictor import GesturePredictorService
from .schemas import PredictRequest, PredictResponse

load_dotenv()

app = FastAPI(title="Sign Language Interpreter Backend")

predictor = GesturePredictorService()


@app.post("/predict", response_model=PredictResponse)
def predict_gesture(req: PredictRequest) -> PredictResponse:
    if not predictor.is_ready:
        raise HTTPException(status_code=500, detail="Model not loaded")

    if len(req.sequence) < SEQUENCE.seq_len:
        return PredictResponse(prediction="", confidence=0.0)

    prediction, confidence = predictor.predict(req.sequence)
    return PredictResponse(prediction=prediction, confidence=confidence)
