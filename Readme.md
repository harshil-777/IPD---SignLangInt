# Sign Language Interpreter (SLI)

For the two-PC dataset workflow, see the [INCLUDE handoff guide](INCLUDE_HANDOFF.md). Start with the video inventory before generating any synthetic training data.

A real-time, two-way sign language interpreter for conversation between a hearing person and a Deaf or speech-impaired person using Indian Sign Language (ISL).

---

## Key Features

- **52 Supported Classes**:
  - **Single Digits (10)**: `0` through `9`
  - **Alphabet (26)**: `A` through `Z`
  - **Words (16)**: `ACCIDENT`, `ATTACK`, `BIKE`, `CAR`, `CYCLE`, `DAUGHTER`, `DRINK`, `HELP`, `HOUSE`, `KIDNAP`, `MAN`, `MARKET`, `NO`, `PULL`, `PUSH`, `THEFT`
- **Semantic-Aware v2 Architecture**:
  - **Pairwise Fingertip Distances**: 10 Euclidean distance pairs per hand capture rotation-invariant finger postures.
  - **Temporal Derivatives (Velocity & Acceleration)**: 1st and 2nd order numerical derivatives separate static letter holds from moving word trajectories.
  - **Multi-Scale 1D Convolutions**: Parallel temporal kernels (widths 3 and 5) extract localized motion features.
  - **Attention Pooling**: Learns which frames across the 30-frame window carry the highest discriminative signal.
- **Hand-Invariance & Ghost-Hand Elimination**:
  - Single-handed gestures are augmented via slot-swapping and anatomical coordinate reflection (`x = -x`), enabling recognition with either the right or left hand.
  - Strict zero-preservation keeps absent hands at `0.0`.
- **High-Performance Inference**:
  - Forward pass compiled with `@tf.function`.

---

## Project Directory Structure

```text
SLI/
├── app/                          # OpenCV webcam developer client
│   ├── hud.py                    # On-screen display & landmark rendering
│   ├── live_interpreter.py       # Frame processing, smoothing & sentence loop
│   ├── main.py                   # Client entry point
│   └── __init__.py
├── server/                       # FastAPI prediction backend
│   ├── gesture_predictor.py      # Model loading, warmup, and prediction service
│   ├── schemas.py                # Pydantic request/response schemas
│   ├── main.py                   # FastAPI routes & server lifecycle
│   └── __init__.py
├── sign_language/                # Core domain logic (reusable, framework-agnostic)
│   ├── config.py                 # Centralized configuration (paths, thresholds, sequence len)
│   ├── features.py               # Hand landmark normalization & joint angle extraction
│   ├── landmarker.py             # MediaPipe HandLandmarker wrapper (supports 2 hands)
│   ├── gesture_model.py          # Semantic v2 Keras BiLSTM model, training & fast inference
│   ├── smoothing.py              # Exponential Moving Average (EMA) feature filter
│   ├── stabilizer.py             # Prediction debouncing & confidence gating
│   ├── sentence.py               # Sentence accumulation with repetition guards
│   ├── camera.py                 # Safe webcam capture context manager
│   ├── dataset.py                # Dataset sequence loading utilities
│   ├── augmentation.py           # Augmentation transformation helpers
│   ├── prediction_client.py      # Async HTTP client for server communication
│   └── __init__.py
├── tools/                        # Offline developer utilities & training scripts
│   ├── augment_and_train_dyna2.py# Full pipeline: absence-aware augmentation + model training
│   ├── collect_dataset.py        # Record new gesture sequences from webcam
│   ├── balance_dataset.py        # Balance sequence samples
│   ├── sync_dataset.py           # Reconcile dataset files with manifest.csv
│   ├── train.py                  # Standard dataset trainer
│   └── __init__.py
├── gesture_lstm.keras            # Trained semantic BiLSTM model (Keras format)
├── label_encoder.pkl             # LabelEncoder for the 52 gesture classes
├── hand_landmarker.task          # MediaPipe HandLandmarker model asset
├── requirements.txt              # Python dependencies
├── .env.example                  # Environment configuration template
├── .gitattributes                # Git LFS tracking configuration
├── .gitignore                    # Git ignore rules for datasets, cache, and env
└── Readme.md                     # Project documentation
```

---

## Setup

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux / macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

---

## Running (Developer OpenCV Client)

```bash
# 1. Start the backend server
uvicorn server.main:app --reload --port 8000

# 2. In a separate terminal, start the live interpreter
python -m app.main
```

### Controls

| Key | Action |
|:---:|:---|
| **`C`** | Clear the current sentence buffer |
| **`D`** / **`Backspace`** | Delete the last recorded character or word |
| **`Esc`** | Exit application |

---

## Retraining & Dataset Augmentation

```bash
# 1. Record new gesture sequences from webcam:
python -m tools.collect_dataset

# 2. Run absence-aware augmentation (up to 1,000 samples/class) and train the model:
python -m tools.augment_and_train_dyna2
```
