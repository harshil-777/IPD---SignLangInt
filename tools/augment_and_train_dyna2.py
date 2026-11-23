"""CLI: Generates synthetic augmented data for ALL class folders in dyna_2,
then trains the semantic gesture model on the complete dataset.

Key fixes over previous version:
  • Zero/absence preservation: absent hands (norm < 1e-3) are NEVER noised
  • Hand-swap augmentation: single-handed signs get mirrored to both slots
  • All 52 classes (A-Z, 0-9, words) augmented to 1000 samples

Run with:  python -m tools.augment_and_train_dyna2
"""
from __future__ import annotations

import random
import uuid
from pathlib import Path

import numpy as np

from sign_language.config import FEATURES, SEQUENCE, PATHS
from sign_language.features import extract_hand_features

# ──────────────────────────────────────────────────────────────────────
# Configuration
# ──────────────────────────────────────────────────────────────────────
DYNA2_DIR = PATHS.dataset_dir.parent / "dyna_2"
TARGET_SAMPLES = 1000          # minimum samples per class after augmentation
HAND_SIZE = FEATURES.features_per_hand          # 73
COORDS_SIZE = FEATURES.num_landmarks * FEATURES.coords_per_landmark  # 63
ABSENCE_THRESHOLD = 1e-3

# ──────────────────────────────────────────────────────────────────────
# Hand presence detection
# ──────────────────────────────────────────────────────────────────────

def _hand_present(hand_block: np.ndarray) -> bool:
    """Check whether a hand slot (seq_len, 73) contains real data."""
    return float(np.linalg.norm(hand_block)) > ABSENCE_THRESHOLD


def _get_presence(seq: np.ndarray) -> tuple[bool, bool]:
    """Return (right_present, left_present) for a (seq_len, 146) array."""
    return _hand_present(seq[:, :HAND_SIZE]), _hand_present(seq[:, HAND_SIZE:])


# ──────────────────────────────────────────────────────────────────────
# Safe hand splitting / reassembly (absence-aware)
# ──────────────────────────────────────────────────────────────────────

def _split_hands(sequence: np.ndarray):
    """Split (seq_len, 146) → right (seq_len, 21, 3), left (seq_len, 21, 3)."""
    shape = (-1, FEATURES.num_landmarks, FEATURES.coords_per_landmark)
    right_coords = sequence[:, :COORDS_SIZE].reshape(shape)
    left_coords  = sequence[:, HAND_SIZE:HAND_SIZE + COORDS_SIZE].reshape(shape)
    return right_coords, left_coords


def _recompute(coords: np.ndarray) -> np.ndarray:
    """(seq_len, 21, 3) → (seq_len, 73) via canonical feature extractor."""
    return np.array(
        [extract_hand_features(frame) for frame in coords],
        dtype=np.float32,
    )


def _safe_reassemble(
    right_coords: np.ndarray,
    left_coords: np.ndarray,
    orig_seq: np.ndarray,
) -> np.ndarray:
    """Reassemble, but preserve zeros for any hand that was absent in
    the original sequence.  This prevents the ghost-hand bug."""
    r_pres, l_pres = _get_presence(orig_seq)

    right_feat = _recompute(right_coords) if r_pres else np.zeros(
        (orig_seq.shape[0], HAND_SIZE), dtype=np.float32)
    left_feat = _recompute(left_coords) if l_pres else np.zeros(
        (orig_seq.shape[0], HAND_SIZE), dtype=np.float32)

    return np.concatenate([right_feat, left_feat], axis=1)


# ──────────────────────────────────────────────────────────────────────
# Augmentation strategies (all absence-aware)
# ──────────────────────────────────────────────────────────────────────

def aug_jitter(seq: np.ndarray) -> np.ndarray:
    """Add Gaussian noise to present hands only."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    if r_pres:
        rc = rc + np.random.normal(0, 0.005, rc.shape).astype(np.float32)
    if l_pres:
        lc = lc + np.random.normal(0, 0.005, lc.shape).astype(np.float32)
    return _safe_reassemble(rc, lc, seq)


def aug_heavy_jitter(seq: np.ndarray) -> np.ndarray:
    """Heavier noise — simulates noisy webcam / low-light."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    if r_pres:
        rc = rc + np.random.normal(0, 0.012, rc.shape).astype(np.float32)
    if l_pres:
        lc = lc + np.random.normal(0, 0.012, lc.shape).astype(np.float32)
    return _safe_reassemble(rc, lc, seq)


