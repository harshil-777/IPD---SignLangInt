# Sign Language Incident Report Interpreter (SLI)

A real-time, AI-powered sign language interpreter that recognizes dynamic hand gestures (fingerspelled letters, digits, and emergency incident words) from a standard webcam feed. The system guides deaf and speech-impaired individuals through a structured First Information Report (FIR) questionnaire, stabilizing live gesture predictions and compiling them into formal legal incident reports using an LLM.

---

## 🌟 Key Features & What's New in v4

- **52 Supported Classes**:
  - **Single Digits (10)**: `0` through `9`
  - **ASL Alphabet (26)**: `A` through `Z`
  - **Emergency & Incident Words (16)**: `ACCIDENT`, `ATTACK`, `BIKE`, `CAR`, `CYCLE`, `DAUGHTER`, `DRINK`, `HELP`, `HOUSE`, `KIDNAP`, `MAN`, `MARKET`, `NO`, `PULL`, `PUSH`, `THEFT`
- **Semantic-Aware v2 Architecture**:
  - **Pairwise Fingertip Distances**: 10 Euclidean distance pairs per hand capture rotation-invariant finger postures, eliminating ambiguity between similar static handshapes (e.g., M vs. N, A vs. S vs. T, U vs. V).
  - **Temporal Derivatives (Velocity & Acceleration)**: 1st and 2nd order numerical derivatives allow the network to explicitly separate static letter holds (zero velocity) from moving word trajectories.
  - **Multi-Scale 1D Convolutions**: Parallel temporal kernels (widths 3 and 5) extract localized motion features.
  - **Attention Pooling**: Dynamically learns which frames across the 30-frame window carry the highest discriminative signal.
- **Hand-Invariance & Ghost-Hand Elimination**:
  - Single-handed gestures (letters, digits, one-handed words) are augmented via slot-swapping and anatomical coordinate reflection (`x = -x`), allowing seamless recognition whether performed with the **right or left hand**.
  - Strict zero-preservation guarantees absent hands remain 0.0, preventing phantom hand noise.
- **High-Performance Inference**:
  - Forward pass compiled with `@tf.function`, delivering **~11.9 ms latency** on CPU (>60 FPS throughput).
- **High Accuracy**:
  - **97.57% test accuracy** (evaluated across 10,400 unseen test samples).
  - **97.50% validation accuracy**.

---

## 📂 Project Directory Structure

```text
SLI/
├── app/                          # Live webcam interpreter client
│   ├── hud.py                    # OpenCV on-screen display & landmark rendering
│   ├── live_interpreter.py       # Frame processing, smoothing, stabilization & FIR loop
│   ├── main.py                   # Client entry point
│   └── __init__.py
├── server/                       # FastAPI prediction & report generation backend
│   ├── gesture_predictor.py      # Model loading, warmup, and prediction service
│   ├── report_generator.py       # Groq LLM incident report drafting interface
│   ├── schemas.py                # Pydantic request/response schemas
│   ├── main.py                   # FastAPI routes & server lifecycle
│   └── __init__.py
├── sign_language/                # Core domain logic (reusable, framework-agnostic)
│   ├── config.py                 # Centralized configuration (paths, thresholds, sequence len)
│   ├── features.py               # Hand landmark normalization & joint angle extraction
│   ├── landmarker.py             # MediaPipe HandLandmarker wrapper (supports 2 hands)
│   ├── gesture_model.py          # Semantic v2 Keras BiLSTM model, training & fast inference
│   ├── fir.py                    # FIR step-by-step questionnaire state machine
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
├── requirements.txt              # Production & development Python dependencies
├── .env.example                  # Environment configuration template
├── .gitattributes                # Git LFS tracking configuration
├── .gitignore                    # Git ignore rules for datasets, cache, and env
└── Readme.md                     # Project documentation
```

---

## ⚙️ Prerequisites & Installation

### 1. Requirements
- Python 3.10, 3.11, or 3.12 (Python 3.13 also supported with standard wheel dependencies)
- Webcam (built-in or USB)

