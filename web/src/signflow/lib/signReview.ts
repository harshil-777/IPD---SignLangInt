import { SUPPORTED_TOKEN_SET } from './islVocabulary'

export type SignReviewStatus = 'approved' | 'unreviewed' | 'wrong' | 'unclear'

export type SignReviewEntry = {
  sign: string
  status: SignReviewStatus
  note?: string
}

const STORAGE_KEY = 'sli_sign_reviews_v1'

export function getAllReviewableSigns(): string[] {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  const digits = '0123456789'.split('')
  const words = Array.from(SUPPORTED_TOKEN_SET)
  return Array.from(new Set([...letters, ...digits, ...words]))
}

export function loadSignReviews(): Record<string, SignReviewEntry> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, SignReviewEntry>
  } catch {
    return {}
  }
}

export function saveSignReviews(reviews: Record<string, SignReviewEntry>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews))
  } catch {
    // Ignore storage quota issues
  }
}

export function getSignReviewStatus(
  token: string,
  reviews: Record<string, SignReviewEntry>,
): SignReviewStatus {
  return reviews[token]?.status ?? 'unreviewed'
}
