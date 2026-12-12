import {
  Camera,
  Maximize2,
  X,
  ArrowLeftRight,
  Check,
  Delete,
  Eraser,
  Hand,
  HelpCircle,
  History,
  MessageSquareText,
  MessagesSquare,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Turtle,
  UserRound,
  Volume2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StatusMessage } from '@/components/StatusMessage'
import {
  SPEAKER_QUICK_PHRASES,
  type ConversationTurn,
  type HistoryEntry,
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
  messages: HistoryEntry[]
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
  messages,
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
  const [reading, setReading] = useState(false)
  const thread = useRef<HTMLDivElement>(null)
  const reader = useRef<HTMLDialogElement>(null)
  const draft = signerActive ? signerSentence : ''
  const latest = messages.at(-1)
  const busy = isRecordingSpeech || isTranscribingSpeech || uiState === 'loading'

  useEffect(() => {
    const list = thread.current
    if (list) list.scrollTop = list.scrollHeight
  }, [latest, draft])

  useEffect(() => {
    if (reading) reader.current?.showModal()
  }, [reading])

  return (
    <div className="conversation">
      <header>
        <div className="wordmark"><MessagesSquare aria-hidden /> SLI</div>
        <h1>Conversation</h1>
        <a className="jump" href="#messages">Messages ({messages.length})</a>
        <nav aria-label="Conversation controls">
          <button onClick={onOpenHistory}><History /> History</button>
          {onOpenReview && <button onClick={onOpenReview}>Sign review</button>}
          <button onClick={onTogglePause} aria-pressed={isPaused} disabled={busy}>
            {isPaused ? <><Play /> Resume</> : <><Pause /> Pause</>}
          </button>
          <button onClick={onOpenHelp}><HelpCircle /> Help</button>
        </nav>
      </header>
      <main>
        <StatusMessage state={uiState} detail={stateDetail} onRetry={onRetry} />
        <div className="workspace">
          <section className="stage" id="live-view" tabIndex={-1} aria-label={speakerActive ? 'Speaker side' : 'Signer side'}>
            <div className="turn-row">
              <h2 className={speakerActive ? 'text-speaker' : 'text-signer'} aria-live="polite">
                {speakerActive ? <Volume2 /> : <Hand />}
                {speakerActive ? "Speaker's turn" : "Signer's turn"}
              </h2>
              <button className="primary" disabled={busy || isPaused} onClick={onToggleTurn}>
                <ArrowLeftRight /> {speakerActive ? 'Switch to signer' : 'Switch to speaker'}
              </button>
            </div>
            <div className="stage-view">
              <div hidden={!speakerActive} className="stage-media">{avatarStage}</div>
              {signerActive && <div className="stage-media">{cameraStage}</div>}
              {speakerActive && activeDigit && <strong className="digit">{activeDigit}</strong>}
              {isPaused && <div className="pause-cover"><button onClick={onTogglePause}><Play /> Resume conversation</button></div>}
            </div>
            {speakerActive ? (
              <>
                <div className="playback">
                  <h3>Signing avatar</h3>
                  <button disabled={!speakerText || isPaused} onClick={onReplayAvatar}><RotateCcw /> Replay</button>
                  <button onClick={onToggleSlower} aria-pressed={isSlowSpeed}><Turtle /> {isSlowSpeed ? 'Normal speed' : 'Slower'}</button>
                </div>
                {speakerText && <div className="translation">
                  <p className="spoken" lang="en">{speakerText}</p>
                  {speakerOriginalText && speakerOriginalText !== speakerText && <p lang="hi">{speakerOriginalText}</p>}
                  <span className="mode">{glossMode === 'online' ? 'AI gloss' : 'Offline gloss'}</span>
                  {/* Gloss token strip */}
                  {glossTokens.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2" aria-label="Sign gloss tokens">
                      {glossTokens.map((tok, idx) => {
                        const isCurrent = idx === activeTokenIndex
                        const isUnreviewed = unreviewedTokens?.has(tok)
                        return (
                          <span
                            key={`${tok}-${idx}`}
                            className={`rounded-md border-2 px-3 py-1 font-semibold text-[18px] ${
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
                      * Awaiting review by a Deaf signer
                    </p>
                  )}

                  {/* Explicitly show any unsupported / fingerspelled words */}
                  {unsupportedWords.length > 0 && (
                    <p className="text-[18px] font-semibold text-speaker">
                      Fingerspelled (no direct sign): {unsupportedWords.join(', ')}
                    </p>
                  )}

                </div>}
                <div className="speaker-dock">
                  <div className="phrases" aria-label="Quick phrases for the speaker">
                    {SPEAKER_QUICK_PHRASES.map(phrase => (
                      <button key={phrase} disabled={busy || isPaused} onClick={() => onSpeakerSubmit(phrase)}>{phrase}</button>
                    ))}
                  </div>
                  <form onSubmit={e => {
                    e.preventDefault()
                    if (speakerDraft.trim() && !isPaused && !busy) onSpeakerSubmit(speakerDraft)
                  }}>
                    <button
                      type="button"
                      disabled={isTranscribingSpeech || isPaused || uiState === 'loading'}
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
                      onTouchCancel={onHoldSpeakEnd}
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
                      className="hold"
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
                    />

                    <button
                      type="submit"
                      className="primary" disabled={!speakerDraft.trim() || isPaused || busy}

                    >
                      <Hand className="h-5 w-5" aria-hidden="true" />
                      <span>Sign it</span>
                    </button>

                  </form>
                </div>
              </>
            ) : (
              <div className="recognition">
                <h3>{latestDetectedSign ? 'Sign: ' + latestDetectedSign : 'Check your signs before sending'}</h3>
                <p className="spoken">{signerSentence || 'Sign in view of the camera or type a reply'}</p>
                <div className="edit-signs">
                  <button onClick={onSignerDeleteLast} disabled={!draft}><Delete /> Delete last</button>
                  <button onClick={onSignerClear} disabled={!draft}><Eraser /> Clear</button>
                  <button className="primary" onClick={onSignerSend} disabled={!draft}><Check /> Send</button>
                </div>
              </div>
            )}
          </section>
          <aside id="messages" tabIndex={-1} aria-label="Latest message" className="messages">
            <div className="message-heading">
              <h2><MessageSquareText /> Messages</h2>
              <a className="jump" href="#live-view">Live view</a>
              <button disabled={!latest && !draft} onClick={() => setReading(true)} title="Enlarge latest message" aria-label="Enlarge latest message"><Maximize2 /></button>
            </div>
            <div className="thread" ref={thread} role="log" aria-label="Conversation messages" tabIndex={0}>
              {!latest && !draft && <div className="empty-thread">
                <img src="/conversation.webp" alt="" />
                <h3>Start a conversation</h3>
                <p>{speakerActive ? 'Choose a phrase, type a message or hold the mic to speak.' : 'Sign in front of the camera or type your reply below.'}</p>
              </div>}
              {messages.map(message => (
                <article key={message.id} className={message.role}>
                  <div>{message.role === 'speaker' ? 'Speaker' : 'Signer'} <time>{message.timestamp}</time></div>
                  <p dir="auto">{message.originalText}</p>
                </article>
              ))}
              {draft && <article className="signer draft"><div>Signer · draft</div><p>{draft}</p></article>}
            </div>
            <div className="reply-dock">
              <h3><Hand /> Signer reply</h3>
              <div className="signals">
                <button onClick={() => onSignerSignal("I don't understand")}>I don't understand</button>
                <button onClick={() => onSignerSignal('Please type it')}>Please type it</button>
              </div>
              <form onSubmit={e => { e.preventDefault(); onSignerTypedSubmit() }}>
                <input id="signer-type-input" aria-label="Type your reply instead of signing" value={signerTypedDraft}
                  onChange={e => onSignerTypedDraftChange(e.target.value)} placeholder="Type a reply…" />
                <button className="primary" disabled={!signerTypedDraft.trim()} aria-label="Send text" title="Send text"><Send /></button>
              </form>
            </div>
          </aside>
        </div>
        {reading && <dialog ref={reader} className="reader" aria-label="Latest message in large type" onClose={() => setReading(false)}>
          <button onClick={() => reader.current?.close()}><X /> Close</button>
          <h2>{draft ? 'Signer · draft' : latest?.role === 'speaker' ? 'Speaker' : 'Signer'}</h2>
          <p dir="auto" aria-live="polite">{draft || latest?.originalText}</p>
        </dialog>}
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
