# Sign Language Interpreter (SLI) — Technical Context

> **Purpose of this document**: Technical reference for `d:\I041_HARSHIL\SLI`. Covers system features, tech stack, architecture, data formats, file roles, and algorithms used.

---

## 1. Project Overview & Features

**SLI** is a real-time, camera-based sign language interpreter supporting free-form conversation using Indian Sign Language (ISL).

### Key Capabilities
1. **52-Class Dynamic & Static Gesture Recognition**:
   - **Digits (10)**: `0`–`9`
   - **Alphabet (26)**: `A`–`Z` (finger-spelling)
   - **Words (16)**: `ACCIDENT`, `ATTACK`, `BIKE`, `CAR`, `CYCLE`, `DAUGHTER`, `DRINK`, `HELP`, `HOUSE`, `KIDNAP`, `MAN`, `MARKET`, `NO`, `PULL`, `PUSH`, `THEFT`
2. **Two-Handed + Hand-Invariant Recognition**:
   - Tracks up to 2 hands simultaneously via MediaPipe.
   - Single-handed signs are augmented with slot-swapping (`Right ↔ Left` + `x = -x` mirroring).
   - Absent hands are strictly zero-filled (`0.0`).
3. **Real-Time Signal Stabilization & Finger-Spelling Assembly**:
   - Exponential Moving Average (EMA) smoothing reduces landmark jitter.
   - Sliding-window confidence gating + consensus voting prevents flickering predictions.
   - Consecutive single-character predictions merge into spelled words via `SentenceBuilder`, while multi-character labels append as full words.
4. **Offline Dataset & Training Tooling**:
   - Webcam sequence collector, manifest synchronizer, 14-strategy absence-aware synthetic data generator, and training pipeline.

---

## 2. Tech Stack

| Layer | Technologies & Libraries |
|---|---|
| **Language** | Python 3.10+ (tested on Python 3.13) |
| **Computer Vision & Capture** | `opencv-python`, `mediapipe` (`HandLandmarker` task via `hand_landmarker.task`) |
| **Deep Learning** | `tensorflow` / Keras (`Conv1D`, `BatchNormalization`, `Bidirectional(LSTM)`, custom registered layers, `@tf.function` traced inference) |
| **Numerical & ML Utilities** | `numpy`, `scikit-learn`, `joblib`, `pandas` |
| **Backend API** | `fastapi`, `uvicorn[standard]`, `pydantic`, `python-dotenv` |
| **Client Networking** | `requests` (persistent `requests.Session` on daemon threads) |
| **Asset Versioning** | Git LFS (`*.pkl`, `*.task` in `.gitattributes`) |

---

## 3. System Architecture

The codebase follows a **decoupled client-server architecture** backed by a framework-agnostic core domain package (`sign_language/`).

### High-Level Architecture Diagram

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ CLIENT: app/ (OpenCV Webcam Loop — python -m app.main)                     │
│                                                                            │
│  Webcam (camera.py)                                                        │
│     │                                                                      │
│     ▼                                                                      │
│  HandLandmarkerService (landmarker.py + hand_landmarker.task)              │
│     │  21 3D landmarks/hand + handedness                                   │
│     ▼                                                                      │
│  extract_hand_features (features.py) ──► FeatureSmoother (smoothing.py)    │
│     │  (146,) per frame                   EMA alpha=0.5                    │
│     ▼                                                                      │
│  Sliding Buffer deque(maxlen=30) ──► every 3 frames (async thread)         │
│                                            │                               │
│  PredictionStabilizer ◄────────────────────┼──── HttpPredictionClient      │
│  (conf >= 0.50, 4-vote window)             │     (prediction_client.py)    │
│     │                                      │                               │
│     ▼                                      │                               │
│  SentenceBuilder ──► hud.py                │                               │
└────────────────────────────────────────────┼───────────────────────────────┘
                                             │ HTTP (localhost:8000)
┌────────────────────────────────────────────┼───────────────────────────────┐
│ BACKEND: server/ (FastAPI — uvicorn server.main:app)                       │
│                                            ▼                               │
│  POST /predict ────► GesturePredictorService ──► GestureClassifier         │
│                         (gesture_predictor.py)   (@tf.function +           │
│                                                   gesture_lstm.keras +     │
│                                                   label_encoder.pkl)       │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Directory Layout & File Roles

### Root Files
| File | Role |
|---|---|
| `gesture_lstm.keras` | Trained v2 semantic Keras model (`gesture_semantic_v2`, 52 classes). |
| `label_encoder.pkl` | Pickled `sklearn.preprocessing.LabelEncoder` mapping class indices `0..51` ↔ string labels. |
| `hand_landmarker.task` | Pretrained MediaPipe HandLandmarker model asset. |
| `requirements.txt` | Python dependencies. |
| `.env.example` / `.env` | Environment template / local secrets (`GROQ_API_KEY`). `.env` is gitignored. |
| `.gitignore` | Ignores `__pycache__/`, `.env`, venvs, `dynamic_dataset/`, `dyna_2/`, archives, `gesture_model.pkl`, `*.log`. |
| `.gitattributes` | Configures Git LFS for `*.pkl` and `*.task`. |
| `Readme.md` | User & developer setup, controls, architecture, and training documentation. |

