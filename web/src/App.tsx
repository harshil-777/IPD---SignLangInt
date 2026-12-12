import { useState } from 'react'
import { HelpDialog } from '@/components/HelpDialog'
import {
  ConversationScreen,
  FakeAvatarStage,
  FakeCameraStage,
} from '@/screens/ConversationScreen'
import { HistoryScreen } from '@/screens/HistoryScreen'
import { SetupCheckScreen } from '@/screens/SetupCheckScreen'
import { StartScreen } from '@/screens/StartScreen'
import type {
  AppConsent,
  AppScreen,
  ConversationTurn,
  HistoryEntry,
  SupportedLanguage,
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

  const [turn, setTurn] = useState<ConversationTurn>('speaker')
  const [isPaused, setIsPaused] = useState(false)
  const [speakerText, setSpeakerText] = useState('Where do you live?')
  const [glossTokens, setGlossTokens] = useState(['YOU', 'LIVE', 'WHERE'])
  const [speakerDraft, setSpeakerDraft] = useState('')
  const [signerSentence, setSignerSentence] = useState('')
  const [signerTypedDraft, setSignerTypedDraft] = useState('')
  const [isSlowSpeed, setIsSlowSpeed] = useState(false)
  const [history, setHistory] = useState<HistoryEntry[]>([
    {
      id: 'initial-1',
      role: 'speaker',
      originalText: 'Where do you live?',
      englishText: 'Where do you live?',
      glossTokens: ['YOU', 'LIVE', 'WHERE'],
      timestamp: '12:00',
    },
  ])

  const appendHistory = (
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
  }

  const handleSpeakerSubmit = (msg: string) => {
    const trimmed = msg.trim()
    if (!trimmed) return
    const tokens = trimmed
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '')
      .split(/\s+/)
      .filter(Boolean)
    setSpeakerText(trimmed)
    setGlossTokens(tokens)
    setSpeakerDraft('')
    setTurn('speaker')
    appendHistory('speaker', trimmed, trimmed, tokens)
  }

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
          practiceAvatarStage={<FakeAvatarStage phrase="HELLO WAIT" />}
          practiceCameraStage={<FakeCameraStage active={consent.camera} />}
          practiceSignDetected=""
          onPlayPracticeAvatar={() => {}}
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
            setGlossTokens(entry.glossTokens)
            setTurn('speaker')
            setScreen('conversation')
          }}
          onDeleteAll={() => setHistory([])}
        />
      )}

      {screen === 'conversation' && (
        <ConversationScreen
          turn={turn}
          isPaused={isPaused}
          speakerText={speakerText}
          glossTokens={glossTokens}
          activeTokenIndex={0}
          speakerDraft={speakerDraft}
          signerSentence={signerSentence}
          signerTypedDraft={signerTypedDraft}
          latestDetectedSign=""
          uiState="ready"
          avatarStage={<FakeAvatarStage phrase={glossTokens.join(' ')} />}
          cameraStage={<FakeCameraStage active={turn === 'signer' && !isPaused} />}
          onToggleTurn={() => setTurn((t) => (t === 'speaker' ? 'signer' : 'speaker'))}
          onTogglePause={() => setIsPaused((p) => !p)}
          onOpenHistory={() => setScreen('history')}
          onOpenHelp={() => setHelpOpen(true)}
          onSpeakerDraftChange={setSpeakerDraft}
          onSpeakerSubmit={handleSpeakerSubmit}
          onHoldSpeakStart={() => {}}
          onHoldSpeakEnd={() => {}}
          onReplayAvatar={() => {}}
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
        />
      )}

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  )
}

export default App
