"""Gesture classification model v2 — semantic-aware architecture.

The model goes beyond raw hand geometry by computing:
  • Pairwise fingertip distances  → disambiguates similar static poses
    (e.g. M/N, A/S/T) regardless of hand orientation
  • Temporal derivatives (velocity + acceleration) → captures motion
    dynamics for distinguishing word gestures
  • Multi-scale 1-D convolutions  → local temporal patterns at multiple
    resolutions
  • Attention pooling → learns which frames carry the most discriminative
    information per gesture class

All enrichment happens inside custom Keras layers, so the external
API (input shape, predict signature) is unchanged — callers still feed
(seq_len, 146) and get a (label, confidence) back.

Inference is wrapped in @tf.function for <5 ms latency on CPU.
"""
from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import tensorflow as tf
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.utils.class_weight import compute_class_weight
from tensorflow.keras.callbacks import EarlyStopping, ModelCheckpoint
from tensorflow.keras.layers import (
    LSTM, Activation, BatchNormalization, Bidirectional, Concatenate,
    Conv1D, Dense, Dropout, Input,
)
from tensorflow.keras.losses import CategoricalCrossentropy
from tensorflow.keras.models import Model, load_model
from tensorflow.keras.optimizers import Adam
from tensorflow.keras.utils import to_categorical

from .config import PATHS


# ──────────────────────────────────────────────────────────────────────
# Custom Keras layers — semantic feature extraction
# ──────────────────────────────────────────────────────────────────────

@tf.keras.utils.register_keras_serializable(package="gesture")
class FingertipDistances(tf.keras.layers.Layer):
    """Computes pairwise Euclidean distances between the five fingertips
    of each hand.  Adds 20 features (10 per hand) that capture the hand
    *shape* irrespective of rotation — crucial for disambiguating
    similar static letter signs like M/N, A/S/T, U/V, etc.

    Feature layout assumed: [right_coords(63) right_angles(10)
                              left_coords(63) left_angles(10)] = 146
    """

    TIP_IDX   = [4, 8, 12, 16, 20]          # MediaPipe fingertip landmarks
    PAIRS     = [(i, j) for i in range(5) for j in range(i + 1, 5)]  # 10 pairs
    _COORDS_R = slice(0, 63)                 # right hand 21×3
    _COORDS_L = slice(73, 136)               # left  hand 21×3

    def call(self, x):
        seq_len = tf.shape(x)[1]
        right = tf.reshape(x[:, :, self._COORDS_R], [-1, seq_len, 21, 3])
        left  = tf.reshape(x[:, :, self._COORDS_L], [-1, seq_len, 21, 3])

        dists = []
        for hand in (right, left):
            tips = tf.gather(hand, self.TIP_IDX, axis=2)           # (B,T,5,3)
            for i, j in self.PAIRS:
                d = tf.norm(tips[:, :, i, :] - tips[:, :, j, :],
                            axis=-1, keepdims=True)                # (B,T,1)
                dists.append(d)

        return tf.concat([x] + dists, axis=-1)                     # (B,T,166)


@tf.keras.utils.register_keras_serializable(package="gesture")
class TemporalDerivatives(tf.keras.layers.Layer):
    """Appends first- and second-order temporal derivatives (velocity,
    acceleration) so the model can reason about *how* the hand moves,
    not just *where* it is — essential for dynamic word gestures."""

    def call(self, x):
        vel   = x[:, 1:, :] - x[:, :-1, :]
        vel   = tf.pad(vel, [[0, 0], [1, 0], [0, 0]])             # zero-pad t=0
        accel = vel[:, 1:, :] - vel[:, :-1, :]
        accel = tf.pad(accel, [[0, 0], [1, 0], [0, 0]])
        return tf.concat([x, vel, accel], axis=-1)                 # (B,T,F×3)


@tf.keras.utils.register_keras_serializable(package="gesture")
class AttentionPooling(tf.keras.layers.Layer):
    """Learns per-timestep importance weights and returns a weighted
    sum, letting the model focus on the frames that carry the most
    discriminative information for each gesture class."""

    def build(self, input_shape):
        self._score = Dense(1, use_bias=False, name="attn_score")
        super().build(input_shape)

    def call(self, x):
        scores  = self._score(x)                                   # (B,T,1)
        weights = tf.nn.softmax(scores, axis=1)
        return tf.reduce_sum(x * weights, axis=1)                  # (B,F)


# ──────────────────────────────────────────────────────────────────────
# Architecture builder
# ──────────────────────────────────────────────────────────────────────