def aug_scale(seq: np.ndarray) -> np.ndarray:
    """Uniform scale perturbation per present hand."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    if r_pres:
        rc = rc * np.random.uniform(0.90, 1.10)
    if l_pres:
        lc = lc * np.random.uniform(0.90, 1.10)
    return _safe_reassemble(rc, lc, seq)


def aug_anisotropic_scale(seq: np.ndarray) -> np.ndarray:
    """Non-uniform per-axis scale — simulates different hand proportions."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    for coords, present in ((rc, r_pres), (lc, l_pres)):
        if present:
            coords[..., 0] *= np.random.uniform(0.88, 1.12)
            coords[..., 1] *= np.random.uniform(0.88, 1.12)
            coords[..., 2] *= np.random.uniform(0.92, 1.08)
    return _safe_reassemble(rc, lc, seq)


def aug_posture_offset(seq: np.ndarray) -> np.ndarray:
    """Static offset — simulates different hand position in view."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    if r_pres:
        rc = rc + np.random.normal(0, 0.015, rc.shape[1:]).astype(np.float32)
    if l_pres:
        lc = lc + np.random.normal(0, 0.015, lc.shape[1:]).astype(np.float32)
    return _safe_reassemble(rc, lc, seq)


def aug_time_warp(seq: np.ndarray) -> np.ndarray:
    """Warp temporal axis — simulates faster/slower gesture."""
    n_frames = seq.shape[0]
    anchors = np.linspace(0, n_frames - 1, num=5)
    warped = anchors + np.random.normal(0, 1.0, anchors.shape)
    warped = np.clip(warped, 0, n_frames - 1)
    warped[0], warped[-1] = 0, n_frames - 1
    warped = np.sort(warped)

    old_indices = np.linspace(0, n_frames - 1, num=n_frames)
    new_indices = np.interp(old_indices, np.linspace(0, n_frames - 1, len(warped)), warped)
    new_indices = np.clip(new_indices, 0, n_frames - 1)

    warped_seq = np.zeros_like(seq)
    for feat in range(seq.shape[1]):
        warped_seq[:, feat] = np.interp(new_indices, old_indices, seq[:, feat])
    return warped_seq


def aug_rotation_2d(seq: np.ndarray) -> np.ndarray:
    """Small 2D rotation in x-y plane for present hands."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    angle = np.random.uniform(-0.15, 0.15)
    cos_a, sin_a = np.cos(angle), np.sin(angle)

    for coords, present in ((rc, r_pres), (lc, l_pres)):
        if present:
            x, y = coords[..., 0].copy(), coords[..., 1].copy()
            coords[..., 0] = x * cos_a - y * sin_a
            coords[..., 1] = x * sin_a + y * cos_a

    return _safe_reassemble(rc, lc, seq)


