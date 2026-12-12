import { ArrowRight, Camera, Cloud, Mic, MessagesSquare } from 'lucide-react'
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
  const permissions = [
    ['microphone', Mic, 'Microphone', 'Turn speech into editable text. Audio is not saved.'],
    ['camera', Camera, 'Camera', 'Video stays here. Only hand positions are sent for recognition.'],
    ['cloudProcessing', Cloud, 'Groq cloud processing', 'Use cloud services for speech and translation. Turn off for offline typing.'],
  ] as const

  return (
    <main className="start">
      <div className="start-brand"><MessagesSquare aria-hidden /> SLI <span>Sign Language Interpreter</span></div>
      <div className="start-layout">
        <section className="intro">
          <h1>Two-way Indian Sign Language conversation</h1>
          <p>Speak or type and watch the avatar sign your words. The other person can reply by signing on camera or typing.</p>
          <img src="/conversation.webp" alt="" width="1080" height="720" />
        </section>
        <section className="preferences" aria-label="Conversation settings">
          <h2 id="language-heading">Speaker language</h2>
          <div className="languages" role="radiogroup" aria-labelledby="language-heading">
            {(['en', 'hi'] as const).map(code => (
              <label key={code}>
                <input type="radio" name="language" checked={language === code}
                  onChange={() => onLanguageChange(code)} />
                <span>{code === 'en' ? 'English' : <>Hindi <span lang="hi">हिन्दी</span></>}</span>
              </label>
            ))}
          </div>
          <h2>Permissions</h2>
          {permissions.map(([key, Icon, title, description]) => (
            <label className="permission" key={key}>
              <Icon aria-hidden />
              <span><strong>{title}</strong>{description}</span>
              <input type="checkbox" checked={consent[key]} aria-label={title}
                onChange={e => onConsentChange({ ...consent, [key]: e.target.checked })} />
            </label>
          ))}
          <button className="start-action" onClick={onContinueToSetup}>
            Continue to setup check <ArrowRight aria-hidden />
          </button>
          <button className="skip" onClick={onSkipToConversation}>Go straight to conversation</button>
        </section>
      </div>
    </main>
  )
}
