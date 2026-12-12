import { ArrowRight, Camera, Cloud, Hand, Languages, Mic, ShieldCheck, Volume2 } from 'lucide-react'
import type { AppConsent, SupportedLanguage } from '@/types/conversation'

export interface StartScreenProps {
  language: SupportedLanguage
  consent: AppConsent
  onLanguageChange: (lang: SupportedLanguage) => void
  onConsentChange: (next: AppConsent) => void
  onContinueToSetup: () => void
  onSkipToConversation: () => void
}

export function StartScreen({
  language,
  consent,
  onLanguageChange,
  onConsentChange,
  onContinueToSetup,
  onSkipToConversation,
}: StartScreenProps) {
  return (
    <div className="min-h-screen bg-desk text-ink px-4 py-8 sm:px-6">
      <main className="mx-auto flex max-w-4xl flex-col gap-6 rounded-xl border-2 border-ink/20 bg-paper p-6 sm:p-8">
        <header className="flex items-center gap-4 border-b-2 border-ink/10 pb-5">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-signer text-paper font-bold text-[20px]">
            SLI
          </span>
          <div>
            <h1 className="font-bold text-[26px] leading-tight">
              Two-way Indian Sign Language conversation
            </h1>
            <p className="mt-1 text-[18px] text-ink/80">
              Speak or type to see a 3D avatar sign, then let the signer reply by camera or text.
            </p>
          </div>
        </header>

        {/* How it works */}
        <section aria-labelledby="how-it-works-heading" className="grid gap-4 sm:grid-cols-2">
          <h2 id="how-it-works-heading" className="sr-only">
            How turns work
          </h2>
          <div className="rounded-lg border-2 border-speaker bg-paper p-4">
            <div className="flex items-center gap-2 text-speaker font-bold text-[18px]">
              <Volume2 className="h-6 w-6" aria-hidden="true" />
              <span>Speaker&apos;s turn</span>
            </div>
            <p className="mt-2 text-[18px] text-ink/85">
              Speak or type a message. The app turns it into ISL gloss and signs it with the 3D avatar alongside large text.
            </p>
          </div>
          <div className="rounded-lg border-2 border-signer bg-paper p-4">
            <div className="flex items-center gap-2 text-signer font-bold text-[18px]">
              <Hand className="h-6 w-6" aria-hidden="true" />
              <span>Signer&apos;s turn</span>
            </div>
            <p className="mt-2 text-[18px] text-ink/85">
              Sign in front of the camera or type anytime. Camera video stays on your device — only hand landmarks are sent.
            </p>
          </div>
        </section>

        {/* Language choice */}
        <section aria-labelledby="language-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Languages className="h-5 w-5 text-speaker" aria-hidden="true" />
            <h2 id="language-heading" className="font-bold text-[20px]">
              Speaker language
            </h2>
          </div>
          <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Speaker language">
            <button
              type="button"
              role="radio"
              aria-checked={language === 'en'}
              onClick={() => onLanguageChange('en')}
              className={`min-h-14 rounded-lg border-2 px-6 font-semibold ${
                language === 'en'
                  ? 'border-speaker bg-speaker text-paper'
                  : 'border-ink/30 bg-paper text-ink hover:bg-desk'
              }`}
            >
              English
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={language === 'hi'}
              onClick={() => onLanguageChange('hi')}
              lang="hi"
              className={`min-h-14 rounded-lg border-2 px-6 font-semibold ${
                language === 'hi'
                  ? 'border-speaker bg-speaker text-paper'
                  : 'border-ink/30 bg-paper text-ink hover:bg-desk'
              }`}
            >
              Hindi (हिन्दी)
            </button>
          </div>
        </section>

        {/* Consent controls */}
        <section aria-labelledby="consent-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-confirm" aria-hidden="true" />
            <h2 id="consent-heading" className="font-bold text-[20px]">
              Permissions and privacy choices
            </h2>
          </div>

          <div className="flex flex-col gap-3">
            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border-2 border-ink/20 bg-desk/50 p-4">
              <input
                type="checkbox"
                checked={consent.microphone}
                onChange={(e) => onConsentChange({ ...consent, microphone: e.target.checked })}
                className="mt-1 h-6 w-6 shrink-0 accent-speaker"
              />
              <div>
                <span className="inline-flex items-center gap-2 font-semibold text-[18px]">
                  <Mic className="h-5 w-5 text-speaker" aria-hidden="true" />
                  Use microphone for speech-to-text
                </span>
                <p className="text-[18px] text-ink/75">
                  Audio is transcribed in memory and never stored. You can always type instead.
                </p>
              </div>
            </label>

            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border-2 border-ink/20 bg-desk/50 p-4">
              <input
                type="checkbox"
                checked={consent.camera}
                onChange={(e) => onConsentChange({ ...consent, camera: e.target.checked })}
                className="mt-1 h-6 w-6 shrink-0 accent-signer"
              />
              <div>
                <span className="inline-flex items-center gap-2 font-semibold text-[18px]">
                  <Camera className="h-5 w-5 text-signer" aria-hidden="true" />
                  Use camera for sign recognition
                </span>
                <p className="text-[18px] text-ink/75">
                  Video never leaves this device. Only hand landmark points are sent to the recogniser.
                </p>
              </div>
            </label>

            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border-2 border-ink/20 bg-desk/50 p-4">
              <input
                type="checkbox"
                checked={consent.cloudProcessing}
                onChange={(e) => onConsentChange({ ...consent, cloudProcessing: e.target.checked })}
                className="mt-1 h-6 w-6 shrink-0 accent-confirm"
              />
              <div>
                <span className="inline-flex items-center gap-2 font-semibold text-[18px]">
                  <Cloud className="h-5 w-5 text-confirm" aria-hidden="true" />
                  Allow Groq cloud processing for speech and AI gloss
                </span>
                <p className="text-[18px] text-ink/75">
                  If unchecked, typed input uses offline ISL grammar rules only.
                </p>
              </div>
            </label>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3 border-t-2 border-ink/10 pt-5">
          <button
            type="button"
            onClick={onContinueToSetup}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-signer px-6 font-bold text-paper hover:opacity-95"
          >
            <span>Continue to setup check</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSkipToConversation}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-5 font-semibold text-ink hover:bg-desk"
          >
            <span>Go straight to conversation</span>
          </button>
        </div>
      </main>
    </div>
  )
}
