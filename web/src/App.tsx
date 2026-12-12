import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CameraSignStage } from '@/components/CameraSignStage'
import { HelpDialog } from '@/components/HelpDialog'
import { useSignRecognizer } from '@/hooks/useSignRecognizer'
import { useSpeechRecorder } from '@/hooks/useSpeechRecorder'
import { ConversationScreen } from '@/screens/ConversationScreen'
import { HistoryScreen } from '@/screens/HistoryScreen'
import { SetupCheckScreen } from '@/screens/SetupCheckScreen'
import { SignReviewScreen } from '@/screens/SignReviewScreen'
import { StartScreen } from '@/screens/StartScreen'
import { AvatarPlayer } from '@/components/SigningAvatar'
import type { SignProgress } from '@/signflow/components/avatar/AvatarPlayer'
import {
  TranslationAbortedError,
  translateToGloss,
} from '@/signflow/lib/islTranslator'
import { isDigitToken } from '@/signflow/lib/islVocabulary'
import {
  loadSignReviews,
  saveSignReviews,
  type SignReviewEntry,
  type SignReviewStatus,
} from '@/signflow/lib/signReview'
import type { VocabularyResponse } from '@/types/api'
import type {
  AppConsent,
  AppScreen,
  ConversationTurn,
  HistoryEntry,
  SupportedLanguage,
  UiStateKind,
} from '@/types/conversation'

