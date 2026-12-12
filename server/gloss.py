"""English/multilingual text to ISL gloss conversion service.

Uses the Groq chat model configured by ``GLOSS_MODEL`` as primary online
translator, with deterministic offline ISL grammar rules as automatic fallback.
"""
from __future__ import annotations

import json
import os
import re
from typing import Iterable

from fastapi import HTTPException

from sign_language.vocabulary import load_signable_tokens, sanitize_gloss_tokens

from .schemas import GlossResponse

DEFAULT_GLOSS_MODEL = "openai/gpt-oss-20b"
GLOSS_TIMEOUT_S = 2.8
MAX_GLOSS_CHARS = 1000


def build_system_instruction(supported_tokens: list[str]) -> str:
    return (
        "You are an expert Indian Sign Language (ISL) interpreter. "
        "You convert English text into an ordered list of ISL gloss tokens for a signing avatar.\n\n"
        "# ISL GRAMMAR (apply strictly, in this order)\n"
        "1. TEMPORAL FIRST: time words (TODAY, YESTERDAY, TOMORROW, NOW, LATER, MORNING, NIGHT, TIME, ...) come first.\n"
        "2. SOV ORDER: then SUBJECT, then OBJECT, then VERB. Drop articles (a, an, the), copulas (is, am, are, was, were, be), and auxiliaries (do, does, will, have).\n"
        "3. NEGATION LAST-ISH: negation words (NOT, NO, NEVER) go at the END of the clause, after the verb.\n"
        "4. WH-QUESTIONS AT THE VERY END: question words (WHAT, WHY, WHEN, WHERE, WHO, HOW, WHICH, HOW_MUCH, HOW_MANY) always come last.\n"
        'Example: "Where did you go yesterday?" -> ["TIME","YOU","GO","WHERE"].\n'
        'Example: "I do not understand" -> ["I","UNDERSTAND","NO"].\n\n'
        "# VOCABULARY (prefer tokens from this exact list)\n"
        f"{json.dumps(supported_tokens)}\n\n"
        "# MAPPING RULES\n"
        '- If an input word is not in the list, map it to the CLOSEST supported synonym. Examples: "automobile"->"CAR", "vehicle"->"CAR", "sick"/"ill"/"hurt"->"PAIN", "instructor"/"professor"->"TEACHER", "buy"/"purchase"->"TAKE", "physician"->"DOCTOR", "kid"->"CHILD", "cellphone"->"MOBILE", "restroom"/"washroom"->"TOILET", "cash"->"MONEY", "cannot"->"NO", "injured"->"PAIN", "have"->"KEEP".\n'
        '- Pronouns have dedicated signs: "I"/"me"/"myself"/"we"/"us" -> "I"; "my"/"mine"/"our" -> "MY"; "you" -> "YOU"; "your"/"yours" -> "YOUR". Third person "he"/"she"/"they"/"him"/"her" -> "PERSON".\n'
        '- "good morning" -> ["GOOD","MORNING"]; "love"/"loves"/"loved" -> "LOVE"; "meet"/"met"/"meeting" -> "MEET".\n'
        "- Multi-word signs must use the underscore form: THANK_YOU, HOW_MUCH, HOW_MANY, COME_IN, GO_OUT, NEED_HELP, WAIT_MINUTE.\n"
        "- NUMBERS: Keep digits as individual numeric tokens (e.g. \"10\" -> \"1\", \"0\"). Never drop numbers.\n"
        '- PROPER NOUNS & UNKNOWNS: if a word is a person\'s name (e.g. "Amit") or has no supported equivalent, output the uppercase word or individual uppercase letters.\n'
        "- Never output lowercase, punctuation, or empty strings.\n\n"
        "# OUTPUT\n"
        'Return ONLY a JSON array of strings, e.g. ["YOU","HOME","GO"]. No explanation, no markdown.'
    )


# ──────────────────────────────────────────────────────────────────────
# Deterministic offline ISL rule engine (Python fallback)
# ──────────────────────────────────────────────────────────────────────

