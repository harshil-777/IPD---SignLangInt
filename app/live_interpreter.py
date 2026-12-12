"""Live webcam interpreter: captures video, delegates frame processing and
sentence state to RecognitionSession, and renders the OpenCV HUD.
"""
from __future__ import annotations

import cv2
import numpy as np

from sign_language.camera import open_camera
from sign_language.config import PATHS
from sign_language.landmarker import HandLandmarkerService
from sign_language.prediction_client import HttpPredictionClient, PredictionClient
from sign_language.session import RecognitionSession

from . import hud

KEY_ESC = 27
KEY_BACKSPACE = 8
KEY_DELETE = 127


class LiveInterpreterApp:
    def __init__(self, prediction_client: PredictionClient | None = None):
        self._landmarker = HandLandmarkerService(PATHS.hand_landmarker_task)
        self._client = prediction_client or HttpPredictionClient()
        self._session = RecognitionSession()

    def run(self) -> None:
        cap = open_camera(0)
        if not cap.isOpened():
            raise RuntimeError(
                "Could not open webcam (index 0). It may be in use by another "
                "app, blocked by OS camera privacy settings, or at a different "
                "device index."
            )
        try:
            with self._landmarker:
                while cap.isOpened():
                    ok, frame = cap.read()
                    if not ok:
                        break

                    frame = cv2.flip(frame, 1)
                    self._process_frame(frame)

                    hud.draw_hud(
                        frame,
                        self._session.current_prediction,
                        self._session.sentence_text(last_n=6),
                    )
                    cv2.imshow("Sign Language Interpreter", frame)

                    if self._handle_key(cv2.waitKey(1) & 0xFF):
                        break
        finally:
            cap.release()
            cv2.destroyAllWindows()

    def _process_frame(self, frame: np.ndarray) -> None:
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = self._landmarker.detect(rgb)

        if result.hand_landmarks:
            hud.draw_hand_landmarks(frame, result)
            features = self._landmarker.extract_frame_features(result)
            ready_seq, _ = self._session.ingest_features(features)
            if ready_seq is not None:
                self._client.request_prediction_async(ready_seq)

            prediction, confidence, is_new = self._client.consume_prediction()
            if is_new:
                self._session.record_prediction(prediction, confidence)
        else:
            self._session.ingest_features(None)

    def _handle_key(self, key: int) -> bool:
        """Returns True if the app should exit."""
        if key == ord("c"):
            self._session.clear()
        elif key in (KEY_BACKSPACE, KEY_DELETE, ord("d")):
            self._session.delete_last()
        elif key == KEY_ESC:
            return True

        return False
