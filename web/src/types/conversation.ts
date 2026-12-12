export type AppScreen = 'start' | 'setup' | 'conversation' | 'history' | 'review'

export type ConversationTurn = 'speaker' | 'signer'

export type SupportedLanguage = 'en' | 'hi'

export type UiStateKind =
  | 'ready'
  | 'permission_denied'
  | 'loading'
  | 'no_hands'
  | 'hands_cut_off'
  | 'low_confidence'
  | 'no_speech_heard'
  | 'unsure_transcript'
  | 'word_avatar_cannot_sign'
  | 'disconnected'

export interface HistoryEntry {
  id: string
  role: ConversationTurn
  originalText: string
  englishText: string
  glossTokens: string[]
  timestamp: string
}

export interface AppConsent {
  microphone: boolean
  camera: boolean
  cloudProcessing: boolean
}

export const SPEAKER_QUICK_PHRASES = [
  'Hello',
  'Please repeat',
  'Please wait',
  'Do you understand?',
  'Thank you',
] as const
