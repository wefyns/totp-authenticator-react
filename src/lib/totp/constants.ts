/** Placeholder shown when a code cannot be generated, e.g. for a secret that no longer parses. */
export const CODE_UNAVAILABLE = '------'

/** Steam Guard codes change every 30 seconds, just like standard TOTP. */
export const STEAM_PERIOD = 30

export const DEFAULT_ALGORITHM = 'SHA1'
export const DEFAULT_DIGITS = 6
export const DEFAULT_PERIOD = 30
export const DEFAULT_COUNTER = 0

/** Accepted ranges for token parameters (RFC 4226 / 6238 allow more than the common values). */
export const LIMITS = {
  minDigits: 1,
  maxDigits: 10,
  maxPeriod: 86_400,
  maxCounter: 2 ** 31 - 1,
} as const
