"""Tests for rolling-window prediction stabilization."""
from __future__ import annotations

from sign_language.stabilizer import PredictionStabilizer


def test_stabilizer_requires_confidence_and_window_agreement():
    stab = PredictionStabilizer(confidence_threshold=0.50, stable_window=4)

    # Low-confidence predictions never emit
    for _ in range(5):
        assert stab.update("HELP", 0.49) == ""

    # High-confidence agreement emits once window reaches 4
    assert stab.update("HELP", 0.80) == ""
    assert stab.update("HELP", 0.85) == ""
    assert stab.update("HELP", 0.90) == ""
    assert stab.update("HELP", 0.92) == "HELP"

    # Mixed predictions break unanimous agreement
    assert stab.update("CAR", 0.90) == ""

    stab.reset()
    assert stab.update("CAR", 0.95) == ""