### 2. Setup Environment
```bash
# Clone the repository
git clone https://github.com/your-username/SLI.git
cd SLI

# Create and activate virtual environment
python -m venv .venv

# Windows:
.venv\Scripts\activate
# Linux / macOS:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 3. Environment Configuration
Copy the template and configure your Groq API key (required for LLM incident report generation):
```bash
cp .env.example .env
```
Inside `.env`:
```ini
GROQ_API_KEY=your_groq_api_key_here
```

---

## 🚀 Running the Application

The system uses a decoupled client-server architecture. Run the backend server first, then start the live interpreter app.

### Step 1: Start the Backend Server
The server loads the model once, warms up the `@tf.function` graph, and serves low-latency predictions and LLM reports.
```bash
uvicorn server.main:app --reload --port 8000
```
*Health check: Visit `http://localhost:8000/docs` to test endpoints via Swagger UI.*

### Step 2: Start the Live Interpreter App
In a separate terminal (with the virtual environment activated):
```bash
python -m app.main
```

---

## 🎮 Live Interpreter Controls

| Key | Action |
|:---:|:---|
| **`N`** | Next FIR question (moves to next step with recorded text) |
| **`B`** | Previous FIR question (go back to edit) |
| **`C`** | Clear all text in the current question buffer |
| **`D`** / **`Backspace`** | Delete the last recorded character or word |
| **`Enter`** | Complete questionnaire and generate official Incident Report via Groq LLM |
| **`Esc`** | Exit application safely |

---

## 📋 FIR (First Information Report) Workflow

The system walks the user through a 9-step incident reporting sequence:

1. **Step 1: Your Name?** *(Spell using letter signs A–Z)*
2. **Step 2: What Happened?** *(e.g., THEFT, ATTACK, KIDNAP, ACCIDENT)*
3. **Step 3: When did it happen?** *(Time in HH:MM using digits 0–9; automatically formatted)*
4. **Step 4: Where did it happen?** *(e.g., HOUSE, MARKET, STREET)*
5. **Step 5: Any vehicles involved?** *(e.g., CAR, BIKE, CYCLE, NO)*
6. **Step 6: Stolen items or injuries?** *(e.g., PUSH, PULL, THEFT, NO)*
7. **Step 7: Describe the accused.** *(e.g., MAN, DAUGHTER, NO)*
8. **Step 8: Any evidence or witnesses?** *(e.g., YES, NO, HOUSE)*
9. **Step 9: Any other information?** *(Free-form description or NO)*

Once submitted with `Enter`, the answers are compiled and sent to the LLM to format a structured, formal legal FIR summary.

---

## 🧠 Model Architecture & Feature Representation

### Input Vector Format
Each sample is a 30-frame sequence (`shape: (30, 146)`):
- **Right Hand (73 features)**:
  - `0:63`: 21 MediaPipe landmarks in 3D coordinates $(x, y, z)$, wrist-centered and scale-normalized.
  - `63:73`: 10 joint angles across key knuckle and finger articulations ($0^\circ$ to $180^\circ$).
- **Left Hand (73 features)**:
  - `73:136`: 21 MediaPipe landmarks in 3D coordinates $(x, y, z)$.
  - `136:146`: 10 joint angles.
- **Absent Hands**: When a hand is not detected, all 73 columns remain strictly `0.0`.

### Neural Network Pipeline
```text
Raw Landmarks (30, 146)
   │
   ├──> FingertipDistances Layer (+20 spatial features per frame)
   │
   ├──> TemporalDerivatives Layer (adds velocity + acceleration)
   │
   ├──> 1x1 Conv1D Feature Compression (128 filters + BatchNorm + ReLU)
   │
   ├──> Parallel Multi-Scale Conv1D (Kernel 3 & 5 -> 128 concatenated features)
   │
   ├──> Bidirectional LSTM (96 units, Dropout 0.3)
   │
   ├──> Learned Attention Pooling (weights expressive frames)
   │
   └──> Dense Head (128 -> 64 -> Softmax across 52 classes)
```

---

## 🛠️ Retraining & Dataset Augmentation

To reproduce or extend the dataset:

```bash
# 1. Record new gesture sequences from webcam:
python -m tools.collect_dataset

# 2. Run absence-aware augmentation (up to 1,000 samples/class) and train the model:
python -m tools.augment_and_train_dyna2
```

The script automatically:
- Preserves absent hands (no noise on 0s).
- Applies hand-swap reflection for single-handed signs.
- Applies jitter, anisotropic scaling, 3D rotations, time-warping, frame dropping, and finger perturbations.
- Trains the model with Cosine Annealing learning rate schedule and label smoothing.
- Saves the best checkpoint to `gesture_lstm.keras` and updates `label_encoder.pkl`.
