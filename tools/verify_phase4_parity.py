"""Verify Python vs Browser MediaPipe landmark/feature/prediction parity
and measure sign-to-text and text-to-avatar round-trip latency.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from server.gesture_predictor import GesturePredictorService
from sign_language.features import extract_frame_features_from_coords, landmarks_to_coords
from sign_language.landmarker import HandLandmarkerService


def wait_http(url: str, timeout_s: float = 45.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status < 500:
                    return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError(f"Timed out waiting for {url}")


def main() -> int:
    image_path = ROOT / "tests" / "fixtures" / "hand_parity.png"
    img = cv2.imread(str(image_path))
    if img is None:
        raise FileNotFoundError(image_path)

    flipped_rgb = cv2.cvtColor(cv2.flip(img, 1), cv2.COLOR_BGR2RGB)
    with HandLandmarkerService() as landmarker:
        py_res = landmarker.detect(flipped_rgb)

    py_right: np.ndarray | None = None
    py_left: np.ndarray | None = None
    py_handedness: list[str] = []
    for idx, lms in enumerate(py_res.hand_landmarks):
        cat = py_res.handedness[idx][0].category_name
        py_handedness.append(cat)
        coords = landmarks_to_coords(lms)
        if cat == "Right":
            py_right = coords
        elif cat == "Left":
            py_left = coords

    py_features = np.array(
        extract_frame_features_from_coords(py_right, py_left), dtype=np.float32
    )
    predictor = GesturePredictorService()
    py_pred, py_conf = predictor.predict([py_features.tolist() for _ in range(30)])

    env = os.environ.copy()
    backend = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "server.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    vite = subprocess.Popen(
        ["npm.cmd" if os.name == "nt" else "npm", "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173", "--strictPort"],
        cwd=str(ROOT / "web"),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        wait_http("http://127.0.0.1:8000/api/health", timeout_s=60.0)
        wait_http("http://127.0.0.1:5173/", timeout_s=30.0)

        proc = subprocess.run(
            [
                "node",
                "scripts/parity-and-latency.mjs",
                "--app-url",
                "http://127.0.0.1:5173",
                "--ws-url",
                "ws://127.0.0.1:8000/api/session",
                "--image",
                str(image_path),
            ],
            cwd=str(ROOT / "web"),
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            print("NODE STDOUT:", proc.stdout)
            print("NODE STDERR:", proc.stderr, file=sys.stderr)
            raise SystemExit(proc.returncode)
        data = json.loads(proc.stdout.strip().splitlines()[-1])
    finally:
        vite.terminate()
        backend.terminate()
        vite.wait(timeout=10)
        backend.wait(timeout=10)

    br_handedness = data["browserHandedness"]
    br_right = np.array(data["rightCoords"], dtype=np.float32) if data["rightCoords"] else None
    br_left = np.array(data["leftCoords"], dtype=np.float32) if data["leftCoords"] else None
    br_features = np.array(
        extract_frame_features_from_coords(br_right, br_left), dtype=np.float32
    )
    br_pred, br_conf = predictor.predict([br_features.tolist() for _ in range(30)])

    assert py_handedness == br_handedness, f"Handedness mismatch: {py_handedness} vs {br_handedness}"
    assert py_pred == br_pred, f"Prediction mismatch: {py_pred} vs {br_pred}"

    max_feat_diff = float(np.max(np.abs(py_features - br_features)))
    l2_feat_diff = float(np.linalg.norm(py_features - br_features))

    summary = {
        "py_handedness": py_handedness,
        "br_handedness": br_handedness,
        "py_prediction": py_pred,
        "py_confidence": round(py_conf, 4),
        "br_prediction": br_pred,
        "br_confidence": round(br_conf, 4),
        "max_feature_abs_diff": round(max_feat_diff, 4),
        "feature_l2_diff": round(l2_feat_diff, 4),
        "ws_timing": data["wsTiming"],
        "gloss_api_ms": data["glossApiMs"],
        "gloss_mode": data["glossMode"],
        "text_to_avatar_ms": data["textToAvatarMs"],
        "warm_text_to_avatar_ms": data.get("warmTextToAvatarMs"),
        "console_logs": data.get("consoleLogs", []),
    }
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
