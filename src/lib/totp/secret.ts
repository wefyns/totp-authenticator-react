import { base32ToBytes, bytesToBase32, hexToBytes } from 'src/lib/crypto/encoding'

const BASE32 = /^[A-Z2-7]+$/
const HEX = /^[0-9A-F]+$/

export type SecretNormalization =
  { ok: true; secret: string } | { ok: false; reason: 'empty' | 'invalid' }

/**
 * Accepts the ways services present a secret and returns canonical base32.
 *
 * Understood input: base32 in any letter case, with spaces, dashes or `=` padding,
 * optionally written as plain hex instead. Some services only issue hex keys, but a
 * value that is already valid base32 is always read as base32.
 */
export function normalizeSecret(input: string): SecretNormalization {
  const compact = input.replace(/[\s-]/g, '').toUpperCase().replace(/=+$/, '')

  if (!compact) return { ok: false, reason: 'empty' }

  if (BASE32.test(compact)) {
    // "A" carries 5 bits, which is not enough for a single byte.
    return base32ToBytes(compact)?.length
      ? { ok: true, secret: compact }
      : { ok: false, reason: 'invalid' }
  }

  const hex = HEX.test(compact) ? hexToBytes(compact) : null
  if (hex?.length) return { ok: true, secret: bytesToBase32(hex) }

  return { ok: false, reason: 'invalid' }
}