_CONTRACTIONS = {
    "what's": "what is", "whats": "what is",
    "where's": "where is", "wheres": "where is",
    "how's": "how is", "hows": "how is",
    "who's": "who is", "whos": "who is",
    "it's": "it is", "that's": "that is", "there's": "there is",
    "i'm": "i am", "im": "i am",
    "you're": "you are", "youre": "you are",
    "we're": "we are", "they're": "they are",
    "he's": "he is", "she's": "she is",
    "don't": "do not", "dont": "do not",
    "doesn't": "does not", "doesnt": "does not",
    "didn't": "did not", "didnt": "did not",
    "can't": "cannot", "cant": "cannot",
    "won't": "will not", "wont": "will not",
    "isn't": "is not", "isnt": "is not",
    "aren't": "are not", "arent": "are not",
    "wasn't": "was not", "wasnt": "was not",
    "weren't": "were not", "werent": "were not",
    "haven't": "have not", "havent": "have not",
    "hasn't": "has not", "hasnt": "has not",
    "hadn't": "had not", "hadnt": "had not",
    "wouldn't": "would not", "couldn't": "could not", "shouldn't": "should not",
}

_SYNONYMS = {
    "automobile": "car", "vehicle": "car",
    "sick": "pain", "ill": "pain", "hurt": "pain", "hurts": "pain", "injured": "pain", "injury": "pain",
    "instructor": "teacher", "professor": "teacher",
    "buy": "take", "purchase": "take", "bought": "take",
    "physician": "doctor", "kid": "child", "kids": "child",
    "cellphone": "mobile", "restroom": "toilet", "washroom": "toilet",
    "cash": "money", "cannot": "no", "not": "no", "never": "no",
    "have": "keep", "has": "keep", "had": "keep",
}

_IRREGULAR_VERBS = {
    "went": "go", "gone": "go", "going": "go", "goes": "go",
    "ate": "eat", "eaten": "eat", "eating": "eat", "eats": "eat",
    "drank": "drink", "drunk": "drink", "drinking": "drink", "drinks": "drink",
    "saw": "see", "seen": "see", "seeing": "see", "sees": "see",
    "came": "come", "coming": "come", "comes": "come",
    "ran": "run", "running": "run", "runs": "run",
    "wrote": "write", "written": "write", "writing": "write", "writes": "write",
    "reading": "read", "reads": "read",
    "spoke": "talk", "spoken": "talk", "speaking": "talk", "speaks": "talk",
    "thought": "think", "thinking": "think", "thinks": "think",
    "took": "take", "taken": "take", "taking": "take", "takes": "take",
    "gave": "give", "given": "give", "giving": "give", "gives": "give",
    "knew": "know", "known": "know", "knowing": "know", "knows": "know",
    "slept": "sleep", "sleeping": "sleep", "sleeps": "sleep",
    "met": "meet", "meeting": "meet", "meets": "meet",
    "made": "make", "making": "make", "makes": "make",
    "felt": "feel", "feeling": "feel", "feels": "feel",
    "told": "tell", "telling": "tell", "tells": "tell",
    "worked": "work", "working": "work", "works": "work",
    "played": "play", "playing": "play", "plays": "play",
    "learned": "learn", "learning": "learn", "learns": "learn",
    "studied": "study", "studying": "study", "studies": "study",
    "helped": "help", "helping": "help", "helps": "help",
    "walked": "walk", "walking": "walk", "walks": "walk",
    "talked": "talk", "talking": "talk", "talks": "talk",
    "listened": "listen", "listening": "listen", "listens": "listen",
    "asked": "ask", "asking": "ask", "asks": "ask",
    "looked": "look", "looking": "look", "looks": "look",
    "opened": "open", "opening": "open", "opens": "open",
    "closed": "close", "closing": "close", "closes": "close",
    "started": "start", "starting": "start", "starts": "start",
    "stopped": "stop", "stopping": "stop", "stops": "stop",
    "liked": "like", "liking": "like", "likes": "like",
    "loved": "love", "loving": "love", "loves": "love",
    "wanted": "want", "wanting": "want", "wants": "want",
    "needed": "need", "needing": "need", "needs": "need",
    "brought": "bring", "bringing": "bring", "brings": "bring",
    "sent": "send", "sending": "send", "sends": "send",
    "received": "receive", "receiving": "receive", "receives": "receive",
    "kept": "keep", "keeping": "keep", "keeps": "keep",
    "used": "use", "using": "use", "uses": "use",
    "did": "do", "done": "do", "doing": "do", "does": "do",
    "tried": "try", "trying": "try", "tries": "try",
    "began": "begin", "begun": "begin", "beginning": "begin", "begins": "begin",
    "changed": "change", "changing": "change", "changes": "change",
    "remembered": "remember", "remembering": "remember", "remembers": "remember",
    "forgot": "forget", "forgotten": "forget", "forgetting": "forget", "forgets": "forget",
    "believed": "believe", "believing": "believe", "believes": "believe",
    "sat": "sit", "sitting": "sit", "sits": "sit",
    "stood": "stand", "standing": "stand", "stands": "stand",
}

