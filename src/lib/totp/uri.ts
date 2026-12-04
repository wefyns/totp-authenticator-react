import {
  DEFAULT_ALGORITHM,
  DEFAULT_COUNTER,
  DEFAULT_DIGITS,
  DEFAULT_PERIOD,
  LIMITS,
} from './constants'
import { normalizeSecret } from './secret'
import type { TokenInput } from './token'
import type { OtpAlgorithm, TokenType } from './types'

const ALGORITHMS: readonly OtpAlgorithm[] = ['SHA1', 'SHA256', 'SHA512']
const TOKEN_TYPES: readonly TokenType[] = ['totp', 'hotp']

export type UriParseResult =
  | { ok: true; input: TokenInput }
  /** The text is not a key URI at all (e.g. a QR code for something else). */
  | { ok: false; reason: 'not-otpauth' }
  | { ok: false; reason: 'missing-secret' }
  | { ok: false; reason: 'invalid-secret' }
  | { ok: false; reason: 'invalid-params'; param: string }

const NOT_OTPAUTH: UriParseResult = { ok: false, reason: 'not-otpauth' }

const decodeSegment = (segment: string): string => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * First non-empty string. `||` is meant here: an empty name should fall through to the
 * next one just like a missing name.
 */
function firstNonEmpty(...values: (string | null | undefined)[]): string {
  for (const value of values) {
    if (value) return value
  }
  return ''
}

/** Reads an optional non-negative integer parameter; blank means "use the default". */
function readCount(
  value: string | null,
  fallback: number,
  min: number,
  max: number
): number | null {
  const text = value?.trim() ?? ''
  if (!text) return fallback
  if (!/^\d+$/.test(text)) return null
  const number = Number(text)
  return Number.isSafeInteger(number) && number >= min && number <= max ? number : null
}

/**
 * Parses the standard "key URI" format used by QR codes:
 *   otpauth://totp/Issuer:account?secret=…&issuer=…&algorithm=…&digits=…&period=…
 *   otpauth://hotp/Issuer:account?secret=…&counter=…
 *
 * The account name is the URI path, with an optional "Issuer:" prefix.
 */
export function parseOtpauthUri(text: string): UriParseResult {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return NOT_OTPAUTH
  }
  if (url.protocol !== 'otpauth:') return NOT_OTPAUTH

  const segments = url.pathname.split('/').filter(Boolean).map(decodeSegment)
  let type = url.hostname.toLowerCase()
  let nameParts = segments
  if (type === '' && segments.length > 0) {
    // Some generators omit the "//": otpauth:///totp/account?secret=…
    type = segments[0]?.toLowerCase() ?? ''
    nameParts = segments.slice(1)
  }
  if (!(TOKEN_TYPES as readonly string[]).includes(type)) {
    return { ok: false, reason: 'invalid-params', param: 'type' }
  }

  const name = nameParts.join('/')
  const colon = name.indexOf(':')
  const issuerPrefix = colon === -1 ? '' : name.slice(0, colon).trim()
  const account = (colon === -1 ? name : name.slice(colon + 1)).replace(/^\s+/, '')

  const params = url.searchParams
  const issuer = firstNonEmpty(params.get('issuer')?.trim(), issuerPrefix)
  // "label" is not part of the standard, but some generators put the account name there.
  const label = firstNonEmpty(account, params.get('label')?.trim(), issuer)

  const rawSecret = params.get('secret') ?? ''
  if (!rawSecret.trim()) return { ok: false, reason: 'missing-secret' }
  const secret = normalizeSecret(rawSecret)
  if (!secret.ok) return { ok: false, reason: 'invalid-secret' }

  // "SHA-1" and "sha1" are seen in the wild.
  const algorithm = firstNonEmpty(params.get('algorithm')?.trim(), DEFAULT_ALGORITHM)
    .toUpperCase()
    .replace('-', '')
  if (!(ALGORITHMS as readonly string[]).includes(algorithm)) {
    return { ok: false, reason: 'invalid-params', param: 'algorithm' }
  }

  const digits = readCount(params.get('digits'), DEFAULT_DIGITS, LIMITS.minDigits, LIMITS.maxDigits)
  if (digits === null) return { ok: false, reason: 'invalid-params', param: 'digits' }

  if (type === 'hotp') {
    const counter = readCount(params.get('counter'), DEFAULT_COUNTER, 0, LIMITS.maxCounter)
    if (counter === null) return { ok: false, reason: 'invalid-params', param: 'counter' }
    return {
      ok: true,
      input: {
        type: 'hotp',
        label,
        issuer: issuer ? issuer : undefined,
        secret: secret.secret,
        algorithm: algorithm as OtpAlgorithm,
        digits,
        counter,
      },
    }
  }

  const period = readCount(params.get('period'), DEFAULT_PERIOD, 1, LIMITS.maxPeriod)
  if (period === null) return { ok: false, reason: 'invalid-params', param: 'period' }
  return {
    ok: true,
    input: {
      type: 'totp',
      label,
      issuer: issuer || undefined,
      secret: secret.secret,
      algorithm: algorithm as OtpAlgorithm,
      digits,
      period,
    },
  }
}
