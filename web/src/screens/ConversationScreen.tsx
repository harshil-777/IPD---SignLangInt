import {
  Camera,
  Check,
  Delete,
  Eraser,
  Hand,
  HelpCircle,
  History,
  MessageSquareText,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Turtle,
  UserRound,
  Volume2,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { StatusMessage } from '@/components/StatusMessage'
import {
  SPEAKER_QUICK_PHRASES,
  type ConversationTurn,
  type UiStateKind,
} from '@/types/conversation'

export interface ConversationScreenProps {
  turn: ConversationTurn
  isPaused: boolean
  speakerText: string
  speakerOriginalText?: string
  glossTokens: string[]
  unsupportedWords?: string[]
  activeTokenIndex?: number
  activeLetter?: string
  activeDigit?: string
  unreviewedTokens?: ReadonlySet<string>
  glossMode?: 'online' | 'offline'
  speakerDraft: string
  signerSentence: string
  signerTypedDraft: string
  latestDetectedSign: string
  uiState: UiStateKind
  stateDetail?: string
  avatarStage: ReactNode
  cameraStage: ReactNode
  onToggleTurn: () => void
  onTogglePause: () => void
  onOpenHistory: () => void
  onOpenReview?: () => void
  onOpenHelp: () => void
  onSpeakerDraftChange: (value: string) => void
  onSpeakerSubmit: (text: string) => void
  onHoldSpeakStart: () => void
  onHoldSpeakEnd: () => void
  isRecordingSpeech?: boolean
  isTranscribingSpeech?: boolean
  onReplayAvatar: () => void
  onToggleSlower: () => void
  isSlowSpeed?: boolean
  onSignerSignal: (phrase: "I don't understand" | 'Please type it') => void
  onSignerTypedDraftChange: (value: string) => void
  onSignerTypedSubmit: () => void
  onSignerSend: () => void
  onSignerDeleteLast: () => void
  onSignerClear: () => void
  onRetry?: () => void
}

export function ConversationScreen({
  turn,
  isPaused,
  speakerText,
  speakerOriginalText,
  glossTokens,
  unsupportedWords = [],
  activeTokenIndex = -1,
  activeLetter,
  activeDigit,
  unreviewedTokens,
  glossMode = 'online',
  speakerDraft,
  signerSentence,
  signerTypedDraft,
  latestDetectedSign,
  uiState,
  stateDetail,
  avatarStage,
  cameraStage,
  onToggleTurn,
  onTogglePause,
  onOpenHistory,
  onOpenReview,
  onOpenHelp,
  onSpeakerDraftChange,
  onSpeakerSubmit,
  onHoldSpeakStart,
  onHoldSpeakEnd,
  isRecordingSpeech = false,
  isTranscribingSpeech = false,
  onReplayAvatar,
  onToggleSlower,
  isSlowSpeed = false,
  onSignerSignal,
  onSignerTypedDraftChange,
  onSignerTypedSubmit,
  onSignerSend,
  onSignerDeleteLast,
  onSignerClear,
  onRetry,
}: ConversationScreenProps) {
  const speakerActive = turn === 'speaker'
  const signerActive = turn === 'signer'
  const [showSignerTyping, setShowSignerTyping] = useState(false)

  return (
    <div className="min-h-screen flex flex-col bg-desk text-ink">
      {/* Top navigation bar */}
      <header className="border-b-2 border-ink/15 bg-paper px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-signer text-paper font-bold text-[18px]">
              SLI
            </span>
            <div>
              <h1 className="font-bold text-[20px] leading-tight">Sign language conversation</h1>
              <p className="text-[18px] text-ink/80 leading-tight">
                {speakerActive ? "Speaker's turn now" : "Signer's turn now"}
                {isPaused ? ' — Paused' : ''}
              </p>
            </div>
          </div>

          <nav aria-label="Conversation controls" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleTurn}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk"
            >
              {speakerActive ? (
                <>
                  <Hand className="h-5 w-5 text-signer" aria-hidden="true" />
                  <span>Switch to signer</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-5 w-5 text-speaker" aria-hidden="true" />
                  <span>Switch to speaker</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/25 bg-paper px-4 font-semibold text-ink hover:bg-desk"
            >
              <History className="h-5 w-5" aria-hidden="true" />
              <span>History</span>
            </button>
            {onOpenReview && (
              <button
                type="button"
                onClick={onOpenReview}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/25 bg-paper px-4 font-semibold text-ink hover:bg-desk"
              >
                <span>Sign review</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTogglePause}
              aria-pressed={isPaused}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/25 bg-paper px-4 font-semibold text-ink hover:bg-desk"
            >
              {isPaused ? (
                <>
                  <Play className="h-5 w-5" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-5 w-5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenHelp}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/25 bg-paper px-4 font-semibold text-ink hover:bg-desk"
            >
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
              <span>Help</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main two-sided conversation grid */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 p-3 sm:p-5">
        <StatusMessage state={uiState} detail={stateDetail} onRetry={onRetry} />

        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* SPEAKER SIDE (grows when speakerActive) */}
          <section
            aria-label="Speaker side"
            className={`flex flex-col gap-3 rounded-xl bg-paper p-4 sm:p-5 ${
              speakerActive
                ? 'order-1 lg:col-span-8 border-4 border-speaker'
                : 'order-2 lg:order-1 lg:col-span-4 border-2 border-ink/20'
            }`}
          >
            {/* Turn banner with icon + text (never color alone) */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2.5 ${
                speakerActive ? 'bg-speaker text-paper' : 'bg-desk text-ink'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Volume2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="font-bold text-[18px]">
                  {speakerActive ? "Speaker's turn (active)" : 'Speaker — waiting'}
                </span>
              </div>
              {speakerActive && (
                <span className="rounded bg-paper px-3 py-0.5 text-[16px] font-bold text-speaker">
                  {glossMode === 'online' ? 'AI gloss' : 'Offline gloss'}
                </span>
              )}
            </div>

            {/* 3D Avatar viewport: plain high-contrast backdrop, hands never cropped */}
            <div
              className={`relative w-full overflow-hidden rounded-lg border-2 border-ink/20 bg-desk ${
                speakerActive
                  ? 'h-[240px] sm:h-[260px] xl:h-[340px]'
                  : 'h-[140px] sm:h-[170px] xl:h-[210px]'
              }`}
            >
              {avatarStage}
              {activeDigit && (
                <div
                  aria-label={`Number ${activeDigit}`}
                  className="pointer-events-none absolute right-3 top-3 rounded-lg border-2 border-speaker bg-paper px-4 py-1 font-bold text-[44px] leading-none text-speaker"
                >
                  {activeDigit}
                </div>
              )}
            </div>

            {/* Plain text for the signer (26px minimum per spec) */}
            <div className="flex flex-col gap-2">
              <div>
                <p className="text-[18px] font-semibold text-ink/75">Message for signer</p>
                <p
                  className="mt-0.5 font-semibold text-[26px] leading-[1.3] text-ink"
                  lang={speakerOriginalText ? 'hi' : 'en'}
                >
                  {speakerText || 'Waiting for speaker message...'}
                </p>
                {speakerOriginalText && speakerOriginalText !== speakerText && (
                  <p className="mt-1 text-[20px] text-ink/80" lang="hi">
                    Original: {speakerOriginalText}
                  </p>
                )}
              </div>

              {/* Gloss token strip */}
              {glossTokens.length > 0 && (
                <div className="flex flex-wrap items-center gap-2" aria-label="Sign gloss tokens">
                  {glossTokens.map((tok, idx) => {
                    const isCurrent = idx === activeTokenIndex
                    const isUnreviewed = unreviewedTokens?.has(tok)
                    return (
                      <span
                        key={`${tok}-${idx}`}
                        className={`rounded-md border-2 px-3 py-1 font-bold text-[18px] ${
                          isCurrent
                            ? 'border-speaker bg-speaker text-paper'
                            : 'border-ink/25 bg-desk text-ink'
                        }`}
                      >
                        [{tok}
                        {isCurrent && activeLetter ? ` · ${activeLetter}` : ''}]
                        {isUnreviewed ? ' *' : ''}
                      </span>
                    )
                  })}
                </div>
              )}
              {unreviewedTokens && glossTokens.some((t) => unreviewedTokens.has(t)) && (
                <p className="text-[16px] text-ink/75">
                  * Unreviewed sign (needs Deaf reviewer check)
                </p>
              )}

              {/* Explicitly show any unsupported / fingerspelled words */}
              {unsupportedWords.length > 0 && (
                <p className="text-[18px] font-semibold text-speaker">
                  Fingerspelled (no direct sign): {unsupportedWords.join(', ')}
                </p>
              )}
            </div>

            {/* Signer playback & clarification controls */}
            <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onReplayAvatar}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={onToggleSlower}
                aria-pressed={isSlowSpeed}
                className={`min-h-14 inline-flex items-center gap-2 rounded-lg border-2 px-4 font-semibold ${
                  isSlowSpeed
                    ? 'border-speaker bg-speaker text-paper'
                    : 'border-ink bg-paper text-ink hover:bg-desk'
                }`}
              >
                <Turtle className="h-5 w-5" aria-hidden="true" />
                <span>{isSlowSpeed ? 'Normal speed' : 'Slower'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSignerSignal("I don't understand")}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-signer bg-paper px-4 font-semibold text-signer hover:bg-desk"
              >
                <span>I don't understand</span>
              </button>
              <button
                type="button"
                onClick={() => onSignerSignal('Please type it')}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-signer bg-paper px-4 font-semibold text-signer hover:bg-desk"
              >
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
                <span>Please type it</span>
              </button>
            </div>
          </section>

          {/* SIGNER SIDE (grows when signerActive) */}
          <section
            aria-label="Signer side"
            className={`flex flex-col gap-3 rounded-xl bg-paper p-4 sm:p-5 ${
              signerActive
                ? 'order-1 lg:col-span-8 border-4 border-signer'
                : 'order-2 lg:col-span-4 border-2 border-ink/20'
            }`}
          >
            {/* Turn banner with icon + text (never color alone) */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2.5 ${
                signerActive ? 'bg-signer text-paper' : 'bg-desk text-ink'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Hand className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="font-bold text-[18px]">
                  {signerActive ? "Signer's turn (active)" : 'Signer — waiting'}
                </span>
              </div>
              {latestDetectedSign && (
                <span className="rounded bg-paper px-3 py-0.5 font-bold text-[18px] text-signer">
                  Sign: {latestDetectedSign}
                </span>
              )}
            </div>

            {/* Camera viewport */}
            <div
              className={`relative w-full overflow-hidden rounded-lg border-2 border-ink/20 bg-desk ${
                signerActive
                  ? 'h-[240px] sm:h-[260px] xl:h-[340px]'
                  : 'h-[140px] sm:h-[170px] xl:h-[210px]'
              }`}
            >
              {cameraStage}
            </div>

            {/* Signer sentence builder + actions */}
            <div className="flex flex-1 flex-col gap-3">
              <div>
                <p className="text-[18px] font-semibold text-ink/75">Signer's sentence</p>
                <p className="mt-0.5 min-h-9 font-semibold text-[26px] leading-[1.3] text-ink">
                  {signerSentence || (signerActive ? 'Sign in front of the camera or type below...' : 'Waiting...')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onSignerSend}
                  disabled={!signerSentence.trim()}
                  className="min-h-14 inline-flex items-center justify-center gap-2 rounded-lg bg-confirm px-5 font-bold text-paper disabled:border-2 disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
                >
                  <Check className="h-5 w-5" aria-hidden="true" />
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  onClick={onSignerDeleteLast}
                  disabled={!signerSentence.trim()}
                  className="min-h-14 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
                >
                  <Delete className="h-5 w-5" aria-hidden="true" />
                  <span>Delete last</span>
                </button>
                <button
                  type="button"
                  onClick={onSignerClear}
                  disabled={!signerSentence.trim()}
                  className="min-h-14 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-ink/50 bg-paper px-4 font-semibold text-ink hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
                >
                  <Eraser className="h-5 w-5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSignerTyping((v) => !v)}
                  aria-expanded={showSignerTyping}
                  className="min-h-14 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-signer bg-paper px-4 font-semibold text-signer hover:bg-desk"
                >
                  <MessageSquareText className="h-5 w-5" aria-hidden="true" />
                  <span>Type reply</span>
                </button>
              </div>

              {/* Signer can type at any time instead of signing */}
              {(showSignerTyping || signerActive) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    onSignerTypedSubmit()
                  }}
                  className="flex flex-wrap items-center gap-2 pt-1"
                >
                  <label htmlFor="signer-type-input" className="sr-only">
                    Type your reply instead of signing
                  </label>
                  <input
                    id="signer-type-input"
                    type="text"
                    value={signerTypedDraft}
                    onChange={(e) => onSignerTypedDraftChange(e.target.value)}
                    placeholder="Signer can type a reply anytime..."
                    className="min-h-14 flex-1 min-w-[180px] rounded-lg border-2 border-ink/40 bg-paper px-4 text-[18px] text-ink"
                  />
                  <button
                    type="submit"
                    disabled={!signerTypedDraft.trim()}
                    className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-signer px-5 font-semibold text-paper disabled:border-2 disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
                  >
                    <Send className="h-5 w-5" aria-hidden="true" />
                    <span>Send text</span>
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>

        {/* Speaker input dock + quick phrases */}
        <footer className="rounded-xl border-2 border-ink/20 bg-paper p-3 sm:p-4">
          <div className="flex flex-col gap-2.5">
            {/* Quick phrases for the speaker */}
            <div className="flex flex-wrap items-center gap-2" aria-label="Quick phrases for the speaker">
              <span className="w-full sm:w-auto text-[18px] font-semibold text-speaker mr-1">
                Quick phrases:
              </span>
              {SPEAKER_QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => onSpeakerSubmit(phrase)}
                  className="min-h-14 rounded-lg border-2 border-speaker/50 bg-desk px-3.5 font-semibold text-ink hover:border-speaker"
                >
                  {phrase}
                </button>
              ))}
            </div>

            {/* Hold to speak + text input + Sign it */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (speakerDraft.trim()) onSpeakerSubmit(speakerDraft)
              }}
              className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
            >
              <button
                type="button"
                onMouseDown={onHoldSpeakStart}
                onMouseUp={onHoldSpeakEnd}
                onMouseLeave={() => {
                  if (isRecordingSpeech) onHoldSpeakEnd()
                }}
                onTouchStart={(e) => {
                  e.preventDefault()
                  onHoldSpeakStart()
                }}
                onTouchEnd={onHoldSpeakEnd}
                onKeyDown={(e) => {
                  if ((e.key === ' ' || e.key === 'Enter') && !isRecordingSpeech) {
                    e.preventDefault()
                    onHoldSpeakStart()
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault()
                    onHoldSpeakEnd()
                  }
                }}
                aria-pressed={isRecordingSpeech}
                className={`min-h-14 shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border-2 px-5 font-bold ${
                  isRecordingSpeech
                    ? 'border-alert bg-alert text-paper'
                    : 'border-speaker bg-paper text-speaker hover:bg-desk'
                }`}
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
                <span>
                  {isRecordingSpeech
                    ? 'Listening... release to stop'
                    : isTranscribingSpeech
                      ? 'Transcribing...'
                      : 'Hold to speak'}
                </span>
              </button>

              <label htmlFor="speaker-message-input" className="sr-only">
                Type a message for the signer
              </label>
              <input
                id="speaker-message-input"
                type="text"
                value={speakerDraft}
                onChange={(e) => onSpeakerDraftChange(e.target.value)}
                placeholder="Type a message..."
                className="min-h-14 flex-1 rounded-lg border-2 border-ink/40 bg-paper px-4 text-[18px] text-ink"
              />

              <button
                type="submit"
                disabled={!speakerDraft.trim()}
                className="min-h-14 shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-speaker px-6 font-bold text-paper disabled:border-2 disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
              >
                <UserRound className="h-5 w-5" aria-hidden="true" />
                <span>Sign it</span>
              </button>
            </form>
          </div>
        </footer>
      </main>
    </div>
  )
}

export function FakeAvatarStage({ phrase }: { phrase: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-paper p-3 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-speaker text-speaker">
        <UserRound className="h-10 w-10" aria-hidden="true" />
      </div>
      <p className="mt-2 font-semibold text-[18px] text-ink">
        3D avatar preview stage
      </p>
      <p className="text-[18px] text-ink/75">
        {phrase ? `Ready to sign: ${phrase}` : 'Plain high-contrast stage'}
      </p>
    </div>
  )
}

export function FakeCameraStage({ active }: { active: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-desk p-3 text-center">
      <Camera className="h-10 w-10 text-signer" aria-hidden="true" />
      <p className="mt-2 font-semibold text-[18px] text-ink">
        {active ? 'Camera active (preview)' : 'Camera paused — Waiting'}
      </p>
      <p className="text-[18px] text-ink/75">
        Hands and wrists stay inside the frame
      </p>
    </div>
  )
}