_TIME_WORDS = {
    "yesterday", "today", "tomorrow", "now", "later", "before", "early",
    "morning", "afternoon", "evening", "night", "tonight", "time", "late",
}
_QUESTION_WORDS = {"what", "where", "when", "why", "who", "whom", "whose", "which", "how", "how_much", "how_many"}
_NEGATION_WORDS = {"not", "no", "never", "nothing", "nobody", "none", "cannot"}
_PRONOUN_MAP = {
    "i": "I", "me": "I", "myself": "I", "we": "I", "us": "I", "ourselves": "I",
    "my": "MY", "mine": "MY", "our": "MY", "ours": "MY",
    "you": "YOU", "your": "YOUR", "yours": "YOUR", "yourself": "YOUR",
    "he": "PERSON", "him": "PERSON", "she": "PERSON", "they": "PERSON", "them": "PERSON",
}
_STOPWORDS = {
    "a", "an", "the", "is", "am", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "to", "of", "for", "at", "by", "from", "with", "in", "on",
    "and", "or", "so", "than", "that", "will", "shall", "would", "should", "could",
    "may", "might", "must", "can", "his", "her", "hers", "their", "theirs",
}
_KNOWN_VERBS = {
    "go", "come", "eat", "drink", "see", "run", "write", "read", "take", "give",
    "know", "sleep", "meet", "make", "feel", "tell", "work", "play", "learn",
    "study", "help", "walk", "talk", "listen", "ask", "look", "open", "close",
    "start", "stop", "like", "love", "want", "need", "live", "bring", "stand",
    "sit", "wait", "send", "receive", "keep", "use", "do", "try", "begin",
    "change", "remember", "forget", "believe", "understand", "show", "answer", "finish",
}


def _lemmatize(word: str) -> str:
    w = word.lower()
    if w in _SYNONYMS:
        return _SYNONYMS[w]
    if w in _IRREGULAR_VERBS:
        return _IRREGULAR_VERBS[w]
    if w.endswith("ing") and len(w) > 5:
        base = w[:-3]
        if len(base) >= 3 and base[-1] == base[-2] and base[-1] not in ("l", "s"):
            base = base[:-1]
        return _SYNONYMS.get(base, base)
    if w.endswith("ed") and len(w) > 4:
        base = w[:-2]
        if base.endswith("i"):
            base = base[:-1] + "y"
        return _SYNONYMS.get(base, base)
    if w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        return w[:-1]
    return w


def offline_text_to_gloss(text: str, signable_tokens: Iterable[str]) -> tuple[list[str], list[str]]:
    """Deterministic rule-based English -> ISL gloss converter."""
    signable_set = frozenset(signable_tokens)
    cleaned = re.sub(r"[?!.,;]+", " ", text.strip())
    words = []
    for raw in cleaned.split():
        low = raw.lower()
        if low in _CONTRACTIONS:
            words.extend(_CONTRACTIONS[low].split())
        else:
            words.append(raw)

    # Merge multi-word expressions
    merged: list[str] = []
    i = 0
    while i < len(words):
        cur = re.sub(r"[^a-z0-9]", "", words[i].lower())
        nxt = re.sub(r"[^a-z0-9]", "", words[i + 1].lower()) if i + 1 < len(words) else ""
        if cur == "how" and nxt in ("many", "much"):
            merged.append(f"how_{nxt}")
            i += 2
        elif cur in ("thank", "thanks") and nxt == "you":
            merged.append("thank_you")
            i += 2
        elif cur == "come" and nxt == "in":
            merged.append("come_in")
            i += 2
        elif cur == "go" and nxt == "out":
            merged.append("go_out")
            i += 2
        elif cur == "need" and nxt == "help":
            merged.append("need_help")
            i += 2
        else:
            merged.append(words[i])
            i += 1

    # Pure fingerspelling run (e.g. "a b c")
    norm_alnum = [re.sub(r"[^a-z0-9]", "", w.lower()) for w in merged if re.sub(r"[^a-z0-9]", "", w.lower())]
    if norm_alnum and all(len(tok) == 1 and tok.isalpha() for tok in norm_alnum):
        return [tok.upper() for tok in norm_alnum], []

    time_toks, subj_toks, obj_toks, verb_toks, neg_toks, q_toks = [], [], [], [], [], []
    dropped_possessives = []
    for w in merged:
        low = re.sub(r"[^a-z0-9_]", "", w.lower())
        if not low:
            continue
        if low in ("his", "her", "hers", "their", "theirs"):
            dropped_possessives.append(low.upper())
            continue
        if low in _STOPWORDS and low not in _QUESTION_WORDS and low not in _NEGATION_WORDS and low not in _PRONOUN_MAP:
            continue
        if low in _TIME_WORDS:
            time_toks.append(low.upper())
        elif low in _QUESTION_WORDS:
            q_toks.append(low.upper())
        elif low in _NEGATION_WORDS:
            neg_toks.append("NO")
        elif low in _PRONOUN_MAP:
            subj_toks.append(_PRONOUN_MAP[low])
        else:
            lemma = _lemmatize(low)
            if lemma in _KNOWN_VERBS:
                verb_toks.append(lemma.upper())
            else:
                obj_toks.append(lemma.upper())

    ordered = time_toks + subj_toks + obj_toks + verb_toks + neg_toks + q_toks
    deduped: list[str] = []
    for tok in ordered:
        if not deduped or deduped[-1] != tok:
            deduped.append(tok)

    tokens, unsupported = sanitize_gloss_tokens(deduped, signable_set)
    for p in dropped_possessives:
        if p not in unsupported:
            unsupported.append(p)
    return tokens, unsupported


