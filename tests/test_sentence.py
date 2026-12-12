"""Tests for SentenceBuilder finger-spelling, numbers, and long names."""
from __future__ import annotations

from sign_language.sentence import SentenceBuilder


def test_sentence_builder_harry_requires_repeat_guard_reset():
    # Without a gap/reset between repeated 'R', repeat guard drops the second 'R'
    sb_no_reset = SentenceBuilder()
    for ch in "HARRY":
        sb_no_reset.add(ch)
    assert sb_no_reset.text() == "HARY"

    # With reset_repeat_guard() between repeated letters, HARRY is preserved
    sb = SentenceBuilder()
    for idx, ch in enumerate("HARRY"):
        if idx > 0 and ch == "HARRY"[idx - 1]:
            sb.reset_repeat_guard()
        sb.add(ch)
    assert sb.text() == "HARRY"


def test_sentence_builder_1100_repeat_digits():
    sb_no_reset = SentenceBuilder()
    for ch in "1100":
        sb_no_reset.add(ch)
    assert sb_no_reset.text() == "10"

    sb = SentenceBuilder()
    seq = "1100"
    for idx, ch in enumerate(seq):
        if idx > 0 and ch == seq[idx - 1]:
            sb.reset_repeat_guard()
        sb.add(ch)
    assert sb.text() == "1100"


def test_sentence_builder_long_names_split_after_limit():
    # _MAX_SPELLED_WORD_LEN is 10, with `<= 10` check allowing 11 chars before splitting
    sb = SentenceBuilder()
    long_name = "BARTHOLOMEWS"  # 12 characters, no consecutive duplicates
    for ch in long_name:
        sb.add(ch)
    assert sb.words == ["BARTHOLOMEW", "S"]


def test_sentence_builder_words_and_delete():
    sb = SentenceBuilder()
    sb.add("H")
    sb.add("I")
    sb.add("HELP")
    sb.add("CAR")
    assert sb.text() == "HI HELP CAR"

    sb.delete_last()
    assert sb.text() == "HI HELP"
    sb.clear()
    assert sb.text() == ""
