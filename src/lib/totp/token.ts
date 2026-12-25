import { createId } from 'src/lib/id'
import { base64ToBytes } from 'src/lib/crypto/encoding'
import { readConfirmationKeys } from 'src/lib/steam/account'
import {
  CODE_UNAVAILABLE,
  DEFAULT_ALGORITHM,
  DEFAULT_COUNTER,
  DEFAULT_DIGITS,
  DEFAULT_PERIOD,
  LIMITS,
} from './constants'
import { generateCode } from './generate'
import { normalizeSecret } from './secret'
import type { OtpAlgorithm, Token, TokenType } from './types'

const ALGORITHMS: readonly OtpAlgorithm[] = ['SHA1', 'SHA256', 'SHA512']
const TOKEN_TYPES: readonly TokenType[] = ['totp', 'hotp', 'steam']

/** Everything the user fills in when adding or editing a token. Optional fields get defaults. */
export interface TokenInput {
  type: TokenType
  label: string
  issuer?: string
  secret: string
  algorithm?: OtpAlgorithm
  digits?: number
  period?: number
  counter?: number
}

export type TokenField = 'form' | 'secret' | 'algorithm' | 'digits' | 'period' | 'counter'

export type TokenValidation =
  { ok: true; token: Token } | { ok: false; field: TokenField; message: string }