def aug_rotation_3d(seq: np.ndarray) -> np.ndarray:
    """Small 3D rotation — simulates camera tilt."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    ax = np.random.uniform(-0.10, 0.10)
    ay = np.random.uniform(-0.10, 0.10)
    az = np.random.uniform(-0.10, 0.10)
    Rx = np.array([[1, 0, 0], [0, np.cos(ax), -np.sin(ax)], [0, np.sin(ax), np.cos(ax)]])
    Ry = np.array([[np.cos(ay), 0, np.sin(ay)], [0, 1, 0], [-np.sin(ay), 0, np.cos(ay)]])
    Rz = np.array([[np.cos(az), -np.sin(az), 0], [np.sin(az), np.cos(az), 0], [0, 0, 1]])
    R = Rz @ Ry @ Rx

    for coords, present in ((rc, r_pres), (lc, l_pres)):
        if present:
            orig_shape = coords.shape
            coords[:] = (coords.reshape(-1, 3) @ R.T).reshape(orig_shape)

    return _safe_reassemble(rc, lc, seq)


def aug_speed_perturb(seq: np.ndarray) -> np.ndarray:
    """Re-interpolate to simulate speed variation."""
    n = seq.shape[0]
    rate = np.random.uniform(0.85, 1.15)
    new_len = max(int(n * rate), n // 2)
    indices = np.linspace(0, n - 1, new_len)
    resampled = np.zeros((new_len, seq.shape[1]), dtype=np.float32)
    for feat in range(seq.shape[1]):
        resampled[:, feat] = np.interp(indices, np.arange(n), seq[:, feat])
    final = np.zeros_like(seq)
    for feat in range(seq.shape[1]):
        final[:, feat] = np.interp(np.linspace(0, new_len - 1, n), np.arange(new_len), resampled[:, feat])
    return final


def aug_frame_drop(seq: np.ndarray) -> np.ndarray:
    """Interpolate over 1-3 dropped frames — simulates tracking dropout."""
    result = seq.copy()
    n = result.shape[0]
    n_drop = random.randint(1, min(3, n - 2))
    drop_idxs = sorted(random.sample(range(1, n - 1), n_drop))

    for idx in drop_idxs:
        prev, nxt = max(0, idx - 1), min(n - 1, idx + 1)
        result[idx] = result[prev] * 0.5 + result[nxt] * 0.5

    # Light noise only on present hands
    r_pres, l_pres = _get_presence(seq)
    noise = np.random.normal(0, 0.002, result.shape).astype(np.float32)
    if not r_pres:
        noise[:, :HAND_SIZE] = 0.0
    if not l_pres:
        noise[:, HAND_SIZE:] = 0.0
    result = result + noise
    return result


def aug_finger_perturb(seq: np.ndarray) -> np.ndarray:
    """Aggressively perturb 1-2 random fingers on present hands."""
    rc, lc = _split_hands(seq)
    r_pres, l_pres = _get_presence(seq)
    finger_groups = [(1, 5), (5, 9), (9, 13), (13, 17), (17, 21)]

    for coords, present in ((rc, r_pres), (lc, l_pres)):
        if present:
            chosen = random.sample(finger_groups, k=random.randint(1, 2))
            for start, end in chosen:
                coords[:, start:end, :] += np.random.normal(
                    0, 0.02, coords[:, start:end, :].shape
                ).astype(np.float32)

    return _safe_reassemble(rc, lc, seq)


def aug_temporal_shift(seq: np.ndarray) -> np.ndarray:
    """Shift sequence ±1-3 frames with edge padding."""
    n = seq.shape[0]
    shift = random.randint(-3, 3)
    if shift == 0:
        shift = 1
    result = np.zeros_like(seq)
    if shift > 0:
        result[shift:] = seq[:n - shift]
        result[:shift] = seq[0]
    else:
        result[:n + shift] = seq[-shift:]
        result[n + shift:] = seq[-1]
    return result


def aug_hand_swap(seq: np.ndarray) -> np.ndarray:
    """Swap Right↔Left hand slots AND invert x-coordinates.
    For single-handed signs this teaches the model to recognise the
    gesture regardless of which hand performs it."""
    r_pres, l_pres = _get_presence(seq)
    # Only useful when exactly one hand is present
    if r_pres == l_pres:
        # Both present or both absent — fall back to jitter
        return aug_jitter(seq)

    result = np.zeros_like(seq)
    # Swap the slots
    result[:, :HAND_SIZE] = seq[:, HAND_SIZE:]
    result[:, HAND_SIZE:] = seq[:, :HAND_SIZE]

    # Invert x-coordinates in the swapped slots for anatomical mirroring
    # Right hand coords are cols 0:63, left hand coords are cols 73:136
    # After swap, the previously-present hand is now in the other slot
    # We need to invert x (every 3rd value starting at 0) in the coords
    for offset in (0, HAND_SIZE):
        block = result[:, offset:offset + COORDS_SIZE].reshape(-1, 21, 3)
        block[..., 0] = -block[..., 0]
        result[:, offset:offset + COORDS_SIZE] = block.reshape(-1, COORDS_SIZE)

    # Recompute features properly for the hand that has data
    r_pres_new, l_pres_new = _get_presence(result)
    rc_new, lc_new = _split_hands(result)

    right_feat = _recompute(rc_new) if r_pres_new else np.zeros(
        (seq.shape[0], HAND_SIZE), dtype=np.float32)
    left_feat = _recompute(lc_new) if l_pres_new else np.zeros(
        (seq.shape[0], HAND_SIZE), dtype=np.float32)

    return np.concatenate([right_feat, left_feat], axis=1)


def aug_combined(seq: np.ndarray) -> np.ndarray:
    """Apply random subset of augmentations for maximum diversity."""
    strategies = [aug_jitter, aug_scale, aug_posture_offset, aug_time_warp,
                  aug_rotation_2d, aug_speed_perturb, aug_heavy_jitter,
                  aug_rotation_3d, aug_anisotropic_scale, aug_finger_perturb,
                  aug_temporal_shift]
    chosen = random.sample(strategies, k=random.randint(2, 5))
    result = seq.copy()
    for fn in chosen:
        result = fn(result)
    return result


ALL_AUGMENTATIONS = [
    aug_jitter,
    aug_heavy_jitter,
    aug_scale,
    aug_anisotropic_scale,
    aug_posture_offset,
    aug_time_warp,
    aug_rotation_2d,
    aug_rotation_3d,
    aug_speed_perturb,
    aug_frame_drop,
    aug_finger_perturb,
    aug_temporal_shift,
    aug_hand_swap,       # critical: teaches hand-invariance
    aug_combined,
]

# ──────────────────────────────────────────────────────────────────────
# Synthetic data generation
# ──────────────────────────────────────────────────────────────────────

def generate_synthetic_data(dyna2_dir: Path, target: int = TARGET_SAMPLES) -> None:
    """For every class folder in *dyna2_dir*, generate augmented .npy
    files until the folder has at least *target* samples."""

    class_dirs = sorted(
        p for p in dyna2_dir.iterdir()
        if p.is_dir() and p.name != "dynamic_dataset"
    )

    if not class_dirs:
        print("No class folders to augment.")
        return

    print(f"\n{'='*60}")
    print(f"  SYNTHETIC DATA GENERATION -- target >= {target} per class")
    print(f"{'='*60}")

    for label_dir in class_dirs:
        label = label_dir.name
        all_files = list(label_dir.glob("*.npy"))
        originals = [f for f in all_files if "_synth_" not in f.name]
        if not originals:
            originals = all_files
        count = len(all_files)

        if count == 0:
            print(f"  [!] {label}: 0 originals -- skipping (no base data)")
            continue

        if count >= target:
            print(f"  [OK] {label}: already has {count} samples")
            continue

        needed = target - count
        print(f"  >> {label}: {count} total ({len(originals)} originals) -> synthesizing {needed} more ...")

        for i in range(needed):
            base_file = random.choice(originals)
            seq = np.load(base_file)

            aug_fn = ALL_AUGMENTATIONS[i % len(ALL_AUGMENTATIONS)]
            try:
                new_seq = aug_fn(seq)
            except Exception:
                new_seq = aug_jitter(seq)

            if new_seq.shape != seq.shape:
                new_seq = aug_jitter(seq)

            new_path = label_dir / f"{label}_synth_{uuid.uuid4().hex[:8]}.npy"
            np.save(new_path, new_seq.astype(np.float32))

        final_count = len(list(label_dir.glob("*.npy")))
        print(f"       -> {label} now has {final_count} samples")

    print(f"\n{'='*60}")
    print("  Synthetic data generation complete!")
    print(f"{'='*60}\n")


# ──────────────────────────────────────────────────────────────────────
# Training on dyna_2
# ──────────────────────────────────────────────────────────────────────

def load_dyna2_dataset(dyna2_dir: Path, seq_len: int = SEQUENCE.seq_len):
    """Load all .npy samples from every class folder inside dyna_2."""
    X, y = [], []
    skipped = 0

    label_dirs = sorted(
        p for p in dyna2_dir.iterdir()
        if p.is_dir() and p.name != "dynamic_dataset"
    )

    for label_dir in label_dirs:
        label = label_dir.name
        files = list(label_dir.glob("*.npy"))
        loaded = 0

        for fp in files:
            seq = np.load(fp)
            if seq.shape[0] != seq_len:
                skipped += 1
                continue
            X.append(seq)
            y.append(label)
            loaded += 1

        print(f"  {label}: loaded {loaded} samples")

    if not X:
        raise ValueError("No valid samples found!")

    print(f"\n  Total loaded: {len(X)}  |  Skipped: {skipped}")
    return np.array(X, dtype=np.float32), np.array(y)


def train_on_dyna2(dyna2_dir: Path) -> None:
    """Train the gesture model on the full dyna_2 dataset."""
    from sign_language.gesture_model import GestureClassifier

    print(f"\n{'='*60}")
    print("  LOADING DYNA_2 DATASET")
    print(f"{'='*60}")

    X, y = load_dyna2_dataset(dyna2_dir)

    unique, counts = np.unique(y, return_counts=True)
    print(f"\n  Classes: {len(unique)}")
    print(f"  Input shape: {X.shape}")
    print(f"  Class distribution:")
    for cls, cnt in zip(unique, counts):
        print(f"    {cls}: {cnt}")

    print(f"\n{'='*60}")
    print("  TRAINING MODEL")
    print(f"{'='*60}\n")

    GestureClassifier.train(X, y)


# ──────────────────────────────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────────────────────────────

def main() -> None:
    dyna2 = DYNA2_DIR
    if not dyna2.exists():
        raise FileNotFoundError(f"dyna_2 folder not found at: {dyna2}")

    print(f"Working with: {dyna2}")

    # Step 1: Generate synthetic data for ALL class folders
    generate_synthetic_data(dyna2)

    # Step 2: Train on all folders
    train_on_dyna2(dyna2)


if __name__ == "__main__":
    main()
