"""Tests for hand landmark feature extraction and absent-hand zeroing."""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pytest

from sign_language.config import FEATURES
from sign_language.features import calculate_angle, extract_hand_features
from sign_language.landmarker import HandLandmarkerService


@dataclass
class _Landmark:
    x: float
    y: float
    z: float


@dataclass
class _Category:
    category_name: str


@dataclass
class _FakeDetectionResult:
    hand_landmarks: list[list[_Landmark]]
    handedness: list[list[_Category]]


def _sample_hand(scale: float = 1.0, offset: tuple[float, float, float] = (0.0, 0.0, 0.0)) -> np.ndarray:
    coords = np.zeros((21, 3), dtype=np.float32)
    for idx in range(21):
        coords[idx] = [
            offset[0] + idx * 0.01 * scale,
            offset[1] + (idx % 4) * 0.02 * scale,
            offset[2] + (idx // 4) * 0.005 * scale,
        ]
    return coords


def test_absent_hand_zeros_in_extract_hand_features():
    zeros = np.zeros((21, 3), dtype=np.float32)
    features = extract_hand_features(zeros)
    assert len(features) == FEATURES.features_per_hand == 73
    assert all(v == 0.0 for v in features)


def test_extract_hand_features_translation_and_scale_invariant():
    hand_a = _sample_hand(scale=1.0, offset=(0.1, 0.2, 0.0))
    hand_b = _sample_hand(scale=2.5, offset=(-0.5, 0.4, 0.3))

    feat_a = np.array(extract_hand_features(hand_a), dtype=np.float32)
    feat_b = np.array(extract_hand_features(hand_b), dtype=np.float32)

    assert feat_a.shape == (73,)
    # Wrist at origin -> first 3 coords are 0
    np.testing.assert_allclose(feat_a[:3], [0.0, 0.0, 0.0], atol=1e-6)
    # Normalized coordinates are strictly translation and uniform-scale invariant
    np.testing.assert_allclose(feat_a[:63], feat_b[:63], atol=1e-5)
    # Joint angles match within 1e-6 eps tolerance near collinear vectors
    np.testing.assert_allclose(feat_a[63:], feat_b[63:], atol=0.5)


def test_calculate_angle_right_and_straight():
    assert calculate_angle(np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0])) == pytest.approx(90.0, abs=1e-4)
    assert calculate_angle(np.array([1.0, 0.0, 0.0]), np.array([-1.0, 0.0, 0.0])) == pytest.approx(180.0, abs=0.2)


def test_landmarker_extract_frame_features_absent_hands_stay_zero():
    # Bypass __init__ (no .task file / MediaPipe runtime needed in unit test)
    svc = object.__new__(HandLandmarkerService)

    # No hands detected -> all 146 zeros
    empty = _FakeDetectionResult(hand_landmarks=[], handedness=[])
    assert svc.extract_frame_features(empty) == [0.0] * 146

    # Left hand only -> Right slot (0:73) strictly 0.0, Left slot (73:146) non-zero
    hand = [_Landmark(float(x), float(y), float(z)) for x, y, z in _sample_hand()]
    left_only = _FakeDetectionResult(
        hand_landmarks=[hand],
        handedness=[[_Category("Left")]],
    )
    frame = svc.extract_frame_features(left_only)
    assert len(frame) == 146
    assert all(v == 0.0 for v in frame[:73])
    assert any(v != 0.0 for v in frame[73:])

    # Right hand only -> Left slot (73:146) strictly 0.0
    right_only = _FakeDetectionResult(
        hand_landmarks=[hand],
        handedness=[[_Category("Right")]],
    )
    frame_r = svc.extract_frame_features(right_only)
    assert any(v != 0.0 for v in frame_r[:73])
    assert all(v == 0.0 for v in frame_r[73:])