### `sign_language/` — Core Domain Library
| File | Key Symbols & Role |
|---|---|
| `config.py` | Frozen dataclasses: `FeatureConfig` (`FEATURES`: 21 landmarks, 3 coords, 10 `joint_angle_groups`, 73/hand, 146/frame), `SequenceConfig` (`SEQUENCE`: `seq_len=30`, `no_hand_reset_limit=10`), `ModelPaths` (`PATHS`), `InferenceConfig` (`INFERENCE`: `confidence_threshold=0.50`, `stable_window=4`, `predict_every_n_frames=3`, `smoothing_alpha=0.5`), `ServerConfig` (`SERVER`: `http://localhost:8000`). |
| `features.py` | Single source of truth for hand feature extraction: `calculate_angle`, `extract_hand_features`, `landmarks_to_coords`. |
| `landmarker.py` | `HandLandmarkerService` context manager wrapping `mp.tasks.vision.HandLandmarker` (`num_hands=2`). Outputs 146-dim frame vector (`right[73] + left[73]`), zero-filling absent hands. |
| `smoothing.py` | `FeatureSmoother`: per-frame Exponential Moving Average (`alpha=0.5`) and `last` cache. |
| `stabilizer.py` | `PredictionStabilizer`: filters predictions below `confidence_threshold` and emits a label only when it appears `stable_window` times in the rolling `deque(maxlen=4)`. |
| `sentence.py` | `SentenceBuilder`: appends whole words, merges consecutive 1-char signs into spelled words (extend guard `len <= 10`), handles `delete_last()` with `"DELETED_LOCK"` repeat guard, and `reset_repeat_guard()`. |
| `gesture_model.py` | Custom Keras layers (`FingertipDistances`, `TemporalDerivatives`, `AttentionPooling`), `_build_architecture`, and `GestureClassifier` (`load`, `warm_up`, `@tf.function` `predict`, `train`). |
| `prediction_client.py` | `PredictionClient` ABC and `HttpPredictionClient` (async daemon-threaded `requests.Session` calls to `/predict`). |
| `camera.py` | `open_camera(index=0)`: tries `cv2.CAP_DSHOW` first on `win32`, falls back to default `VideoCapture`. |
| `dataset.py` | `SequenceDataset`: saves `(30, 146)` `.npy` samples + `manifest.csv` rows and loads all sequences for `tools/train.py`. |
| `augmentation.py` | Legacy augmentation helper (`augment_sequence`, `balance_dataset`) used by `tools/balance_dataset.py`. |

### `server/` — FastAPI Inference Backend
| File | Key Symbols & Role |
|---|---|
| `main.py` | Loads `.env`, instantiates `FastAPI`, `predictor = GesturePredictorService()`, exposes `POST /predict`. |
| `schemas.py` | Pydantic models: `PredictRequest(sequence)`, `PredictResponse(prediction, confidence)`. |
| `gesture_predictor.py` | `GesturePredictorService`: loads `GestureClassifier.load()`, runs `warm_up(30, 146)`, exposes `is_ready` and `predict()`. |

### `app/` — Live Webcam Developer Client
| File | Key Symbols & Role |
|---|---|
| `main.py` | Entry point calling `LiveInterpreterApp().run()`. |
| `live_interpreter.py` | `LiveInterpreterApp`: orchestrates capture, `cv2.flip(frame, 1)`, MediaPipe detection, EMA smoothing, 30-frame buffer, throttled async prediction, 10-frame no-hand grace period, `PredictionStabilizer`, `SentenceBuilder`, and keyboard controls (`C`, `D`/`Backspace`/`Delete`, `Esc`). |
| `hud.py` | `draw_hand_landmarks`, `draw_hud`: renders green landmark dots, stabilized prediction, current sentence (`last_n=6`), and controls bar. |

### `tools/` — Offline Data & Training CLIs
| File | Role |
|---|---|
| `augment_and_train_dyna2.py` | Primary v4 training pipeline targeting `dyna_2/`: enforces absent-hand zero-preservation, applies 14 augmentation strategies (including `aug_hand_swap`) up to `TARGET_SAMPLES = 1000` per class across all 52 classes, and calls `GestureClassifier.train(X, y)`. |
| `collect_dataset.py` | Interactive webcam recorder saving 30-frame `(30, 146)` `.npy` samples via `SequenceDataset`. |
| `balance_dataset.py` | Legacy CLI topping up `PATHS.dataset_dir` (`dynamic_dataset/`) to 500 samples. |
| `train.py` | Legacy CLI loading `SequenceDataset` (`dynamic_dataset/`) and calling `GestureClassifier.train(X, y)`. |
| `sync_dataset.py` | CLI validating `.npy` files (`(30, 146)`, no NaNs), importing external folders (`--import-from`), and reconciling `manifest.csv`. |

---

## 5. Algorithms & Model Details

- **Spatial features `(30, 146)`**: 21 wrist-centered, max-distance-normalized `(x, y, z)` coordinates + 10 joint bend angles per hand; absent hands remain `0.0`.
- **Neural network (`gesture_semantic_v2`)**: `FingertipDistances` (`146 → 166`) → `TemporalDerivatives` (`166 → 498`) → `Conv1D(128, 1)` → parallel `Conv1D(64, 3)` & `Conv1D(64, 5)` → `Bidirectional(LSTM(96, return_sequences=True))` → `AttentionPooling` → `Dense(128)` → `Dense(64)` → `Dense(52, softmax)`.
- **Benchmark**: Recorded on `dyna_2/` (1,000 samples/class, random split after augmentation) at 97.57% test accuracy (`0.8068` test loss) and ~11.93 ms avg CPU inference latency.