def _build_architecture(
    input_shape: tuple[int, int],
    num_classes: int,
    total_train_steps: int = 85_000,
) -> Model:
    """
    Semantic-aware BiLSTM with multi-scale convolutions and attention.

    Pipeline
    --------
    raw (30,146) → fingertip distances (30,166)
                 → temporal derivatives  (30,498)
                 → 1×1 feature mixing    (30,128)
                 → parallel 3-/5-wide Conv1D → concat (30,128)
                 → BiLSTM(96)            (30,192)
                 → attention pooling     (192,)
                 → dense head            → softmax
    """
    inputs = Input(shape=input_shape, name="landmark_sequence")

    # ---- Semantic feature enrichment ----
    x = FingertipDistances(name="fingertip_dists")(inputs)         # +20 spatial
    x = TemporalDerivatives(name="temporal_derivs")(x)             # ×3 temporal

    # ---- Feature compression (1×1 conv mixes enriched features) ----
    x = Conv1D(128, 1, padding="same", name="feat_mix")(x)
    x = BatchNormalization(name="bn_mix")(x)
    x = Activation("relu")(x)

    # ---- Multi-scale temporal convolution ----
    c3 = Conv1D(64, 3, padding="same", activation="relu", name="conv3")(x)
    c3 = BatchNormalization(name="bn_c3")(c3)
    c5 = Conv1D(64, 5, padding="same", activation="relu", name="conv5")(x)
    c5 = BatchNormalization(name="bn_c5")(c5)
    x  = Concatenate(name="multi_scale")([c3, c5])                 # (B,T,128)
    x  = Dropout(0.2)(x)

    # ---- Sequence modelling ----
    x = Bidirectional(LSTM(96, return_sequences=True), name="bilstm")(x)
    x = Dropout(0.3)(x)

    # ---- Attention pooling ----
    x = AttentionPooling(name="attn_pool")(x)                      # (B,192)

    # ---- Classification head ----
    x = Dense(128, activation="relu", name="fc1")(x)
    x = BatchNormalization(name="bn_fc1")(x)
    x = Dropout(0.3)(x)
    x = Dense(64, activation="relu", name="fc2")(x)
    x = Dropout(0.2)(x)
    outputs = Dense(num_classes, activation="softmax", name="predictions")(x)

    model = Model(inputs, outputs, name="gesture_semantic_v2")

    lr_schedule = tf.keras.optimizers.schedules.CosineDecay(
        initial_learning_rate=1e-3,
        decay_steps=total_train_steps,
        alpha=1e-5,
    )

    model.compile(
        optimizer=Adam(learning_rate=lr_schedule),
        loss=CategoricalCrossentropy(label_smoothing=0.1),
        metrics=["accuracy"],
    )
    return model


# ──────────────────────────────────────────────────────────────────────
# Public API (unchanged interface)
# ──────────────────────────────────────────────────────────────────────

class GestureClassifier:
    """Loads/holds a trained model + label encoder and exposes a
    single `predict` used by the inference server.
    """

    def __init__(self, model: tf.keras.Model, label_encoder: LabelEncoder):
        self._model = model
        self._label_encoder = label_encoder
        # Build the @tf.function traced forward pass for fast inference
        self._fast_predict = tf.function(
            lambda x: self._model(x, training=False),
            input_signature=[tf.TensorSpec(shape=(1, None, 146), dtype=tf.float32)],
        )

    @classmethod
    def load(
        cls,
        model_path: Path = PATHS.gesture_model,
        label_encoder_path: Path = PATHS.label_encoder,
    ) -> "GestureClassifier":
        model = load_model(model_path)
        label_encoder = joblib.load(label_encoder_path)
        return cls(model, label_encoder)

    def warm_up(self, seq_len: int, num_features: int) -> None:
        """Runs a dummy forward pass so the first real prediction isn't
        slowed down by lazy graph construction.
        """
        dummy = tf.constant(np.zeros((1, seq_len, num_features), dtype=np.float32))
        self._fast_predict(dummy)

    def predict(self, sequence: list[list[float]]) -> tuple[str, float]:
        x = tf.constant(np.array(sequence, dtype=np.float32).reshape(1, len(sequence), -1))
        probs = self._fast_predict(x)[0].numpy()
        confidence = float(np.max(probs))
        label = self._label_encoder.inverse_transform([int(np.argmax(probs))])[0]
        return str(label), confidence

    @staticmethod
    def train(
        X: np.ndarray,
        y: np.ndarray,
        model_path: Path = PATHS.gesture_model,
        label_encoder_path: Path = PATHS.label_encoder,
        epochs: int = 80,
        batch_size: int = 32,
    ) -> "GestureClassifier":
        label_encoder = LabelEncoder()
        y_encoded = label_encoder.fit_transform(y)
        y_cat = to_categorical(y_encoded)
        joblib.dump(label_encoder, label_encoder_path)
        print(f"Saved label encoder to {label_encoder_path}")

        X_train, X_test, y_train, y_test = train_test_split(
            X, y_cat, test_size=0.2, random_state=42, stratify=y_encoded
        )

        class_weights = compute_class_weight(
            class_weight="balanced", classes=np.unique(y_encoded), y=y_encoded
        )
        class_weight_dict = {i: w for i, w in enumerate(class_weights)}

        # Estimate total training steps for LR schedule
        n_train_eff = int(len(X_train) * 0.8)       # after val split
        steps_per_epoch = max(1, n_train_eff // batch_size)
        total_steps = steps_per_epoch * epochs

        model = _build_architecture(
            input_shape=X.shape[1:],
            num_classes=y_cat.shape[1],
            total_train_steps=total_steps,
        )
        model.summary()

        callbacks = [
            EarlyStopping(monitor="val_loss", patience=15, restore_best_weights=True),
            ModelCheckpoint(str(model_path), monitor="val_accuracy", save_best_only=True),
        ]

        model.fit(
            X_train, y_train,
            validation_split=0.2,
            epochs=epochs,
            batch_size=batch_size,
            callbacks=callbacks,
            class_weight=class_weight_dict,
            verbose=1,
        )

        loss, acc = model.evaluate(X_test, y_test, verbose=1)
        print(f"\nTest Accuracy: {acc:.4f}")
        print(f"Test Loss: {loss:.4f}")

        model.save(model_path)
        print(f"Saved model to {model_path}")

        return GestureClassifier(model, label_encoder)
