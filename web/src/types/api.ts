// AUTO-GENERATED from server/schemas.py by tools/generate_ts_types.py
// Do not edit manually.

export interface PredictRequest {
  sequence: Array<Array<number>>;
}

export interface PredictResponse {
  prediction: string;
  confidence: number;
}

export interface TranscribeResponse {
  original_text: string;
  english_text: string;
  detected_language?: string;
  low_confidence?: boolean;
  avg_logprob?: number | null;
  no_speech_prob?: number | null;
}

export interface GlossRequest {
  text: string;
  language?: string;
}

export interface GlossResponse {
  tokens: Array<string>;
  unsupported_words: Array<string>;
  mode: "online" | "offline";
  english_text: string;
}

export interface VocabularyResponse {
  recognisable_signs: Array<string>;
  signable_tokens: Array<string>;
}

export interface SessionFrameMessage {
  type?: "frame";
  seq?: number | null;
  timestamp_ms?: number | null;
  right?: Array<Array<number>> | null;
  left?: Array<Array<number>> | null;
}

export interface SessionCommandMessage {
  type?: "command";
  command: "delete_last" | "clear" | "reset" | "send";
}

export interface SessionStateMessage {
  type?: "state";
  prediction: string;
  confidence: number;
  stabilized: string;
  sentence: string;
  words: Array<string>;
  buffer_len: number;
  status: string;
}
