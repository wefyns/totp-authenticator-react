import { describe, expect, it } from 'vitest'
import { normalizeSecret } from './secret'

describe('normalizeSecret', () => {
  it('returns canonical upper-case base32 without padding', () => {
    expect(normalizeSecret('jbswy3dpehpk3pxp')).toEqual({ ok: true, secret: 'JBSWY3DPEHPK3PXP' })
    expect(normalizeSecret('JBSWY3DPEHPK3PXP====')).toEqual({
      ok: true,
      secret: 'JBSWY3DPEHPK3PXP',
    })
  })

  it('ignores spaces, dashes and line breaks', () => {
    // GitHub and many other services print the key in groups separated by spaces.
    for (const input of [
      'JBSW Y3DP EHPK 3PXP',
      'jbsw-y3dp-ehpk-3pxp',
      ' JBSWY3DPEHPK3PXP\n',
      'JBSW\tY3DP\r\nEHPK 3PXP',
    ]) {
      expect(normalizeSecret(input)).toEqual({ ok: true, secret: 'JBSWY3DPEHPK3PXP' })
    }
  })

  it('converts hex keys to base32', () => {
    // Reference values: Python base64.b32encode.
    expect(normalizeSecret('0f1e2d3c4b5a69788796a5b4c3d2e1f0')).toEqual({
      ok: true,
      secret: 'B4PC2PCLLJUXRB4WUW2MHUXB6A',
    })
    expect(normalizeSecret('3132333435363738393031323334353637383930')).toEqual({
      ok: true,
      secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    })
    // An all-digit key cannot be base32 (0, 1, 8 and 9 are not in that alphabet).
    expect(normalizeSecret('12345678901234567890')).toEqual({
      ok: true,
      secret: 'CI2FM6EQCI2FM6EQ',
    })
  })

  it('keeps values that are already valid base32 even when they look like hex', () => {
    expect(normalizeSecret('ABCDEF23')).toEqual({ ok: true, secret: 'ABCDEF23' })
    expect(normalizeSecret('abcdefab')).toEqual({ ok: true, secret: 'ABCDEFAB' })
  })

  it('rejects anything that is neither base32 nor hex', () => {
    expect(normalizeSecret('')).toEqual({ ok: false, reason: 'empty' })
    expect(normalizeSecret('   ')).toEqual({ ok: false, reason: 'empty' })
    expect(normalizeSecret('JBSWY3DPEHPK1PXP')).toEqual({ ok: false, reason: 'invalid' })
    expect(normalizeSecret('abc!def')).toEqual({ ok: false, reason: 'invalid' })
    expect(normalizeSecret('not-a-valid-secret!!!')).toEqual({ ok: false, reason: 'invalid' })
    // Five bits are not enough for a single byte.
    expect(normalizeSecret('A')).toEqual({ ok: false, reason: 'invalid' })
    expect(normalizeSecret('123')).toEqual({ ok: false, reason: 'invalid' })
  })
})
