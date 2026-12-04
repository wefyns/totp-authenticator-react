import { describe, expect, it } from 'vitest'
import { CODE_UNAVAILABLE } from './constants'
import { generateSteamCode } from './steam'

// Reference codes produced by browserify-steam-totp@1.0.3, the library this app used before.
const reference: [string, number, string][] = [
  ['aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==', 59, 'YWWHH'],
  ['aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==', 1111111109, 'HGFRW'],
  ['aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==', 1700000000, 'WQNJV'],
  ['aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==', 2000000000, 'VF4C6'],
  ['MTIzNDU2Nzg5MDEyMzQ1Njc4OTA=', 59, 'PV9M4'],
  ['MTIzNDU2Nzg5MDEyMzQ1Njc4OTA=', 1111111109, 'PY4YB'],
  ['MTIzNDU2Nzg5MDEyMzQ1Njc4OTA=', 1700000000, 'R87JJ'],
  ['MTIzNDU2Nzg5MDEyMzQ1Njc4OTA=', 2000000000, '9N776'],
  ['RHJpbmsgeW91ciB2b3RrYSB2b2RrYQ==', 59, '4D4RP'],
  ['RHJpbmsgeW91ciB2b3RrYSB2b2RrYQ==', 1111111109, 'FQCQK'],
  ['RHJpbmsgeW91ciB2b3RrYSB2b2RrYQ==', 1700000000, 'TQQHY'],
  ['RHJpbmsgeW91ciB2b3RrYSB2b2RrYQ==', 2000000000, '29528'],
]

describe('generateSteamCode', () => {
  it.each(reference)('matches the previous library for %s at T=%s', (secret, time, expected) => {
    expect(generateSteamCode(secret, time * 1000)).toBe(expected)
  })

  it('gives the same code for the whole 30-second step', () => {
    const secret = reference[0]?.[0] ?? ''
    expect(generateSteamCode(secret, 30_000)).toBe(generateSteamCode(secret, 59_999))
    expect(generateSteamCode(secret, 60_000)).not.toBe(generateSteamCode(secret, 59_999))
  })

  it('ignores whitespace around the secret, as found in maFile values', () => {
    expect(generateSteamCode(`${reference[0]?.[0] ?? ''}\n`, 59_000)).toBe('YWWHH')
  })

  it('returns the placeholder for a secret that is not base64', () => {
    expect(generateSteamCode('', 0)).toBe(CODE_UNAVAILABLE)
    expect(generateSteamCode('not base64!', 0)).toBe(CODE_UNAVAILABLE)
  })
})
