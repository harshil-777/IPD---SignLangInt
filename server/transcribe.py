"""Speech-to-text and translation service using Groq Whisper models.

Audio is processed strictly in memory and never written to disk.
"""
from __future__ import annotations

import os
from typing import Protocol

from fastapi import HTTPException

from .schemas import TranscribeResponse

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB
TRANSCRIBE_TIMEOUT_S = 25.0
LOW_CONFIDENCE_LOGPROB = -1.0
HIGH_NO_SPEECH_PROB = 0.6


class TranscribeService(Protocol):
    def transcribe(self, audio_bytes: bytes, filename: str, content_type: str, language: str) -> TranscribeResponse: ...


def _extract_confidence_metrics(result) -> tuple[float | None, float | None, bool]:
    """Inspect verbose_json segments for low-confidence or silence indicators."""
    segments = getattr(result, "segments", None)
    if segments is None and isinstance(result, dict):
        segments = result.get("segments")

    text = getattr(result, "text", None)
    if text is None and isinstance(result, dict):
        text = result.get("text", "")

    if not str(text or "").strip():
        return None, None, True

    if not segments:
        return None, None, False

    logprobs: list[float] = []
    no_speech_probs: list[float] = []
    for seg in segments:
        lp = seg.get("avg_logprob") if isinstance(seg, dict) else getattr(seg, "avg_logprob", None)
        nsp = seg.get("no_speech_prob") if isinstance(seg, dict) else getattr(seg, "no_speech_prob", None)
        if lp is not None:
            logprobs.append(float(lp))
        if nsp is not None:
            no_speech_probs.append(float(nsp))

    min_lp = min(logprobs) if logprobs else None
    max_nsp = max(no_speech_probs) if no_speech_probs else None
    low_conf = (
        (min_lp is not None and min_lp < LOW_CONFIDENCE_LOGPROB)
        or (max_nsp is not None and max_nsp > HIGH_NO_SPEECH_PROB)
    )
    return min_lp, max_nsp, low_conf


class GroqTranscribeService:
    def __init__(self, api_key: str | None = None, timeout: float = TRANSCRIBE_TIMEOUT_S):
        self._api_key = (api_key if api_key is not None else os.environ.get("GROQ_API_KEY", "")).strip()
        self._timeout = timeout
        self._cached_client = None

    def _client(self):
        if not self._api_key:
            raise HTTPException(
                status_code=503,
                detail="Speech transcription requires GROQ_API_KEY, which is not configured on the server.",
            )
        if self._cached_client is None:
            from groq import Groq

            self._cached_client = Groq(api_key=self._api_key, timeout=self._timeout)
        return self._cached_client

    def transcribe(
        self,
        audio_bytes: bytes,
        filename: str,
        content_type: str,
        language: str = "en",
    ) -> TranscribeResponse:
        if not audio_bytes:
            raise HTTPException(status_code=400, detail="Audio upload is empty.")
        if len(audio_bytes) > MAX_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Audio upload exceeds maximum size of {MAX_AUDIO_BYTES // (1024 * 1024)} MB.",
            )

        lang = (language or "en").strip().lower()
        client = self._client()
        file_tuple = (filename or "audio.webm", audio_bytes, content_type or "audio/webm")

        try:
            transcribe_kwargs = {
                "file": file_tuple,
                "model": "whisper-large-v3-turbo",
                "response_format": "verbose_json",
            }
            if lang and lang != "auto":
                transcribe_kwargs["language"] = lang

            tx = client.audio.transcriptions.create(**transcribe_kwargs)
            original_text = str(getattr(tx, "text", "") or "").strip()
            detected_lang = str(getattr(tx, "language", lang) or lang)
            avg_lp, no_speech, low_conf = _extract_confidence_metrics(tx)

            if lang == "en" or detected_lang.lower() in ("en", "english"):
                return TranscribeResponse(
                    original_text=original_text,
                    english_text=original_text,
                    detected_language=detected_lang,
                    low_confidence=low_conf,
                    avg_logprob=avg_lp,
                    no_speech_prob=no_speech,
                )

            # Non-English audio: also translate to English with whisper-large-v3
            tr = client.audio.translations.create(
                file=(filename or "audio.webm", audio_bytes, content_type or "audio/webm"),
                model="whisper-large-v3",
                response_format="verbose_json",
            )
            english_text = str(getattr(tr, "text", "") or "").strip()
            tr_lp, tr_nsp, tr_low = _extract_confidence_metrics(tr)

            return TranscribeResponse(
                original_text=original_text,
                english_text=english_text or original_text,
                detected_language=detected_lang,
                low_confidence=low_conf or tr_low,
                avg_logprob=tr_lp if tr_lp is not None else avg_lp,
                no_speech_prob=tr_nsp if tr_nsp is not None else no_speech,
            )
        except HTTPException:
            raise
        except Exception as exc:
            msg = str(exc)
            lower = msg.lower()
            if "timeout" in lower or "timed out" in lower:
                raise HTTPException(status_code=504, detail="Speech transcription timed out. Please retry.") from exc
            if "429" in lower or "rate" in lower:
                raise HTTPException(status_code=429, detail="Speech service rate limit reached. Please retry.") from exc
            raise HTTPException(status_code=502, detail=f"Speech transcription failed: {msg}") from exc
