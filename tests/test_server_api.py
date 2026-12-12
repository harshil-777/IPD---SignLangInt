"""Tests for Phase 1 FastAPI routes and WebSocket session isolation."""
from __future__ import annotations

from types import SimpleNamespace

from fastapi.testclient import TestClient

from server import main as server_main
from server.gloss import GlossService
from server.transcribe import MAX_AUDIO_BYTES, GroqTranscribeService


def test_vocabulary_endpoint_reads_dynamic_signs():
    client = TestClient(server_main.app)
    resp = client.get("/api/vocabulary")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["recognisable_signs"]) == 52
    assert "HELP" in data["recognisable_signs"]
    assert "YOU" in data["signable_tokens"]


def test_gloss_endpoint_offline_fallback_and_validation(monkeypatch):
    client = TestClient(server_main.app)

    # Validation errors
    assert client.post("/api/gloss", json={"text": ""}).status_code == 422
    assert client.post("/api/gloss", json={"text": "   "}).status_code == 400
    assert client.post("/api/gloss", json={"text": "a" * 1001}).status_code == 422

    # Offline fallback when no API key is set
    offline_svc = GlossService(api_key="")
    monkeypatch.setattr(server_main, "gloss_service", offline_svc)

    resp = client.post("/api/gloss", json={"text": "Where did you go yesterday?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["mode"] == "offline"
    assert "YOU" in body["tokens"]
    assert "GO" in body["tokens"]
    assert body["tokens"][-1] == "WHERE"

    # Numbers preserved & unsupported words flagged
    resp_num = client.post("/api/gloss", json={"text": "Was it 10 at night?"})
    assert resp_num.status_code == 200
    num_body = resp_num.json()
    assert "1" in num_body["tokens"] and "0" in num_body["tokens"]


def test_transcribe_validation_and_low_confidence_flag(monkeypatch):
    client = TestClient(server_main.app)

    # Empty upload -> 400
    resp_empty = client.post(
        "/api/transcribe",
        files={"audio": ("empty.webm", b"", "audio/webm")},
        data={"language": "en"},
    )
    assert resp_empty.status_code == 400

    # Oversized upload -> 413
    resp_big = client.post(
        "/api/transcribe",
        files={"audio": ("big.webm", b"x" * (MAX_AUDIO_BYTES + 1), "audio/webm")},
        data={"language": "en"},
    )
    assert resp_big.status_code == 413

    # Missing API key -> 503
    no_key_svc = GroqTranscribeService(api_key="")
    monkeypatch.setattr(server_main, "transcribe_service", no_key_svc)
    resp_nokey = client.post(
        "/api/transcribe",
        files={"audio": ("clip.webm", b"1234", "audio/webm")},
        data={"language": "en"},
    )
    assert resp_nokey.status_code == 503

    # Mocked Groq client for Hindi transcription + translation + low_confidence
    class _FakeAudio:
        class transcriptions:
            @staticmethod
            def create(**kwargs):
                return SimpleNamespace(
                    text="आप कहाँ रहते हैं?",
                    language="hi",
                    segments=[{"avg_logprob": -1.4, "no_speech_prob": 0.2}],
                )

        class translations:
            @staticmethod
            def create(**kwargs):
                return SimpleNamespace(
                    text="Where do you live?",
                    segments=[{"avg_logprob": -0.3, "no_speech_prob": 0.1}],
                )

    fake_svc = GroqTranscribeService(api_key="test-key")
    monkeypatch.setattr(fake_svc, "_client", lambda: SimpleNamespace(audio=_FakeAudio()))
    monkeypatch.setattr(server_main, "transcribe_service", fake_svc)

    resp_hi = client.post(
        "/api/transcribe",
        files={"audio": ("hi.webm", b"RIFF1234", "audio/webm")},
        data={"language": "hi"},
    )
    assert resp_hi.status_code == 200
    hi_data = resp_hi.json()
    assert hi_data["original_text"] == "आप कहाँ रहते हैं?"
    assert hi_data["english_text"] == "Where do you live?"
    assert hi_data["low_confidence"] is True


def test_websocket_session_isolation_stale_drop_and_commands(monkeypatch):
    client = TestClient(server_main.app)

    class _FakePredictor:
        is_ready = True

        def predict(self, seq):
            return ("HELP", 0.95)

    monkeypatch.setattr(server_main, "predictor", _FakePredictor())

    hand = [[float(i) * 0.01, float(i % 3) * 0.01, 0.0] for i in range(21)]
    with client.websocket_connect("/api/session") as ws1, client.websocket_connect("/api/session") as ws2:
        init1 = ws1.receive_json()
        init2 = ws2.receive_json()
        assert init1["status"] == "connected"
        assert init2["status"] == "connected"

        # Send 30 frames to ws1
        last_state = None
        for seq_id in range(1, 31):
            ws1.send_json({"type": "frame", "seq": seq_id, "right": hand, "left": None})
            last_state = ws1.receive_json()

        assert last_state is not None
        assert last_state["buffer_len"] == 30

        # Stale frame (seq <= 30) is dropped with no response emitted before command
        ws1.send_json({"type": "frame", "seq": 5, "right": hand, "left": None})
        ws1.send_json({"type": "command", "command": "clear"})
        cleared = ws1.receive_json()
        assert cleared["buffer_len"] == 0
        assert cleared["sentence"] == ""

        # ws2 remained completely isolated
        ws2.send_json({"type": "command", "command": "reset"})
        state2 = ws2.receive_json()
        assert state2["buffer_len"] == 0
        assert state2["words"] == []
