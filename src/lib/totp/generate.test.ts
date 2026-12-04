import { describe, expect, it } from 'vitest'
import { bytesToBase32 } from 'src/lib/crypto/encoding'
import { CODE_UNAVAILABLE } from './constants'
import { generateCode, generateHotp, generateTotp, getStepMs } from './generate'
import type { HotpToken, OtpAlgorithm, TotpToken } from './types'

const SECRET_RFC = '12345678901234567890'
const secretOf = (text: string): string => bytesToBase32(new TextEncoder().encode(text))

const totp = (overrides: Partial<TotpToken> = {}): TotpToken => ({
  id: 'id',
  addedAt: 0,
  type: 'totp',
  label: 'Example',
  secret: secretOf(SECRET_RFC),
  algorithm: 'SHA1',
  digits: 8,
  period: 30,
  ...overrides,
})

describe('generateTotp', () => {
  // RFC 6238, Appendix B. Times are seconds since the epoch.
  const rfc6238: [string, OtpAlgorithm, number, string][] = [
    [SECRET_RFC, 'SHA1', 59, '94287082'],
    [SECRET_RFC, 'SHA1', 1111111109, '07081804'],
    [SECRET_RFC, 'SHA1', 1111111111, '14050471'],
    [SECRET_RFC, 'SHA1', 1234567890, '89005924'],
    [SECRET_RFC, 'SHA1', 2000000000, '69279037'],
    [SECRET_RFC, 'SHA1', 20000000000, '65353130'],
    ['12345678901234567890123456789012', 'SHA256', 59, '46119246'],
    ['12345678901234567890123456789012', 'SHA256', 1111111109, '68084774'],
    ['12345678901234567890123456789012', 'SHA256', 1111111111, '67062674'],
    ['12345678901234567890123456789012', 'SHA256', 1234567890, '91819424'],
    ['12345678901234567890123456789012', 'SHA256', 2000000000, '90698825'],
    ['12345678901234567890123456789012', 'SHA256', 20000000000, '77737706'],
    ['1234567890123456789012345678901234567890123456789012345678901234', 'SHA512', 59, '90693936'],
    [
      '1234567890123456789012345678901234567890123456789012345678901234',
      'SHA512',
      1111111109,
      '25091201',
    ],
    [
      '1234567890123456789012345678901234567890123456789012345678901234',
      'SHA512',
      1111111111,
      '99943326',
    ],
    [
      '1234567890123456789012345678901234567890123456789012345678901234',
      'SHA512',
      1234567890,
      '93441116',
    ],
    [
      '1234567890123456789012345678901234567890123456789012345678901234',
      'SHA512',
      2000000000,
      '38618901',
    ],
    [
      '1234567890123456789012345678901234567890123456789012345678901234',
      'SHA512',
      20000000000,
      '47863826',
    ],
  ]

  it.each(rfc6238)(
    'matches the RFC 6238 vector for %s with %s at T=%s',
    (secret, algorithm, time, expected) => {
      expect(generateTotp(totp({ secret: secretOf(secret), algorithm }), time * 1000)).toBe(
        expected
      )
    }
  )

  it('keeps leading zeros', () => {
    expect(generateTotp(totp(), 1111111109 * 1000)).toBe('07081804')
  })

  it('honours a custom period', () => {
    const sixty = totp({ period: 60, digits: 6 })
    // Both moments fall in the first 60-second step, so they share a code…
    expect(generateTotp(sixty, 59001)).toBe(generateTotp(sixty, 59000))
    // …and the next step has a different one.
    expect(generateTotp(sixty, 60001)).not.toBe(generateTotp(sixty, 59000))
  })

  it('never throws, whatever is in the token', () => {
    expect(generateTotp(totp({ secret: 'not base32!' }), 0)).toBe(CODE_UNAVAILABLE)
  })
})

describe('generateHotp', () => {
  const hotp = (counter: number): HotpToken => ({
    id: 'id',
    addedAt: 0,
    type: 'hotp',
    label: 'bob',
    secret: secretOf(SECRET_RFC),
    algorithm: 'SHA1',
    digits: 6,
    counter,
  })

  // RFC 4226, Appendix D.
  it.each([
    [0, '755224'],
    [1, '287082'],
    [2, '359152'],
    [3, '969429'],
    [4, '338314'],
    [5, '254676'],
    [6, '287922'],
    [7, '162583'],
    [8, '399871'],
    [9, '520489'],
  ])('matches the RFC 4226 vector for counter %i', (counter, expected) => {
    expect(generateHotp(hotp(counter))).toBe(expected)
  })

  it('can generate the next code without changing the token', () => {
    expect(generateHotp(hotp(0), 1)).toBe('287082')
  })
})

describe('generateCode', () => {
  it('derives the code from the step index, not from the current time', () => {
    const token = totp()
    const startOfStep3 = 3 * token.period * 1000
    expect(generateCode(token, 3)).toBe(generateTotp(token, startOfStep3))
    expect(generateCode(token, 3)).toBe(generateTotp(token, startOfStep3 + 29_999))
  })

  it('changes the code when the step changes', () => {
    const token = totp({ digits: 6 })
    const codes = new Set(Array.from({ length: 40 }, (_, step) => generateCode(token, step)))
    // The chance of even one collision in 40 six-digit codes is about 0.08%.
    expect(codes.size).toBe(40)
  })
})

describe('getStepMs', () => {
  it('is null for counter-based tokens', () => {
    expect(getStepMs({ ...totp(), type: 'hotp', counter: 0, digits: 6 })).toBeNull()
  })

  it('is the period in milliseconds for time-based tokens', () => {
    expect(getStepMs(totp({ period: 45 }))).toBe(45000)
  })
})
