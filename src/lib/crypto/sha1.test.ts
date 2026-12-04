// @vitest-environment node
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hmacSha1, sha1 } from './sha1'

const toHex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')
const fromHex = (hex: string): Uint8Array => new Uint8Array(Buffer.from(hex, 'hex'))
const fromText = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, 'utf8'))

describe('sha1', () => {
  it('matches the published test vectors', () => {
    expect(toHex(sha1(new Uint8Array()))).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709')
    expect(toHex(sha1(fromText('abc')))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d')
    expect(toHex(sha1(fromText('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '84983e441c3bd26ebaae4aa1f95129e5e54670f1'
    )
    expect(toHex(sha1(fromText('The quick brown fox jumps over the lazy dog')))).toBe(
      '2fd4e1c67a2d28fced849ee1bb76e7391b93eb12'
    )
    expect(toHex(sha1(fromText('a'.repeat(1_000_000))))).toBe(
      '34aa973cd4c4daa4f61eeb2bdbad27316534016f'
    )
  })

  it('matches node:crypto for random inputs of every block alignment', () => {
    for (let length = 0; length <= 200; length++) {
      const data = randomBytes(length)
      expect(toHex(sha1(new Uint8Array(data)))).toBe(createHash('sha1').update(data).digest('hex'))
    }
  })
})

describe('hmacSha1', () => {
  it('matches RFC 2202 test cases', () => {
    expect(toHex(hmacSha1(fromHex('0b'.repeat(20)), fromText('Hi There')))).toBe(
      'b617318655057264e28bc0b6fb378c8ef146be00'
    )
    expect(toHex(hmacSha1(fromText('Jefe'), fromText('what do ya want for nothing?')))).toBe(
      'effcdf6ae5eb2fa2d27416d5f184df9c259a7c79'
    )
    expect(toHex(hmacSha1(fromHex('aa'.repeat(20)), fromHex('dd'.repeat(50))))).toBe(
      '125d7342b9ac11cd91a39af48aa17b4f63f175d3'
    )
  })

  it('matches node:crypto for random keys and messages, including keys longer than one block', () => {
    for (let round = 0; round < 500; round++) {
      const key = randomBytes(Math.floor(Math.random() * 130))
      const message = randomBytes(Math.floor(Math.random() * 300))
      expect(toHex(hmacSha1(new Uint8Array(key), new Uint8Array(message)))).toBe(
        createHmac('sha1', key).update(message).digest('hex')
      )
    }
  })
})
