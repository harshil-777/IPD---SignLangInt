"""Tests for RecognitionSession and shared vocabulary helpers."""
from __future__ import annotations

import numpy as np

from sign_language.session import RecognitionSession
from sign_language.vocabulary import load_signable_tokens, sanitize_gloss_tokens


def test_session_buffers_throttles_and_stabilizes():
    session = RecognitionSession(
        seq_len=5,
        no_hand_reset_limit=2,
        confidence_threshold=0.5,
        stable_window=2,
        predict_every_n_frames=2,
        smoothing_alpha=1.0,
    )
    frame = np.ones((21, 3), dtype=np.float32)

    # First 4 frames buffer
    for seq_id in range(1, 5):
        ready, status = session.ingest_landmarks(frame, None, seq_id=seq_id)
        assert ready is None
        assert status == "buffering"

    # Frame 5 hits seq_len=5, frame_counter=5 (odd) -> throttled
    ready, status = session.ingest_landmarks(frame, None, seq_id=5)
    assert ready is None
    assert status == "throttled"

    # Stale frame dropped
    ready, status = session.ingest_landmarks(frame, None, seq_id=3)
    assert ready is None
    assert status == "stale_dropped"

    # Frame 6 (even) -> ready
    ready, status = session.ingest_landmarks(frame, None, seq_id=6)
    assert ready is not None and len(ready) == 5
    assert status == "ready"

    # Stabilizer needs 2 high-conf hits
    assert session.record_prediction("HELP", 0.9) == ""
    assert session.record_prediction("HELP", 0.9) == "HELP"
    assert session.sentence_text() == "HELP"

    # Command delete_last / clear
    session.delete_last()
    assert session.sentence_text() == ""
    session.record_prediction("CAR", 0.9)
    session.record_prediction("CAR", 0.9)
    session.clear()
    assert session.words == []


def test_session_isolated_per_instance():
    s1 = RecognitionSession()
    s2 = RecognitionSession()
    for _ in range(4):
        s1.record_prediction("HELP", 0.95)
    assert s1.words == ["HELP"]
    assert s2.words == []


def test_vocabulary_preserves_digits_and_flags_unsupported():
    tokens_set = frozenset(load_signable_tokens())
    sanitized, unsupported = sanitize_gloss_tokens(["YOU", "10", "ACCIDENT", "AMBULANCE", "GO"], tokens_set)
    assert "YOU" in sanitized
    assert "ACCIDENT" in sanitized
    assert "1" in sanitized and "0" in sanitized
    assert "AMBULANCE" in unsupported
    assert "GO" in sanitized