export function App() {
  const [screen, setScreen] = useState<AppScreen>('start')
  useEffect(() => {
    const main = document.querySelector('main')
    if (main) {
      main.tabIndex = -1
      main.focus({ preventScroll: true })
    }
    document.documentElement.scrollTop = 0
  }, [screen])

  const [language, setLanguage] = useState<SupportedLanguage>('en')
  const [consent, setConsent] = useState<AppConsent>({
    microphone: true,
    camera: true,
    cloudProcessing: true,
  })
  const [helpOpen, setHelpOpen] = useState(false)

  // Dynamic vocabulary loaded from backend (never hardcoded)
  const [vocabulary, setVocabulary] = useState<VocabularyResponse | null>(null)

  // Deaf reviewer sign status map
  const [signReviews, setSignReviews] = useState<Record<string, SignReviewEntry>>(() =>
    loadSignReviews(),
  )

  const unreviewedTokens = useMemo(() => {
    const out = new Set<string>()
    const tokens = vocabulary?.signable_tokens ?? []
    for (const tok of tokens) {
      if ((signReviews[tok]?.status ?? 'unreviewed') !== 'approved') {
        out.add(tok)
      }
    }
    return out
  }, [vocabulary, signReviews])

  // Conversation state
  const [turn, setTurn] = useState<ConversationTurn>('speaker')
  const [isPaused, setIsPaused] = useState(false)
  const [speakerText, setSpeakerText] = useState('')
  const [speakerOriginalText, setSpeakerOriginalText] = useState<string | undefined>(undefined)
  const [glossTokens, setGlossTokens] = useState<string[]>([])
  const [unsupportedWords, setUnsupportedWords] = useState<string[]>([])
  const [glossMode, setGlossMode] = useState<'online' | 'offline'>('offline')
  const [speakerDraft, setSpeakerDraft] = useState('')
  const [signerSentence, setSignerSentence] = useState('')
  const [signerTypedDraft, setSignerTypedDraft] = useState('')
  const [isSlowSpeed, setIsSlowSpeed] = useState(false)
  const [uiState, setUiState] = useState<UiStateKind>('ready')
  const [stateDetail, setStateDetail] = useState<string | undefined>(undefined)
  const [lastFailedText, setLastFailedText] = useState<string | null>(null)

  // Avatar playback state
  const [avatarPhrase, setAvatarPhrase] = useState('')
  const [avatarRequestId, setAvatarRequestId] = useState(0)
  const [avatarReplayId, setAvatarReplayId] = useState(0)
  const [avatarProgress, setAvatarProgress] = useState<SignProgress | null>(null)
  const [setupAvatarRequestId, setSetupAvatarRequestId] = useState(0)

  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [latestDetectedSign, setLatestDetectedSign] = useState('')
  const [practiceSignDetected, setPracticeSignDetected] = useState('')
  const glossAbortRef = useRef<AbortController | null>(null)
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null)
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const lastWsSentenceRef = useRef('')

  const { isRecording, isUploading, startRecording, stopAndTranscribe } = useSpeechRecorder()

  const isConversationSignerActive =
    screen === 'conversation' && turn === 'signer' && !isPaused
  const cameraPipelineEnabled =
    consent.camera && (screen === 'setup' || isConversationSignerActive)

  const signRecognizer = useSignRecognizer({
    enabled: cameraPipelineEnabled,
    videoRef: cameraVideoRef,
    canvasRef: cameraCanvasRef,
    onStateMessage: (msg) => {
      const detected =
        msg.stabilized ||
        (msg.confidence >= 0.5 && msg.prediction !== '...' ? msg.prediction : '')

      if (screen === 'setup') {
        if (detected) setPracticeSignDetected(detected)
        return
      }

      setLatestDetectedSign(detected)
      if (msg.sentence !== lastWsSentenceRef.current) {
        lastWsSentenceRef.current = msg.sentence
        setSignerSentence(msg.sentence)
      }
    },
    onUiIssue: (issue, detail) => {
      if (screen !== 'conversation' || !isConversationSignerActive) return
      if (issue) {
        setUiState(issue)
        setStateDetail(detail)
      } else {
        setUiState((prev) =>
          prev === 'no_hands' ||
          prev === 'hands_cut_off' ||
          prev === 'low_confidence' ||
          prev === 'permission_denied' ||
          prev === 'disconnected'
            ? 'ready'
            : prev,
        )
        setStateDetail(undefined)
      }
    },
  })

  useEffect(() => {
    let cancelled = false
    fetch('/api/vocabulary')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: VocabularyResponse | null) => {
        if (!cancelled && data) setVocabulary(data)
      })
      .catch(() => {
        // Offline / standalone mode: AvatarPlayer still uses bundled vocabulary
      })
    return () => {
      cancelled = true
    }
  }, [])

  const appendHistory = useCallback(
    (
      role: ConversationTurn,
      originalText: string,
      englishText: string,
      tokens: string[],
    ) => {
      const now = new Date()
      const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role,
          originalText,
          englishText,
          glossTokens: tokens,
          timestamp: ts,
        },
      ])
    },
    [],
  )

  const handleSpeakerSubmit = useCallback(
    async (rawMsg: string) => {
      const trimmed = rawMsg.trim()
      if (!trimmed) return

      // Cancel any in-flight gloss request; keep user's text safe
      glossAbortRef.current?.abort()
      const controller = new AbortController()
      glossAbortRef.current = controller

      setLastFailedText(trimmed)
      setUiState('loading')
      setStateDetail(undefined)

      try {
        const result = await translateToGloss(trimmed, {
          language,
          useCloud: consent.cloudProcessing,
          signal: controller.signal,
        })

        if (result.tokens.length === 0) {
          setUiState('word_avatar_cannot_sign')
          setStateDetail('No playable tokens produced; edit and retry.')
          return
        }

        setSpeakerText(result.englishText || trimmed)
        setSpeakerOriginalText(
          language !== 'en' && result.englishText !== trimmed ? trimmed : undefined,
        )
        setGlossTokens(result.tokens)
        setUnsupportedWords(result.unsupportedWords)
        setGlossMode(result.mode)
        setAvatarPhrase(result.glossText)
        setAvatarRequestId((id) => id + 1)
        setSpeakerDraft('')
        setLastFailedText(null)
        setTurn('speaker')

        if (result.unsupportedWords.length > 0) {
          setUiState('word_avatar_cannot_sign')
          setStateDetail(result.unsupportedWords.join(', '))
        } else {
          setUiState('ready')
          setStateDetail(undefined)
        }

        appendHistory('speaker', trimmed, result.englishText || trimmed, result.tokens)
      } catch (err) {
        if (err instanceof TranslationAbortedError) return
        setUiState('disconnected')
        setStateDetail('Could not translate message. Your text was kept.')
      }
    },
    [language, consent.cloudProcessing, appendHistory],
  )

  const handleHoldSpeakStart = useCallback(async () => {
    if (!consent.microphone) {
      setUiState('permission_denied')
      setStateDetail('Microphone consent is disabled; enable it or type below.')
      return
    }
    const err = await startRecording()
    if (err?.kind === 'permission_denied') {
      setUiState('permission_denied')
      setStateDetail(err.message)
    }
  }, [consent.microphone, startRecording])

  const handleHoldSpeakEnd = useCallback(async () => {
    const outcome = await stopAndTranscribe(language)
    if (outcome.kind === 'ok') {
      const { original_text, english_text, low_confidence } = outcome.data
      // Put the transcript in the box so the speaker can review/edit before pressing Sign it
      setSpeakerDraft(english_text || original_text)
      setSpeakerOriginalText(
        original_text && original_text !== english_text ? original_text : undefined,
      )
      if (low_confidence) {
        setUiState('unsure_transcript')
        setStateDetail(
          original_text && original_text !== english_text
            ? `Heard: "${original_text}"`
            : undefined,
        )
      } else {
        setUiState('ready')
        setStateDetail(undefined)
      }
      return
    }

    if (outcome.kind === 'no_speech_heard') {
      setUiState('no_speech_heard')
      setStateDetail(outcome.message)
    } else if (outcome.kind === 'permission_denied') {
      setUiState('permission_denied')
      setStateDetail(outcome.message)
    } else {
      setUiState('disconnected')
      setStateDetail(outcome.message)
    }
  }, [language, stopAndTranscribe])

  const handleUpdateReview = useCallback(
    (sign: string, status: SignReviewStatus, note?: string) => {
      setSignReviews((prev) => {
        const next = { ...prev, [sign]: { sign, status, note } }
        saveSignReviews(next)
        return next
      })
    },
    [],
  )

  const activeDigit =
    avatarProgress && avatarProgress.currentSignIndex >= 0 && isDigitToken(avatarProgress.currentToken)
      ? avatarProgress.currentToken
      : undefined

  return (
    <>
      {screen === 'start' && (
        <StartScreen
          language={language}
          consent={consent}
          onLanguageChange={setLanguage}
          onConsentChange={setConsent}
          onContinueToSetup={() => setScreen('setup')}
          onSkipToConversation={() => setScreen('conversation')}
        />
      )}

      {screen === 'setup' && (
        <SetupCheckScreen
          consent={consent}
          practiceAvatarStage={
            <AvatarPlayer
              phrase="HELLO PLEASE WAIT"
              requestId={setupAvatarRequestId}
              onStateChange={() => {}}
            />
          }
          practiceCameraStage={
            <CameraSignStage
              active={consent.camera}
              consentCamera={consent.camera}
              videoRef={cameraVideoRef}
              canvasRef={cameraCanvasRef}
              cameraStatus={signRecognizer.cameraStatus}
              wsStatus={signRecognizer.wsStatus}
              handStatus={signRecognizer.handStatus}
              detectedLabel={practiceSignDetected}
            />
          }
          practiceSignDetected={practiceSignDetected}
          onPlayPracticeAvatar={() => setSetupAvatarRequestId((n) => n + 1)}
          onTestMic={async () => {
            if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
              stream.getTracks().forEach((t) => t.stop())
              return true
            } catch {
              return false
            }
          }}
          onBack={() => {
            signRecognizer.sendCommand('reset')
            setPracticeSignDetected('')
            setScreen('start')
          }}
          onFinishSetup={(skipCamera) => {
            signRecognizer.sendCommand('reset')
            setPracticeSignDetected('')
            lastWsSentenceRef.current = ''
            setSignerSentence('')
            setLatestDetectedSign('')
            if (skipCamera) setConsent((c) => ({ ...c, camera: false }))
            setScreen('conversation')
          }}
        />
      )}

      {screen === 'history' && (
        <HistoryScreen
          entries={history}
          onBack={() => setScreen('conversation')}
          onReplayEntry={(entry) => {
            setSpeakerText(entry.englishText)
            setSpeakerOriginalText(
              entry.originalText !== entry.englishText ? entry.originalText : undefined,
            )
            setGlossTokens(entry.glossTokens)
            setAvatarPhrase(entry.glossTokens.join(' ') || entry.englishText)
            setAvatarRequestId((id) => id + 1)
            setTurn('speaker')
            setScreen('conversation')
          }}
          onDeleteAll={() => setHistory([])}
        />
      )}

      {screen === 'review' && (
        <SignReviewScreen
          reviews={signReviews}
          onUpdateReview={handleUpdateReview}
          onBack={() => setScreen('conversation')}
        />
      )}

      {screen === 'conversation' && (
        <ConversationScreen
          turn={turn}
          isPaused={isPaused}
          speakerText={speakerText}
          speakerOriginalText={speakerOriginalText}
          glossTokens={glossTokens}
          unsupportedWords={unsupportedWords}
          activeTokenIndex={avatarProgress?.currentSignIndex ?? -1}
          activeLetter={avatarProgress?.isFingerspelling ? avatarProgress.letter : undefined}
          activeDigit={activeDigit}
          unreviewedTokens={unreviewedTokens}
          glossMode={glossMode}
          speakerDraft={speakerDraft}
          signerSentence={signerSentence}
          messages={history}
          signerTypedDraft={signerTypedDraft}
          latestDetectedSign={latestDetectedSign}
          uiState={uiState}
          stateDetail={stateDetail}
          avatarStage={
            <AvatarPlayer
              phrase={avatarPhrase}
              requestId={avatarRequestId}
              replayId={avatarReplayId}
              isPaused={isPaused || turn !== 'speaker'}
              speed={isSlowSpeed ? 0.6 : 1.0}
              onStateChange={(st) => {
                if (st === 'error') setUiState('disconnected')
              }}
              onProgress={setAvatarProgress}
            />
          }
          cameraStage={
            <CameraSignStage
              active={turn === 'signer' && !isPaused}
              consentCamera={consent.camera}
              isPaused={isPaused}
              videoRef={cameraVideoRef}
              canvasRef={cameraCanvasRef}
              cameraStatus={signRecognizer.cameraStatus}
              wsStatus={signRecognizer.wsStatus}
              handStatus={signRecognizer.handStatus}
              detectedLabel={latestDetectedSign}
            />
          }
          onToggleTurn={() =>
            setTurn((t) => {
              const next = t === 'speaker' ? 'signer' : 'speaker'
              if (next === 'speaker') {
                setUiState('ready')
                setStateDetail(undefined)
              }
              return next
            })
          }
          onTogglePause={() => setIsPaused((p) => !p)}
          onOpenHistory={() => setScreen('history')}
          onOpenReview={() => setScreen('review')}
          onOpenHelp={() => setHelpOpen(true)}
          onSpeakerDraftChange={setSpeakerDraft}
          onSpeakerSubmit={handleSpeakerSubmit}
          onHoldSpeakStart={handleHoldSpeakStart}
          onHoldSpeakEnd={handleHoldSpeakEnd}
          isRecordingSpeech={isRecording}
          isTranscribingSpeech={isUploading}
          onReplayAvatar={() => setAvatarReplayId((id) => id + 1)}
          onToggleSlower={() => setIsSlowSpeed((s) => !s)}
          isSlowSpeed={isSlowSpeed}
          onSignerSignal={(phrase) => {
            appendHistory('signer', phrase, phrase, [])
            if (turn === 'signer') {
              setUiState('ready')
              setStateDetail(undefined)
              setTurn('speaker')
            }
          }}
          onSignerTypedDraftChange={setSignerTypedDraft}
          onSignerTypedSubmit={() => {
            const text = signerTypedDraft.trim()
            if (!text) return
            appendHistory('signer', text, text, [])
            setSignerTypedDraft('')
          }}
          onSignerSend={() => {
            const text = signerSentence.trim()
            if (!text) return
            signRecognizer.sendCommand('send')
            lastWsSentenceRef.current = ''
            appendHistory('signer', text, text, [])
            setSignerSentence('')
            setLatestDetectedSign('')
            setUiState('ready')
            setStateDetail(undefined)
            setTurn('speaker')
          }}
          onSignerDeleteLast={() => {
            signRecognizer.sendCommand('delete_last')
            const updated = signerSentence.split(' ').slice(0, -1).join(' ')
            lastWsSentenceRef.current = updated
            setSignerSentence(updated)
          }}
          onSignerClear={() => {
            signRecognizer.sendCommand('clear')
            lastWsSentenceRef.current = ''
            setSignerSentence('')
            setLatestDetectedSign('')
          }}
          onRetry={
            lastFailedText
              ? () => {
                  void handleSpeakerSubmit(lastFailedText)
                }
              : undefined
          }
        />
      )}

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  )
}

export default App
