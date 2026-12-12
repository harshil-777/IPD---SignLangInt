"""On-screen drawing for the live interpreter.

Kept separate from recognition/state logic (`live_interpreter.py`) so
rendering can change — colors, layout, a future theme — without touching
gesture-recognition code, and vice versa.
"""
from __future__ import annotations

import cv2
import numpy as np

CONTROLS_TEXT = "[C] Clear | [D]/[BACKSPACE] Delete | [ESC] Exit"


def draw_hand_landmarks(frame: np.ndarray, detection_result) -> None:
    h, w, _ = frame.shape
    for hand_landmarks in detection_result.hand_landmarks:
        for landmark in hand_landmarks:
            cx, cy = int(landmark.x * w), int(landmark.y * h)
            cv2.circle(frame, (cx, cy), 3, (0, 255, 0), -1)


def draw_hud(frame: np.ndarray, prediction: str, current_input: str) -> None:
    h, _, _ = frame.shape

    cv2.putText(frame, "SIGN LANGUAGE INTERPRETER", (10, 25),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (200, 200, 200), 2)
    cv2.putText(frame, f"Prediction: {prediction}", (10, 70), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (100, 255, 100), 2)
    cv2.putText(frame, f"Sentence: {current_input}", (10, 115), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 150, 150), 2)
    cv2.putText(frame, CONTROLS_TEXT, (10, h - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
