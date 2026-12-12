"""Shared vocabulary loading and token sanitization.

Recognisable signs are read dynamically from the loaded model's LabelEncoder
so no class counts or labels are hardcoded. Signable avatar tokens are loaded
from ``vocabulary.json`` so backend glossing and the frontend share one list.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Iterable

import joblib

from .config import PATHS

_VOCAB_PATH = Path(__file__).resolve().parent / "vocabulary.json"


def load_signable_tokens(vocab_path: Path = _VOCAB_PATH) -> list[str]:
    """Load the ordered list of avatar-playable word gloss tokens."""
    data = json.loads(vocab_path.read_text(encoding="utf-8"))
    return [str(t) for t in data.get("signable_tokens", [])]


def load_recognisable_signs(label_encoder_path: Path = PATHS.label_encoder) -> list[str]:
    """Read recognisable class labels dynamically from the saved LabelEncoder."""
    if not label_encoder_path.exists():
        return []
    encoder = joblib.load(label_encoder_path)
    return [str(cls) for cls in getattr(encoder, "classes_", [])]


def is_fingerspell_or_digit(token: str) -> bool:
    return bool(re.fullmatch(r"[A-Z0-9]", token))


def sanitize_gloss_tokens(
    raw_tokens: Iterable[object],
    signable_token_set: set[str] | frozenset[str],
) -> tuple[list[str], list[str]]:
    """Normalize arbitrary gloss tokens into playable tokens while tracking
    words that had to be fingerspelled because no dedicated word sign exists.

    Digits (e.g. "10" or "0"-"9") are preserved as single-digit tokens rather
    than stripped, so numbers never vanish.
    """
    output: list[str] = []
    unsupported_words: list[str] = []

    for entry in raw_tokens:
        normalized = re.sub(r"[-\s]+", "_", str(entry or "").strip().upper())
        token = re.sub(r"[^A-Z0-9_]", "", normalized)
        if not token:
            continue

        if token in signable_token_set or is_fingerspell_or_digit(token):
            output.append(token)
            continue

        # Multi-digit number (e.g. "10") -> keep digits individually
        if token.isdigit():
            for digit in token:
                output.append(digit)
            unsupported_words.append(token)
            continue

        # Unknown word -> record as unsupported and expand to fingerspelling
        clean_word = token.replace("_", "")
        if clean_word:
            if len(clean_word) > 1 and clean_word not in unsupported_words:
                unsupported_words.append(clean_word)
            for ch in clean_word:
                output.append(ch)

    return output, unsupported_words
