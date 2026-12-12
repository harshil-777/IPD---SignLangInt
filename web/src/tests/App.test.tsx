import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@/App'
import { StatusMessage } from '@/components/StatusMessage'
import type { UiStateKind } from '@/types/conversation'

describe('Phase 2 UI & UX flows', () => {
  it('walks through Start -> Setup Check -> Skip camera -> Conversation -> History', () => {
    render(<App />)

    // Start screen: language & consent visible
    expect(screen.getByText(/Two-way Indian Sign Language conversation/i)).toBeInTheDocument()
    const hindiBtn = screen.getByRole('radio', { name: /Hindi/i })
    fireEvent.click(hindiBtn)
    expect(hindiBtn).toHaveAttribute('aria-checked', 'true')

    // Go to setup check
    fireEvent.click(screen.getByRole('button', { name: /Continue to setup check/i }))
    expect(screen.getByText(/Setup check/i)).toBeInTheDocument()

    // Skip camera steps -> lands on Conversation
    fireEvent.click(screen.getByRole('button', { name: /Skip camera steps/i }))
    expect(screen.getByText(/Speaker's turn \(active\)/i)).toBeInTheDocument()

    // Signer always sees "I don't understand" and "Please type it"
    expect(screen.getByRole('button', { name: /I don't understand/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Please type it/i })).toBeInTheDocument()

    // Speaker quick phrase adds to conversation & history
    fireEvent.click(screen.getByRole('button', { name: 'Thank you' }))
    expect(screen.getAllByText('Thank you').length).toBeGreaterThanOrEqual(2)

    // History screen shows turns and supports Delete all
    fireEvent.click(screen.getByRole('button', { name: /History/i }))
    expect(screen.getByText(/Conversation history/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Delete all/i }))
    expect(screen.getByText(/No messages in this conversation yet/i)).toBeInTheDocument()
  })

  it('renders clear next-step guidance for every required state', () => {
    const states: Exclude<UiStateKind, 'ready'>[] = [
      'permission_denied',
      'loading',
      'no_hands',
      'hands_cut_off',
      'low_confidence',
      'no_speech_heard',
      'unsure_transcript',
      'word_avatar_cannot_sign',
      'disconnected',
    ]

    for (const s of states) {
      const { unmount } = render(<StatusMessage state={s} onRetry={() => {}} />)
      expect(screen.getByRole(s === 'loading' || s === 'no_hands' || s === 'low_confidence' || s === 'word_avatar_cannot_sign' ? 'status' : 'alert')).toBeInTheDocument()
      unmount()
    }
  })
})
