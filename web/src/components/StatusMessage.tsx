import { AlertCircle, Info } from 'lucide-react'
import type { UiStateKind } from '@/types/conversation'

type StateCopy = {
  title: string
  guidance: string
  tone: 'alert' | 'neutral'
}

const STATE_MESSAGES: Record<Exclude<UiStateKind, 'ready'>, StateCopy> = {
  permission_denied: {
    title: 'Camera or microphone permission blocked',
    guidance: 'Allow access in your browser address bar, or type your message instead.',
    tone: 'alert',
  },
  loading: {
    title: 'Preparing recognition and avatar',
    guidance: 'Wait a moment while the sign model loads. You can already type below.',
    tone: 'neutral',
  },
  no_hands: {
    title: 'No hands seen in camera',
    guidance: 'Raise both hands into the frame, or type your message below.',
    tone: 'neutral',
  },
  hands_cut_off: {
    title: 'Hands are near the edge of the frame',
    guidance: 'Move back slightly so your wrists and fingertips stay inside the frame.',
    tone: 'alert',
  },
  low_confidence: {
    title: 'Sign was unclear',
    guidance: 'Hold the sign steady for a moment, try again slower, or type it.',
    tone: 'neutral',
  },
  no_speech_heard: {
    title: 'No speech detected',
    guidance: 'Hold the speak button while talking, check your microphone, or type your message.',
    tone: 'alert',
  },
  unsure_transcript: {
    title: 'Transcript may have errors',
    guidance: 'Check and edit the text in the message box before pressing Sign it.',
    tone: 'alert',
  },
  word_avatar_cannot_sign: {
    title: 'Some words do not have a direct sign',
    guidance: 'Those words are fingerspelled letter by letter and shown in large text.',
    tone: 'neutral',
  },
  disconnected: {
    title: 'Backend server is not connected',
    guidance: 'Check that the Python server is running on port 8000, then retry. Typed text is kept.',
    tone: 'alert',
  },
}

export function StatusMessage({
  state,
  detail,
  onRetry,
}: {
  state: UiStateKind
  detail?: string
  onRetry?: () => void
}) {
  if (state === 'ready') return null
  const copy = STATE_MESSAGES[state]
  const isAlert = copy.tone === 'alert'

  return (
    <div
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3 ${
        isAlert
          ? 'border-alert bg-paper text-alert'
          : 'border-ink/25 bg-paper text-ink'
      }`}
    >
      <div className="flex items-start gap-3">
        {isAlert ? (
          <AlertCircle className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <Info className="mt-1 h-5 w-5 shrink-0 text-signer" aria-hidden="true" />
        )}
        <div>
          <p className="font-semibold text-[18px] leading-snug">{copy.title}</p>
          <p className="text-[18px] text-ink/85 leading-snug">
            {detail ? `${copy.guidance} (${detail})` : copy.guidance}
          </p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-14 rounded-lg border-2 border-ink bg-paper px-5 font-semibold text-ink hover:bg-desk"
        >
          Retry
        </button>
      )}
    </div>
  )
}
