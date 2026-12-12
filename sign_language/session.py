"""Shared per-connection recognition session state.

Encapsulates smoothing, rolling 30-frame window buffering, no-hand tracking
reset, prediction stabilization, and sentence construction so both the local
OpenCV developer client and each WebSocket connection run identical logic.
"""
from __future__ import annotations

from collections import deque
from typing import Sequence

import numpy as np

from .config import INFERENCE, SEQUENCE
from .features import extract_frame_features_from_coords
from .sentence import SentenceBuilder
from .smoothing import FeatureSmoother
from .stabilizer import PredictionStabilizer


class RecognitionSession:
    """Isolated state machine for one recognition stream/connection."""

    def __init__(
        self,
        seq_len: int = SEQUENCE.seq_len,
        no_hand_reset_limit: int = SEQUENCE.no_hand_reset_limit,
        confidence_threshold: float = INFERENCE.confidence_threshold,
        stable_window: int = INFERENCE.stable_window,
        predict_every_n_frames: int = INFERENCE.predict_every_n_frames,
        smoothing_alpha: float = INFERENCE.smoothing_alpha,
    ):
        self._seq_len = seq_len
        self._no_hand_reset_limit = no_hand_reset_limit
        self._predict_every_n_frames = predict_every_n_frames

        self._smoother = FeatureSmoother(smoothing_alpha)
        self._stabilizer = PredictionStabilizer(confidence_threshold, stable_window)
        self._sentence = SentenceBuilder()
        self._frame_history: deque[list[float]] = deque(maxlen=seq_len)

        self._no_hand_counter = 0
        self._frame_counter = 0
        self._last_seq_id = -1
        self._current_prediction = ""
        self._last_raw_prediction = ""
        self._last_confidence = 0.0

    @property
    def current_prediction(self) -> str:
        return self._current_prediction

    @property
    def buffer_len(self) -> int:
        return len(self._frame_history)

    @property
    def words(self) -> list[str]:
        return list(self._sentence.words)

    def sentence_text(self, last_n: int | None = None) -> str:
        return self._sentence.text(last_n=last_n)

    def ingest_landmarks(
        self,
        right_coords: Sequence[Sequence[float]] | None,
        left_coords: Sequence[Sequence[float]] | None,
        seq_id: int | None = None,
    ) -> tuple[list[list[float]] | None, str]:
        """Accept raw landmarks for a frame, drop stale out-of-order frames,
        extract 146 features, and return (sequence_if_ready, status).
        """
        if seq_id is not None:
            if seq_id <= self._last_seq_id:
                return None, "stale_dropped"
            self._last_seq_id = seq_id

        if right_coords is None and left_coords is None:
            return self.ingest_features(None)

        r_arr = np.asarray(right_coords, dtype=np.float32) if right_coords is not None else None
        l_arr = np.asarray(left_coords, dtype=np.float32) if left_coords is not None else None
        features = extract_frame_features_from_coords(r_arr, l_arr)
        return self.ingest_features(features)

    def ingest_features(
        self, features: Sequence[float] | np.ndarray | None
    ) -> tuple[list[list[float]] | None, str]:
        """Accept a 146-dim feature vector (or None when no hands were seen).
        Returns (30-frame sequence ready for inference or None, status).
        """
        self._current_prediction = ""

        if features is not None:
            self._no_hand_counter = 0
            smoothed = self._smoother.smooth(np.asarray(features, dtype=np.float32))
            self._frame_history.append(smoothed.tolist())
            self._frame_counter += 1

            sequence_ready = len(self._frame_history) == self._seq_len
            if sequence_ready and self._frame_counter % self._predict_every_n_frames == 0:
                return list(self._frame_history), "ready"
            return None, "buffering" if not sequence_ready else "throttled"

        self._no_hand_counter += 1
        last_features = self._smoother.last
        if last_features is not None and self._no_hand_counter <= self._no_hand_reset_limit:
            self._frame_history.append(last_features.tolist())
            return None, "grace"

        if self._no_hand_counter > self._no_hand_reset_limit:
            self.reset_tracking_state()
            return None, "no_hands"

        return None, "no_hands"

    def record_prediction(self, prediction: str, confidence: float) -> str:
        """Apply stabilization + sentence assembly to a raw model prediction."""
        self._last_raw_prediction = prediction
        self._last_confidence = float(confidence)
        stabilized = self._stabilizer.update(prediction, confidence)
        self._current_prediction = stabilized
        self._sentence.add(stabilized)
        return stabilized

    def reset_tracking_state(self) -> None:
        self._stabilizer.reset()
        self._frame_history.clear()
        self._smoother.reset()
        self._sentence.reset_repeat_guard()
        self._current_prediction = ""

    def delete_last(self) -> None:
        self._sentence.delete_last()
        self._stabilizer.reset()
        self._current_prediction = ""

    def clear(self) -> None:
        self._sentence.clear()
        self._stabilizer.reset()
        self._frame_history.clear()
        self._smoother.reset()
        self._current_prediction = ""
        self._last_raw_prediction = ""
        self._last_confidence = 0.0

    def snapshot(self, status: str = "ok") -> dict:
        return {
            "type": "state",
            "prediction": self._last_raw_prediction,
            "confidence": self._last_confidence,
            "stabilized": self._current_prediction,
            "sentence": self._sentence.text(),
            "words": self.words,
            "buffer_len": self.buffer_len,
            "status": status,
        }
