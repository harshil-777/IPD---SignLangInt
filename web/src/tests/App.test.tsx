import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/SigningAvatar', () => ({
  AvatarPlayer: ({ phrase }: { phrase: string }) => (
    <div data-testid="mock-avatar-player">Avatar: {phrase}</div>
  ),
}))

import App from '@/App'
import { StatusMessage } from '@/components/StatusMessage'
import type { UiStateKind } from '@/types/conversation'

describe('Phase 2 & 3 UI & UX flows', () => {
  it('walks through Start -> Setup Check -> Skip camera -> Conversation -> History & Review', () => {
    render(<App />)

    expect(screen.getByText(/Two-way Indian Sign Language conversation/i)).toBeInTheDocument()
    const hindiBtn = screen.getByRole('radio', { name: /Hindi/i })
    fireEvent.click(hindiBtn)
    expect(hindiBtn).toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: /Continue to setup check/i }))
    expect(screen.getByText(/Setup check/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Skip camera steps/i }))
    expect(screen.getByText(/Speaker's turn/i)).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /Replay/i })).toBeDisabled()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(screen.getByRole('button', { name: /I don't understand/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Please type it/i })).toBeInTheDocument()

    // Open Sign review screen
    fireEvent.click(screen.getByRole('button', { name: /Sign review/i }))
    expect(screen.getByText(/Sign review \(Deaf reviewer tool\)/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Back$/i }))

    // Open History screen
    fireEvent.click(screen.getByRole('button', { name: /History/i }))
    expect(screen.getByText(/Conversation history/i)).toBeInTheDocument()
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
      expect(
        screen.getByRole(
          s === 'loading' || s === 'no_hands' || s === 'low_confidence' || s === 'word_avatar_cannot_sign'
            ? 'status'
            : 'alert',
        ),
      ).toBeInTheDocument()
      unmount()
    }
  })
})