class GlossService:
    def __init__(self, api_key: str | None = None, model: str | None = None, timeout: float = GLOSS_TIMEOUT_S):
        self._api_key = (api_key if api_key is not None else os.environ.get("GROQ_API_KEY", "")).strip()
        self._model = (model if model is not None else os.environ.get("GLOSS_MODEL", DEFAULT_GLOSS_MODEL)).strip() or DEFAULT_GLOSS_MODEL
        self._timeout = timeout
        self._supported_tokens = load_signable_tokens()
        self._supported_set = frozenset(self._supported_tokens)
        self._client = None

    def _get_client(self):
        if self._client is None:
            from groq import Groq

            self._client = Groq(api_key=self._api_key, timeout=self._timeout, max_retries=0)
        return self._client

    def convert(self, text: str, language: str = "en") -> GlossResponse:
        cleaned = (text or "").strip()
        if not cleaned:
            raise HTTPException(status_code=400, detail="Text must not be empty.")
        if len(cleaned) > MAX_GLOSS_CHARS:
            raise HTTPException(status_code=413, detail=f"Text exceeds maximum length of {MAX_GLOSS_CHARS} characters.")

        lang = (language or "en").strip().lower()
        english_text = cleaned

        if not self._api_key:
            tokens, unsupported = offline_text_to_gloss(english_text, self._supported_set)
            return GlossResponse(
                tokens=tokens,
                unsupported_words=unsupported,
                mode="offline",
                english_text=english_text,
            )

        try:
            client = self._get_client()
            extra_kwargs = {"max_completion_tokens": 160}
            if "gpt-oss" in self._model:
                extra_kwargs["reasoning_effort"] = "low"

            # Typed non-English text is translated to English before glossing
            if lang and lang not in ("en", "english"):
                tr = client.chat.completions.create(
                    model=self._model,
                    messages=[
                        {"role": "system", "content": "Translate the user's message into clear, concise English. Output ONLY the English translation."},
                        {"role": "user", "content": cleaned},
                    ],
                    temperature=0,
                    **extra_kwargs,
                )
                translated = str(tr.choices[0].message.content or "").strip()
                if translated:
                    english_text = translated

            resp = client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": build_system_instruction(self._supported_tokens)},
                    {"role": "user", "content": english_text},
                ],
                temperature=0,
                **extra_kwargs,
            )
            raw = str(resp.choices[0].message.content or "").strip()
            # Strip optional markdown fences if model emits them
            raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE | re.DOTALL).strip()
            parsed = json.loads(raw)
            tokens, unsupported = sanitize_gloss_tokens(parsed, self._supported_set)
            if not tokens:
                raise ValueError("Model returned empty gloss tokens")

            return GlossResponse(
                tokens=tokens,
                unsupported_words=unsupported,
                mode="online",
                english_text=english_text,
            )
        except Exception:
            tokens, unsupported = offline_text_to_gloss(english_text, self._supported_set)
            return GlossResponse(
                tokens=tokens,
                unsupported_words=unsupported,
                mode="offline",
                english_text=english_text,
            )
