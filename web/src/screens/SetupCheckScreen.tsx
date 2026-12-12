import { ArrowLeft, ArrowRight, Camera, CheckCircle2, Mic, Play } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { AppConsent } from '@/types/conversation'

export interface SetupCheckScreenProps {
  consent: AppConsent
  practiceAvatarStage: ReactNode
  practiceCameraStage: ReactNode
  practiceSignDetected: string
  onPlayPracticeAvatar: () => void
  onTestMic?: () => Promise<boolean>
  onBack: () => void
  onFinishSetup: (skipCamera: boolean) => void
}

export function SetupCheckScreen({
  consent,
  practiceAvatarStage,
  practiceCameraStage,
  practiceSignDetected,
  onPlayPracticeAvatar,
  onTestMic,
  onBack,
  onFinishSetup,
}: SetupCheckScreenProps) {
  const [micTested, setMicTested] = useState<'idle' | 'ok' | 'failed'>('idle')
  const [avatarTested, setAvatarTested] = useState(false)

  const handleMicCheck = async () => {
    if (!onTestMic) {
      setMicTested('ok')
      return
    }
    const ok = await onTestMic()
    setMicTested(ok ? 'ok' : 'failed')
  }

  return (
    <div className="min-h-screen bg-desk text-ink px-4 py-8 sm:px-6">
      <main className="mx-auto flex max-w-5xl flex-col gap-6 rounded-xl border-2 border-ink/20 bg-paper p-6 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink/10 pb-4">
          <div>
            <h1 className="font-bold text-[26px] leading-tight">Setup check</h1>
            <p className="text-[18px] text-ink/80">
              Test microphone and avatar playback, then check your camera framing. Camera steps can be skipped.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/30 bg-paper px-4 font-semibold text-ink hover:bg-desk"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back</span>
          </button>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Speaker check: microphone + one practice avatar sentence */}
          <section aria-label="Speaker setup check" className="flex flex-col gap-4 rounded-xl border-2 border-speaker p-5">
            <h2 className="font-bold text-[20px] text-speaker">1. Speaker: microphone &amp; practice avatar</h2>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!consent.microphone}
                onClick={handleMicCheck}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-speaker bg-paper px-4 font-semibold text-speaker hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
                <span>{consent.microphone ? 'Check microphone' : 'Microphone disabled'}</span>
              </button>
              {micTested === 'ok' && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-confirm text-[18px]">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Microphone ready
                </span>
              )}
              {micTested === 'failed' && (
                <span className="font-semibold text-alert text-[18px]">
                  Microphone unavailable — you can still type
                </span>
              )}
            </div>

            <div className="h-[220px] overflow-hidden rounded-lg border-2 border-ink/20 bg-paper">
              {practiceAvatarStage}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[18px] text-ink/85">
                Practice sentence: <strong>&ldquo;Hello, please wait&rdquo;</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setAvatarTested(true)
                  onPlayPracticeAvatar()
                }}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-speaker px-5 font-bold text-paper"
              >
                <Play className="h-5 w-5" aria-hidden="true" />
                <span>{avatarTested ? 'Play again' : 'Play practice sign'}</span>
              </button>
            </div>
          </section>

          {/* Signer check: camera, hands in frame, lighting, one practice sign */}
          <section aria-label="Signer setup check" className="flex flex-col gap-4 rounded-xl border-2 border-signer p-5">
            <h2 className="font-bold text-[20px] text-signer">2. Signer: camera, lighting &amp; practice sign</h2>

            <ul className="list-disc pl-6 text-[18px] text-ink/85 space-y-1">
              <li>Keep good front lighting on your hands.</li>
              <li>Make sure both hands and wrists stay inside the camera frame.</li>
              <li>Try one sign (for example <strong>HELLO</strong> or <strong>A</strong>).</li>
            </ul>

            <div className="h-[220px] overflow-hidden rounded-lg border-2 border-ink/20 bg-desk">
              {practiceCameraStage}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[18px] font-semibold text-ink">
                Practice sign detected:{' '}
                <span className="text-signer">{practiceSignDetected || 'Waiting...'}</span>
              </p>
              <button
                type="button"
                onClick={() => onFinishSetup(true)}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/40 bg-paper px-4 font-semibold text-ink hover:bg-desk"
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span>Skip camera steps</span>
              </button>
            </div>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-3 border-t-2 border-ink/10 pt-4">
          <button
            type="button"
            onClick={() => onFinishSetup(false)}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-confirm px-6 font-bold text-paper"
          >
            <span>Start conversation</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </footer>
      </main>
    </div>
  )
}
