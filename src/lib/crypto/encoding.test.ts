import { describe, expect, it } from 'vitest'
import { base32ToBytes, base64ToBytes, bytesToBase32, hexToBytes } from './encoding'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const fromText = (text: string): Uint8Array => encoder.encode(text)
const toText = (bytes: Uint8Array): string => decoder.decode(bytes)
const randomBytes = (length: number): Uint8Array => crypto.getRandomValues(new Uint8Array(length))

describe('base32', () => {
  it('encodes the RFC 4648 test vectors', () => {
    expect(bytesToBase32(fromText('f'))).toBe('MY')
    expect(bytesToBase32(fromText('fo'))).toBe('MZXQ')
    expect(bytesToBase32(fromText('foob'))).toBe('MZXW6YQ')
    expect(bytesToBase32(fromText('foobar'))).toBe('MZXW6YTBOI')
  })

  it('decodes with or without trailing padding', () => {
    expect(toText(base32ToBytes('MZXW6YTBOI======') ?? new Uint8Array())).toBe('foobar')
    expect(toText(base32ToBytes('MZXW6YTBOI') ?? new Uint8Array())).toBe('foobar')
    // Padding is only accepted at the end, and lower case is not part of the alphabet.
    expect(base32ToBytes('MZ=W6')).toBeNull()
    expect(base32ToBytes('mzxw6ytboi')).toBeNull()
  })

  it('round-trips random bytes of every length', () => {
    for (let length = 1; length <= 80; length++) {
      const bytes = randomBytes(length)
      expect(base32ToBytes(bytesToBase32(bytes))).toEqual(bytes)
    }
  })
})

describe('hexToBytes', () => {
  it('decodes valid input and rejects anything else', () => {
    expect(hexToBytes('00ff10')).toEqual(new Uint8Array([0, 255, 16]))
    expect(hexToBytes('123')).toBeNull()
    expect(hexToBytes('zz')).toBeNull()
    expect(hexToBytes('')).toBeNull()
  })
})

describe('base64ToBytes', () => {
  it('decodes valid input, ignoring whitespace', () => {
    expect(toText(base64ToBytes('aGVsbG8=') ?? new Uint8Array())).toBe('hello')
    expect(toText(base64ToBytes('aGVs\nbG8=\n') ?? new Uint8Array())).toBe('hello')
  })

  it('returns null for empty or invalid input', () => {
    expect(base64ToBytes('')).toBeNull()
    expect(base64ToBytes('   ')).toBeNull()
    expect(base64ToBytes('not base64!')).toBeNull()
  })
})
