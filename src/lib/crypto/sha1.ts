/**
 * Minimal SHA-1 / HMAC-SHA-1, used only for Steam Guard codes.
 *
 * Steam codes need the raw HMAC digest, and `crypto.subtle` is unavailable on insecure
 * origins (plain HTTP). This synchronous implementation keeps Steam tokens working
 * everywhere without pulling Node crypto polyfills into the bundle.
 */

const BLOCK_SIZE = 64
const BLOCK_WORDS = BLOCK_SIZE / 4
const SCHEDULE_WORDS = 80
const DIGEST_WORDS = 5
/** The message length is stored in 32 bits, so only messages below 2^32 bits are valid. */
const MAX_MESSAGE_LENGTH = 0xffffffff / 8

const rotl = (value: number, bits: number): number => (value << bits) | (value >>> (32 - bits))

export function sha1(data: Uint8Array): Uint8Array {
  if (data.length > MAX_MESSAGE_LENGTH) {
    throw new RangeError('sha1: message is too long')
  }

  // Message padded to a multiple of 64 bytes: data, 0x80, zeroes, then the bit length.
  const words = new Uint32Array(Math.ceil((data.length + 9) / BLOCK_SIZE) * BLOCK_WORDS)
  for (let i = 0; i < data.length; i++) {
    const byte = (data[i] ?? 0) << (24 - (i % 4) * 8)
    words[i >> 2] = (words[i >> 2] ?? 0) | byte
  }
  const markerIndex = data.length >> 2
  words[markerIndex] = (words[markerIndex] ?? 0) | (0x80 << (24 - (data.length % 4) * 8))
  words[words.length - 1] = data.length * 8

  const schedule = new Uint32Array(SCHEDULE_WORDS)
  let h0 = 0x67452301
  let h1 = 0xefcdab89
  let h2 = 0x98badcfe
  let h3 = 0x10325476
  let h4 = 0xc3d2e1f0

  for (let offset = 0; offset < words.length; offset += BLOCK_WORDS) {
    for (let i = 0; i < BLOCK_WORDS; i++) {
      schedule[i] = words[offset + i] ?? 0
    }
    for (let i = BLOCK_WORDS; i < SCHEDULE_WORDS; i++) {
      schedule[i] = rotl(
        (schedule[i - 3] ?? 0) ^
          (schedule[i - 8] ?? 0) ^
          (schedule[i - 14] ?? 0) ^
          (schedule[i - 16] ?? 0),
        1
      )
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4

    for (let i = 0; i < SCHEDULE_WORDS; i++) {
      let f: number
      let k: number
      if (i < 20) {
        f = (b & c) | (~b & d)
        k = 0x5a827999
      } else if (i < 40) {
        f = b ^ c ^ d
        k = 0x6ed9eba1
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d)
        k = 0x8f1bbcdc
      } else {
        f = b ^ c ^ d
        k = 0xca62c1d6
      }
      const temp = (rotl(a, 5) + f + e + k + (schedule[i] ?? 0)) | 0
      e = d
      d = c
      c = rotl(b, 30)
      b = a
      a = temp
    }

    h0 = (h0 + a) | 0
    h1 = (h1 + b) | 0
    h2 = (h2 + c) | 0
    h3 = (h3 + d) | 0
    h4 = (h4 + e) | 0
  }

  const digest = new Uint8Array(DIGEST_WORDS * 4)
  const view = new DataView(digest.buffer)
  view.setUint32(0, h0)
  view.setUint32(4, h1)
  view.setUint32(8, h2)
  view.setUint32(12, h3)
  view.setUint32(16, h4)
  return digest
}

export function hmacSha1(key: Uint8Array, message: Uint8Array): Uint8Array {
  // Keys longer than the block size are hashed first; shorter keys are zero-padded.
  const normalized = key.length > BLOCK_SIZE ? sha1(key) : key
  const innerPadding = new Uint8Array(BLOCK_SIZE + message.length)
  const outerInput = new Uint8Array(BLOCK_SIZE + DIGEST_WORDS * 4)

  for (let i = 0; i < BLOCK_SIZE; i++) {
    const byte = normalized[i] ?? 0
    innerPadding[i] = byte ^ 0x36
    outerInput[i] = byte ^ 0x5c
  }
  innerPadding.set(message, BLOCK_SIZE)
  outerInput.set(sha1(innerPadding), BLOCK_SIZE)

  return sha1(outerInput)
}
