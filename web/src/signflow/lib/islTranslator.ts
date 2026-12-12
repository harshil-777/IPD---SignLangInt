import { textToGloss } from '../components/avatar/textToGloss'
import type { GlossResponse } from '@/types/api'
import { SUPPORTED_TOKEN_SET, sanitizeTokens } from './islVocabulary'

export type TranslationMode = 'online' | 'offline'

export type TranslationResult = {
  tokens: string[]
  glossText: string
  mode: TranslationMode
  unsupportedWords: string[]
  englishText: string
}

const API_ENDPOINT = '/api/gloss'
const API_TIMEOUT_MS = 3800

export class TranslationAbortedError extends Error {
  constructor() {
    super('translation aborted')
    this.name = 'TranslationAbortedError'
  }
}

/**
 * Deterministic offline rule-based translation via `textToGloss`. Never throws;
 * preserves digits 0-9 and tracks dropped/fingerspelled words.
 */
export function translateOffline(text: string): TranslationResult {
  try {
    const result = textToGloss(text) as {
      tokens?: string[]
      droppedWords?: string[]
    }
    const rawTokens = result?.tokens ?? []
    const tokens = sanitizeTokens(rawTokens)
    const unsupportedWords: string[] = [...(result?.droppedWords ?? [])]

    for (const raw of rawTokens) {
      const upper = String(raw ?? '').trim().toUpperCase()
      if (
        upper.length > 1 &&
        !SUPPORTED_TOKEN_SET.has(upper) &&
        !unsupportedWords.includes(upper)
      ) {
        unsupportedWords.push(upper)
      }
    }

    if (tokens.length > 0) {
      return {
        tokens,
        glossText: tokens.join(' '),
        mode: 'offline',
        unsupportedWords,
        englishText: text.trim(),
      }
    }
  } catch (error) {
    console.warn('[ISL] offline engine threw, falling back to raw text:', error)
  }
  const fallback = sanitizeTokens(text.toUpperCase().split(/\s+/))
  return {
    tokens: fallback,
    glossText: fallback.join(' '),
    mode: 'offline',
    unsupportedWords: [],
    englishText: text.trim(),
  }
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export async function translateToGloss(
  text: string,
  options?: {
    language?: string
    useCloud?: boolean
    signal?: AbortSignal
  },
): Promise<TranslationResult> {
  const trimmed = text.trim()
  if (!trimmed) {
    return {
      tokens: [],
      glossText: '',
      mode: 'offline',
      unsupportedWords: [],
      englishText: '',
    }
  }

  const language = options?.language ?? 'en'
  const useCloud = options?.useCloud ?? true
  const externalSignal = options?.signal

  if (externalSignal?.aborted) throw new TranslationAbortedError()
  if (!useCloud && language === 'en') return translateOffline(trimmed)
  if (isOffline()) return translateOffline(trimmed)

  const controller = new AbortController()
  const abortForExternal = () => controller.abort()
  externalSignal?.addEventListener('abort', abortForExternal)
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS)

  try {
    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: trimmed, language }),
      signal: controller.signal,
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error(`/api/gloss responded ${response.status}`)
    }

    const data = (await response.json()) as GlossResponse
    const tokens = sanitizeTokens(data?.tokens)
    if (tokens.length === 0) {
      throw new Error('Backend returned no playable tokens')
    }

    return {
      tokens,
      glossText: tokens.join(' '),
      mode: data.mode ?? 'online',
      unsupportedWords: data.unsupported_words ?? [],
      englishText: data.english_text || trimmed,
    }
  } catch (error) {
    if (externalSignal?.aborted) throw new TranslationAbortedError()
    const reason = error instanceof Error ? error.message : String(error)
    console.warn(`[ISL] Backend gloss failed (${reason}); using offline rules.`)
    return translateOffline(trimmed)
  } finally {
    clearTimeout(timeoutId)
    externalSignal?.removeEventListener('abort', abortForExternal)
  }
}
