"""Request/response and WebSocket message schemas for the backend API.

Defined once here; `tools/generate_ts_types.py` generates the matching
TypeScript interfaces in `web/src/types/api.ts`.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class PredictRequest(BaseModel):
    sequence: list[list[float]]  # SEQUENCE.seq_len frames, each with FEATURES.features_per_frame values


class PredictResponse(BaseModel):
    prediction: str
    confidence: float


class TranscribeResponse(BaseModel):
    original_text: str
    english_text: str
    detected_language: str = "en"
    low_confidence: bool = False
    avg_logprob: float | None = None
    no_speech_prob: float | None = None


class GlossRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    language: str = Field(default="en", max_length=16)


class GlossResponse(BaseModel):
    tokens: list[str]
    unsupported_words: list[str]
    mode: Literal["online", "offline"]
    english_text: str


class VocabularyResponse(BaseModel):
    recognisable_signs: list[str]
    signable_tokens: list[str]


class SessionFrameMessage(BaseModel):
    type: Literal["frame"] = "frame"
    seq: int | None = None
    timestamp_ms: float | None = None
    right: list[list[float]] | None = None
    left: list[list[float]] | None = None


class SessionCommandMessage(BaseModel):
    type: Literal["command"] = "command"
    command: Literal["delete_last", "clear", "reset", "send"]


class SessionStateMessage(BaseModel):
    type: Literal["state"] = "state"
    prediction: str
    confidence: float
    stabilized: str
    sentence: str
    words: list[str]
    buffer_len: int
    status: str
