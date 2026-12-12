import { describe, expect, it } from 'vitest'
import { textToGloss } from '@/signflow/components/avatar/textToGloss'
import { DIGITS } from '@/signflow/components/avatar/animations/digits'
import * as wordAnimations from '@/signflow/components/avatar/animations/words'
import * as alphabetAnimations from '@/signflow/components/avatar/animations/alphabets'
import { translateOffline } from '@/signflow/lib/islTranslator'

describe('Phase 3 ISL gloss & animation coverage (every row in table)', () => {
  it('Row 1 (Numbers vanish): preserves digits in "Was it 10 at night?"', () => {
    const res = translateOffline('Was it 10 at night?')
    expect(res.tokens).toContain('1')
    expect(res.tokens).toContain('0')
    expect(res.tokens).toContain('NIGHT')
    for (const d of '0123456789') {
      expect(typeof (DIGITS as Record<string, unknown>)[d]).toBe('function')
    }
  })

  it('Row 2 (Time words missing): TODAY, YESTERDAY, TOMORROW, NIGHT have animations', () => {
    const wordsMap = wordAnimations as Record<string, unknown>
    for (const tok of ['TODAY', 'YESTERDAY', 'TOMORROW', 'NIGHT']) {
      expect(typeof wordsMap[tok]).toBe('function')
    }
  })

  it('Row 3 (Recognised words missing): all 9 extra recognised words have animations', () => {
    const wordsMap = wordAnimations as Record<string, unknown>
    for (const tok of ['ACCIDENT', 'ATTACK', 'BIKE', 'CYCLE', 'DAUGHTER', 'KIDNAP', 'PULL', 'PUSH', 'THEFT']) {
      expect(typeof wordsMap[tok]).toBe('function')
    }
    const res = translateOffline('My daughter saw a bike accident')
    expect(res.tokens).toContain('DAUGHTER')
    expect(res.tokens).toContain('BIKE')
    expect(res.tokens).toContain('ACCIDENT')
  })

  it('Row 4 (Broken word roots): injured, have, hurt map cleanly without broken fingerspelling', () => {
    const res1 = translateOffline('I am injured')
    expect(res1.tokens).toContain('PAIN')
    expect(res1.tokens).not.toContain('J')

    const res2 = translateOffline('I have a book')
    expect(res2.tokens).toContain('KEEP')
    expect(res2.tokens).toContain('BOOK')

    const res3 = translateOffline('My hand hurts')
    expect(res3.tokens).toContain('PAIN')
  })

  it('Row 5 (Negation spelled out): "not" maps to NO rather than N O T', () => {
    const res = translateOffline('I do not understand')
    expect(res.tokens).toEqual(['I', 'UNDERSTAND', 'NO'])
  })

  it('Row 6 (Meaning lost): dropped possessives like his/her are surfaced in droppedWords', () => {
    const raw = textToGloss('His bag is here') as { tokens: string[]; droppedWords: string[] }
    expect(raw.droppedWords).toContain('HIS')

    const res = translateOffline('His bag is here')
    expect(res.unsupportedWords).toContain('HIS')
  })

  it('Row 9 (All 26 letters exist in alphabet animations)', () => {
    const alphaMap = alphabetAnimations as Record<string, unknown>
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      expect(typeof alphaMap[ch]).toBe('function')
    }
  })
})