interface TokenMeta {
  id: string
  addedAt: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const isIntegerInRange = (value: number, min: number, max: number): boolean =>
  Number.isInteger(value) && value >= min && value <= max

export function isAlgorithm(value: unknown): value is OtpAlgorithm {
  return typeof value === 'string' && (ALGORITHMS as readonly string[]).includes(value)
}

export function isTokenType(value: unknown): value is TokenType {
  return typeof value === 'string' && (TOKEN_TYPES as readonly string[]).includes(value)
}

const fail = (field: TokenField, message: string): TokenValidation => ({
  ok: false,
  field,
  message,
})

function accept(token: Token): TokenValidation {
  // Prove that the secret works with the rest of the parameters before storing anything.
  if (generateCode(token, 0) === CODE_UNAVAILABLE) {
    return fail('secret', 'This key cannot be used to generate codes.')
  }
  return { ok: true, token }
}

/**
 * Validates user input and turns it into a complete token.
 * The id and creation time default to new values, which is what `createToken` wants.
 */
export function validateTokenInput(
  input: TokenInput,
  meta: TokenMeta = { id: createId(), addedAt: Date.now() }
): TokenValidation {
  let label = input.label.trim()
  let issuer = input.issuer?.trim() ?? ''
  if (!label && !issuer) return fail('form', 'Enter an account name or an issuer.')
  if (!label) {
    label = issuer
    issuer = ''
  }

  const secretInput = input.secret.trim()
  if (!secretInput) return fail('secret', 'Enter the secret key.')

  const identity = { id: meta.id, addedAt: meta.addedAt, label, ...(issuer ? { issuer } : {}) }

  if (input.type === 'steam') {
    if (!base64ToBytes(secretInput)) {
      return fail('secret', 'The Steam shared secret must be a valid base64 value.')
    }
    return accept({ type: 'steam', secret: secretInput, ...identity })
  }

  const secret = normalizeSecret(secretInput)
  if (!secret.ok) {
    return fail('secret', 'This does not look like a valid secret key. Use base32 or hex.')
  }

  const algorithm = input.algorithm ?? DEFAULT_ALGORITHM
  const digits = input.digits ?? DEFAULT_DIGITS
  if (!isIntegerInRange(digits, LIMITS.minDigits, LIMITS.maxDigits)) {
    return fail(
      'digits',
      `Digits must be a whole number from ${LIMITS.minDigits} to ${LIMITS.maxDigits}.`
    )
  }

  if (input.type === 'hotp') {
    const counter = input.counter ?? DEFAULT_COUNTER
    if (!isIntegerInRange(counter, 0, LIMITS.maxCounter)) {
      return fail('counter', 'Counter must be a non-negative whole number.')
    }
    return accept({ type: 'hotp', secret: secret.secret, algorithm, digits, counter, ...identity })
  }

  const period = input.period ?? DEFAULT_PERIOD
  if (!isIntegerInRange(period, 1, LIMITS.maxPeriod)) {
    return fail('period', `Period must be a whole number of seconds from 1 to ${LIMITS.maxPeriod}.`)
  }
  return accept({ type: 'totp', secret: secret.secret, algorithm, digits, period, ...identity })
}

export function createToken(input: TokenInput): TokenValidation {
  return validateTokenInput(input)
}

/** Re-validates the edit form and applies it on top of the existing token's id and position. */
export function applyTokenInput(existing: Token, input: TokenInput): TokenValidation {
  const result = validateTokenInput(input, { id: existing.id, addedAt: existing.addedAt })
  if (!result.ok || result.token.type !== 'steam' || existing.type !== 'steam') return result
  // Another shared secret means another account, so the old confirmation keys do not apply.
  if (!existing.confirmation || result.token.secret !== existing.secret) return result
  return { ok: true, token: { ...result.token, confirmation: existing.confirmation } }
}

/**
 * Reads a token from untrusted data: browser storage, an imported backup, a legacy record.
 * Returns null when the record cannot be used. Existing ids are kept.
 */
export function readToken(value: unknown, now = Date.now()): Token | null {
  if (!isRecord(value)) return null

  // Records written by the first version of the app have no type on time-based tokens.
  const type = value.type === undefined ? 'totp' : value.type
  if (!isTokenType(type) || typeof value.label !== 'string' || typeof value.secret !== 'string') {
    return null
  }

  const issuer = typeof value.issuer === 'string' ? value.issuer : undefined
  const named = value.label.trim() !== '' || (issuer !== undefined && issuer.trim() !== '')
  const input: TokenInput = {
    type,
    // Older versions let tokens be saved without any name.
    label: named ? value.label : 'Unnamed',
    issuer: named ? issuer : undefined,
    secret: value.secret,
    algorithm: isAlgorithm(value.algorithm) ? value.algorithm : undefined,
    digits: isFiniteNumber(value.digits) ? value.digits : undefined,
    period: isFiniteNumber(value.period) ? value.period : undefined,
    counter: isFiniteNumber(value.counter) ? value.counter : undefined,
  }
  const meta: TokenMeta = {
    id: isNonEmptyString(value.id) ? value.id : createId(),
    addedAt: isFiniteNumber(value.addedAt) && value.addedAt >= 0 ? value.addedAt : now,
  }

  const result = validateTokenInput(input, meta)
  if (!result.ok) return null
  if (result.token.type !== 'steam') return result.token
  const confirmation = readConfirmationKeys(value.confirmation)
  return confirmation ? { ...result.token, confirmation } : result.token
}

/** The token expressed as form input, e.g. to open the edit dialog. */
export function toTokenInput(token: Token): TokenInput {
  const base = { type: token.type, label: token.label, issuer: token.issuer, secret: token.secret }
  switch (token.type) {
    case 'steam':
      return base
    case 'hotp':
      return { ...base, algorithm: token.algorithm, digits: token.digits, counter: token.counter }
    case 'totp':
      return { ...base, algorithm: token.algorithm, digits: token.digits, period: token.period }
  }
}

/** Identifies the token by what it generates, ignoring name and position. Used to spot duplicates. */
export function tokenKey(token: Token): string {
  const common = [token.type, token.secret]
  switch (token.type) {
    case 'totp':
      return [...common, token.algorithm, token.digits, token.period].join('|')
    case 'hotp':
      return [...common, token.algorithm, token.digits, token.counter].join('|')
    case 'steam':
      return common.join('|')
  }
}

export interface TokenTitle {
  title: string
  subtitle?: string
}

export function tokenTitle(token: Token): TokenTitle {
  const title = token.label || 'Unnamed'
  const subtitle = token.issuer && token.issuer !== title ? token.issuer : undefined
  return subtitle ? { title, subtitle } : { title }
}
