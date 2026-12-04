import { describe, expect, it } from 'vitest'
import { CODE_UNAVAILABLE, DEFAULT_ALGORITHM, DEFAULT_DIGITS, DEFAULT_PERIOD } from './constants'
import { formatCode, toDateInput } from './format'
import {
  applyTokenInput,
  createToken,
  isAlgorithm,
  isTokenType,
  readToken,
  tokenKey,
  tokenTitle,
  validateTokenInput,
  type TokenInput,
} from './token'
import type { Token } from './types'

const base: TokenInput = {
  type: 'totp',
  label: 'alice@example.com',
  issuer: 'GitHub',
  secret: 'JBSWY3DPEHPK3PXP',
}

/** Builds a token for tests, failing loudly when the input is rejected. */
const build = (input: TokenInput): Token => {
  const result = createToken(input)
  if (!result.ok) throw new Error(result.message)
  return result.token
}

describe('validateTokenInput', () => {
  it('fills in the defaults of a time-based token', () => {
    const result = validateTokenInput(base, { id: 'id', addedAt: 7 })
    expect(result).toEqual({
      ok: true,
      token: {
        id: 'id',
        addedAt: 7,
        type: 'totp',
        label: 'alice@example.com',
        issuer: 'GitHub',
        secret: 'JBSWY3DPEHPK3PXP',
        algorithm: DEFAULT_ALGORITHM,
        digits: DEFAULT_DIGITS,
        period: DEFAULT_PERIOD,
      },
    })
  })

  it('accepts secrets with spaces, dashes or lower case', () => {
    for (const secret of ['jbsw y3dp ehpk 3pxp', 'JBSW-Y3DP-EHPK-3PXP', ' jbswy3dpehpk3pxp ']) {
      const result = validateTokenInput({ ...base, secret })
      expect(result.ok && result.token.secret).toBe('JBSWY3DPEHPK3PXP')
    }
  })

  it('requires an account name or an issuer', () => {
    expect(validateTokenInput({ ...base, label: '  ', issuer: ' ' })).toEqual({
      ok: false,
      field: 'form',
      message: 'Enter an account name or an issuer.',
    })
    expect(validateTokenInput({ ...base, label: '' }).ok).toBe(true)
  })

  it('uses the issuer as the title when there is no account name', () => {
    const result = validateTokenInput({ ...base, label: '' }, { id: 'id', addedAt: 0 })
    expect(result.ok && tokenTitle(result.token)).toEqual({ title: 'GitHub' })
  })

  it('rejects empty and unusable secrets', () => {
    expect(validateTokenInput({ ...base, secret: ' ' })).toEqual({
      ok: false,
      field: 'secret',
      message: 'Enter the secret key.',
    })
    expect(validateTokenInput({ ...base, secret: '1nvalid!' })).toMatchObject({
      ok: false,
      field: 'secret',
    })
  })

  it('validates digits, period and counter', () => {
    expect(validateTokenInput({ ...base, digits: 0 })).toMatchObject({ ok: false, field: 'digits' })
    expect(validateTokenInput({ ...base, digits: 1.5 })).toMatchObject({
      ok: false,
      field: 'digits',
    })
    expect(validateTokenInput({ ...base, period: 0 })).toMatchObject({ ok: false, field: 'period' })
    expect(
      validateTokenInput({ type: 'hotp', label: 'bob', secret: base.secret, counter: -1 })
    ).toMatchObject({ ok: false, field: 'counter' })
  })

  it('accepts eight digits, SHA-256 and a 60-second period', () => {
    const result = validateTokenInput({ ...base, digits: 8, algorithm: 'SHA256', period: 60 })
    expect(result.ok).toBe(true)
  })

  it('checks Steam secrets as base64', () => {
    expect(
      validateTokenInput({
        type: 'steam',
        label: 'bob',
        secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
      })
    ).toMatchObject({ ok: true })
    expect(
      validateTokenInput({ type: 'steam', label: 'bob', secret: 'not base64!' })
    ).toMatchObject({
      ok: false,
      field: 'secret',
    })
  })

  it('assigns a unique id and creation time', () => {
    const first = build(base)
    const second = build(base)
    expect(first.id).not.toBe(second.id)
    expect(first.addedAt).toBeGreaterThan(0)
  })
})

describe('applyTokenInput', () => {
  it('keeps the id and creation time of the edited token', () => {
    const token = { ...build(base), addedAt: 42 }
    const result = applyTokenInput(token, { ...base, label: 'new@example.com' })
    expect(result.ok && [result.token.id, result.token.addedAt, result.token.label]).toEqual([
      token.id,
      42,
      'new@example.com',
    ])
  })
})

