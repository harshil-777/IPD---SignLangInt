"""Hand-landmark feature extraction.

This is the single source of truth for turning raw MediaPipe hand
landmarks into the normalized feature vector the model was trained on.
Used by both the Python MediaPipe wrapper and the WebSocket browser path.
"""
from __future__ import annotations

import numpy as np

from .config import FEATURES, FeatureConfig


def calculate_angle(v1: np.ndarray, v2: np.ndarray) -> float:
    v1_u = v1 / (np.linalg.norm(v1) + 1e-6)
    v2_u = v2 / (np.linalg.norm(v2) + 1e-6)
    angle = np.arccos(np.clip(np.dot(v1_u, v2_u), -1.0, 1.0))
    return float(np.degrees(angle))


def extract_hand_features(landmark_coords: np.ndarray, config: FeatureConfig = FEATURES) -> list[float]:
    """Convert (21, 3) hand-landmark coordinates into a wrist-centered,
    scale-normalized feature vector: flattened coordinates + joint angles.
    """
    wrist = landmark_coords[0]
    shifted = landmark_coords - wrist
    max_dist = np.max(np.linalg.norm(shifted, axis=1))
    if max_dist == 0:
        return [0.0] * config.features_per_hand
    normalized = shifted / max_dist
    flattened = normalized.flatten().tolist()

    angles = [
        calculate_angle(landmark_coords[a] - landmark_coords[b], landmark_coords[c] - landmark_coords[b])
        for a, b, c in config.joint_angle_groups
    ]
    return flattened + angles


def extract_frame_features_from_coords(
    right_coords: np.ndarray | None,
    left_coords: np.ndarray | None,
    config: FeatureConfig = FEATURES,
) -> list[float]:
    """Build a 146-dim per-frame feature vector from optional right and left
    (21, 3) hand coordinate arrays, strictly zero-filling absent hands.
    """
    zero_hand = [0.0] * config.features_per_hand
    right = extract_hand_features(np.asarray(right_coords, dtype=np.float32), config) if right_coords is not None else zero_hand
    left = extract_hand_features(np.asarray(left_coords, dtype=np.float32), config) if left_coords is not None else zero_hand
    return right + left


def landmarks_to_coords(hand_landmarks) -> np.ndarray:
    """Convert a MediaPipe hand-landmark list into an (21, 3) array."""
    return np.array([[lm.x, lm.y, lm.z] for lm in hand_landmarks], dtype=np.float32)
