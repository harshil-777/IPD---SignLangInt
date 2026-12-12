/**
 * Canonical ISL gloss tokens playable by the 3D avatar.
 */
export const SUPPORTED_TOKENS: readonly string[] = [
  'YOU', 'HOME', 'TIME', 'PERSON', 'HELLO', 'HELP', 'PLEASE', 'SORRY', 'WELCOME', 'GOOD', 'BAD', 'STOP', 'WAIT',
  'COME', 'GO', 'WANT', 'NEED', 'LIKE', 'KNOW', 'UNDERSTAND', 'ASK', 'DRINK', 'EAT', 'WATER', 'GIVE', 'TAKE',
  'SHOW', 'LOOK', 'SEE', 'LISTEN', 'TALK', 'START', 'FINISH', 'AGAIN', 'SLEEP', 'TOILET', 'DOCTOR', 'HOSPITAL',
  'ANSWER', 'TELL', 'FOOD',
  'PAIN', 'SCHOOL', 'CLASS', 'TEACHER', 'STUDENT', 'BOOK', 'READ', 'WRITE', 'STUDY', 'LEARN', 'EXAM', 'QUESTION',
  'PROJECT', 'COMPUTER', 'COLLEGE', 'PHONE', 'MOBILE', 'EMERGENCY', 'DANGER', 'SAFE', 'POLICE', 'WHAT', 'WHY',
  'WHEN', 'WHERE', 'WHO', 'HOW', 'WHICH', 'HOW_MUCH', 'HOW_MANY', 'ROAD', 'CAR', 'BUS', 'TRAIN', 'MARKET', 'SHOP',
  'CITY', 'VILLAGE', 'PARK', 'OFFICE', 'MILK', 'TEA', 'COFFEE', 'FRUIT', 'VEGETABLE', 'RICE', 'BREAD', 'BREAKFAST',
  'LUNCH', 'DINNER', 'HOUSE', 'ROOM', 'DOOR', 'WINDOW', 'CHAIR', 'TABLE', 'BAG', 'CLOTHES', 'KEY', 'MONEY', 'MAN',
  'WOMAN', 'CHILD', 'BOY', 'GIRL', 'PARENT', 'FAMILY', 'FRIEND', 'NEIGHBOR', 'MOTHER', 'FATHER', 'BROTHER', 'SISTER',
  'NAME', 'AGE', 'LIVE', 'WORK', 'PLAY', 'WALK', 'RUN', 'SIT', 'STAND', 'COME_IN', 'GO_OUT', 'OPEN', 'CLOSE', 'BRING',
  'SEND', 'RECEIVE', 'KEEP', 'USE', 'MAKE', 'DO', 'TRY', 'NEED_HELP', 'BEGIN', 'CHANGE', 'WAIT_MINUTE', 'REMEMBER',
  'FORGET', 'THINK', 'FEEL', 'BELIEVE', 'BECAUSE', 'HAPPY', 'SAD', 'ANGRY', 'SCARED', 'CONFUSED', 'TIRED', 'READY',
  'LATE', 'EARLY', 'IMPORTANT', 'YES', 'NO', 'THANK_YOU',
  'I', 'MY', 'YOUR', 'LOVE', 'MEET', 'MORNING',
  'TODAY', 'YESTERDAY', 'TOMORROW', 'NIGHT',
  'ACCIDENT', 'ATTACK', 'BIKE', 'CYCLE', 'DAUGHTER', 'KIDNAP', 'PULL', 'PUSH', 'THEFT',
]

export const SUPPORTED_TOKEN_SET: ReadonlySet<string> = new Set(SUPPORTED_TOKENS)

/** A single A-Z letter (fingerspelling). */
export function isFingerspellToken(token: string): boolean {
  return /^[A-Z]$/.test(token)
}

export function isDigitToken(token: string): boolean {
  return /^[0-9]$/.test(token)
}

/** True when `AvatarPlayer` can play this token directly without translating. */
export function isPlayableToken(token: string): boolean {
  return SUPPORTED_TOKEN_SET.has(token) || isFingerspellToken(token) || isDigitToken(token)
}

/**
 * Coerce an arbitrary token list into tokens the avatar can always play.
 * Preserves 0-9 digits; expands unknown words into individual letters.
 */
export function sanitizeTokens(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const output: string[] = []
  for (const entry of input) {
    const normalized = String(entry ?? '').trim().toUpperCase().replace(/[-\s]+/g, '_')
    const token = normalized.replace(/[^A-Z0-9_]/g, '')
    if (!token) continue
    if (SUPPORTED_TOKEN_SET.has(token) || token.length === 1) {
      output.push(token)
      continue
    }
    for (const ch of token.replace(/_/g, '')) {
      if (ch) output.push(ch)
    }
  }
  return output
}

/** True when every whitespace-separated token is already avatar-playable. */
export function looksPreTranslated(text: string): boolean {
  const tokens = text.trim().toUpperCase().split(/\s+/).filter(Boolean)
  return tokens.length > 0 && tokens.every(isPlayableToken)
}