describe('readToken', () => {
  it('reads tokens written by this app and keeps their id', () => {
    const token = { ...build(base), id: 'kept' }
    expect(readToken(token)).toEqual(token)
  })

  it('migrates records of the first version, which had no parameters', () => {
    const legacy = {
      id: 'legacy-1',
      label: 'GitHub',
      secret: 'JBSWY3DPEHPK3PXP',
      uri: 'otpauth://totp/GitHub:GitHub?issuer=GitHub&secret=JBSWY3DPEHPK3PXP&algorithm=SHA1&digits=6&period=30',
      currentOTP: '123456',
      type: 'totp',
    }
    const token = readToken(legacy)
    expect(token).toEqual({
      id: 'legacy-1',
      addedAt: expect.any(Number),
      type: 'totp',
      label: 'GitHub',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    })
    // The type was optional in the first version.
    expect(readToken({ ...legacy, type: undefined })?.type).toBe('totp')
  })

  it('migrates Steam records', () => {
    expect(
      readToken({
        id: 's1',
        label: 'bob',
        secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
        type: 'steam',
      })
    ).toMatchObject({ id: 's1', type: 'steam', label: 'bob' })
  })

  it('gives unnamed records a placeholder name instead of dropping a secret', () => {
    expect(readToken({ id: 'a', label: '', secret: 'JBSWY3DPEHPK3PXP' })).toMatchObject({
      id: 'a',
      label: 'Unnamed',
    })
  })

  it('assigns ids and dates when they are missing or malformed', () => {
    expect(readToken({ label: 'a', secret: 'JBSWY3DPEHPK3PXP' })).toMatchObject({
      id: expect.any(String),
    })
    expect(readToken({ id: 5, label: 'a', secret: 'JBSWY3DPEHPK3PXP' })).toMatchObject({
      id: expect.any(String),
    })
    expect(
      readToken({ id: 'a', label: 'a', addedAt: -5, secret: 'JBSWY3DPEHPK3PXP' })
    ).toMatchObject({
      addedAt: expect.any(Number),
    })
  })

  it.each([
    ['null', null],
    ['a string', 'JBSWY3DPEHPK3PXP'],
    ['an empty object', {}],
    ['a Steam maFile', { account_name: 'bob', shared_secret: 'aGVsbG8=' }],
    ['an unknown type', { type: 'push', label: 'a', secret: 'JBSWY3DPEHPK3PXP' }],
    ['a secret that is not a string', { type: 'totp', label: 'a', secret: 12345 }],
    ['an unusable secret', { type: 'totp', label: 'a', secret: 'not a secret!' }],
    [
      'an impossible number of digits',
      { type: 'totp', label: 'a', secret: 'JBSWY3DPEHPK3PXP', digits: 99 },
    ],
    ['a Steam secret that is not base64', { type: 'steam', label: 'a', secret: 'not a secret!' }],
  ])('returns null for %s', (_name, value) => {
    expect(readToken(value)).toBeNull()
  })
})

describe('tokenKey', () => {
  it('is the same for tokens that generate the same codes', () => {
    const first = build(base)
    const second = build({ ...base, label: 'other name' })
    expect(tokenKey(first)).toBe(tokenKey(second))
    expect(tokenKey(build({ ...base, digits: 8 }))).not.toBe(tokenKey(first))
  })

  it('separates token types and counters', () => {
    const hotp = build({ type: 'hotp', label: 'bob', secret: base.secret, counter: 0 })
    if (hotp.type !== 'hotp') throw new Error('expected a counter-based token')
    expect(tokenKey(hotp)).not.toBe(tokenKey({ ...hotp, counter: 1 }))
    expect(tokenKey(build({ type: 'steam', label: 'bob', secret: 'aGVsbG8=' }))).toMatch(/^steam\|/)
  })
})

describe('tokenTitle', () => {
  it('does not repeat the issuer as a subtitle', () => {
    const { title, subtitle } = tokenTitle(build({ ...base, label: 'GitHub' }))
    expect([title, subtitle]).toEqual(['GitHub', undefined])
  })

  it('falls back for empty names', () => {
    expect(tokenTitle({ ...build(base), label: '' }).title).toBe('Unnamed')
  })
})

describe('guards', () => {
  it('recognises algorithms and token types', () => {
    expect(isAlgorithm('SHA256')).toBe(true)
    expect(isAlgorithm('MD5')).toBe(false)
    expect(isTokenType('hotp')).toBe(true)
    expect(isTokenType('push')).toBe(false)
  })
})

describe('formatCode', () => {
  it('groups digits in threes', () => {
    expect(formatCode('123456')).toBe('123 456')
    expect(formatCode('12345678')).toBe('123 456 78')
    expect(formatCode('ABCDE')).toBe('ABC DE')
    expect(formatCode('1234')).toBe('1234')
  })

  it('leaves the placeholder alone', () => {
    expect(formatCode(CODE_UNAVAILABLE)).toBe(CODE_UNAVAILABLE)
  })
})

describe('toDateInput', () => {
  it('formats with zero padding', () => {
    expect(toDateInput(new Date(2024, 0, 5))).toBe('2024-01-05')
  })
})
