"""Tests for EMA feature smoothing."""
from __future__ import annotations

import numpy as np

from sign_language.smoothing import FeatureSmoother


def test_feature_smoother_ema_and_reset():
    smoother = FeatureSmoother(alpha=0.5)
    assert smoother.last is None

    f1 = np.array([1.0, 2.0, 3.0], dtype=np.float32)
    out1 = smoother.smooth(f1)
    np.testing.assert_allclose(out1, f1)
    assert smoother.last is not None

    f2 = np.array([3.0, 4.0, 5.0], dtype=np.float32)
    out2 = smoother.smooth(f2)
    np.testing.assert_allclose(out2, [2.0, 3.0, 4.0])

    smoother.reset()
    assert smoother.last is None
    out3 = smoother.smooth(f2)
    np.testing.assert_allclose(out3, f2)
