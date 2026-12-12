import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HelpDialog } from '@/components/HelpDialog'
import { useSpeechRecorder } from '@/hooks/useSpeechRecorder'
import {
  ConversationScreen,
  FakeCameraStage,
} from '@/screens/ConversationScreen'
import { HistoryScreen } from '@/screens/HistoryScreen'
import { SetupCheckScreen } from '@/screens/SetupCheckScreen'
import { SignReviewScreen } from '@/screens/SignReviewScreen'
import { StartScreen } from '@/screens/StartScreen'
import {
  AvatarPlayer,
  type SignProgress,
} from '@/signflow/components/avatar/AvatarPlayer'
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
  const [speakerText, setSpeakerText] = useState('Where do you live?')
  const [speakerOriginalText, setSpeakerOriginalText] = useState<string | undefined>(undefined)
  const [glossTokens, setGlossTokens] = useState<string[]>(['YOU', 'LIVE', 'WHERE'])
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
  const [avatarPhrase, setAvatarPhrase] = useState('YOU LIVE WHERE')
  const [avatarRequestId, setAvatarRequestId] = useState(0)
  const [avatarReplayId, setAvatarReplayId] = useState(0)
  const [avatarProgress, setAvatarProgress] = useState<SignProgress | null>(null)
  const [setupAvatarRequestId, setSetupAvatarRequestId] = useState(0)

  const [history, setHistory] = useState<HistoryEntry[]>([])
  const glossAbortRef = useRef<AbortController | null>(null)

  const { isRecording, isUploading, startRecording, stopAndTranscribe } = useSpeechRecorder()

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
          practiceCameraStage={<FakeCameraStage active={consent.camera} />}
          practiceSignDetected=""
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
          onBack={() => setScreen('start')}
          onFinishSetup={(skipCamera) => {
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
          signerTypedDraft={signerTypedDraft}
          latestDetectedSign=""
          uiState={uiState}
          stateDetail={stateDetail}
          avatarStage={
            <AvatarPlayer
              phrase={avatarPhrase}
              requestId={avatarRequestId}
              replayId={avatarReplayId}
              isPaused={isPaused}
              speed={isSlowSpeed ? 0.6 : 1.0}
              onStateChange={(st) => {
                if (st === 'error') setUiState('disconnected')
              }}
              onProgress={setAvatarProgress}
            />
          }
          cameraStage={<FakeCameraStage active={turn === 'signer' && !isPaused} />}
          onToggleTurn={() => setTurn((t) => (t === 'speaker' ? 'signer' : 'speaker'))}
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
            setSignerSentence(phrase)
            setTurn('signer')
          }}
          onSignerTypedDraftChange={setSignerTypedDraft}
          onSignerTypedSubmit={() => {
            const text = signerTypedDraft.trim()
            if (!text) return
            appendHistory('signer', text, text, [])
            setSignerSentence(text)
            setSignerTypedDraft('')
          }}
          onSignerSend={() => {
            const text = signerSentence.trim()
            if (!text) return
            appendHistory('signer', text, text, [])
            setSignerSentence('')
            setTurn('speaker')
          }}
          onSignerDeleteLast={() =>
            setSignerSentence((s) => s.split(' ').slice(0, -1).join(' '))
          }
          onSignerClear={() => setSignerSentence('')}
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
