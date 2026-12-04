import { describe, expect, it } from 'vitest'
import { token } from 'src/test/tokens'
import { toOtpauthUri } from './otpauthUri'
import { parseOtpauthUri } from './uri'

describe('toOtpauthUri', () => {
  it('round-trips a TOTP token, including algorithm, digits and period', () => {
    const totp = token({
      type: 'totp',
      label: 'alice',
      issuer: 'GitHub',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA256',
      digits: 8,
      period: 60,
    })
    const uri = toOtpauthUri(totp)
    expect(uri).toMatch(/^otpauth:\/\/totp\//)
    const parsed = parseOtpauthUri(uri ?? '')
    expect(parsed).toMatchObject({
      ok: true,
      input: {
        type: 'totp',
        label: 'alice',
        issuer: 'GitHub',
        algorithm: 'SHA256',
        digits: 8,
        period: 60,
      },
    })
  })

  it('round-trips an HOTP counter and does not invent a period', () => {
    const hotp = token({ type: 'hotp', label: 'door', secret: 'JBSWY3DPEHPK3PXP', counter: 7 })
    const parsed = parseOtpauthUri(toOtpauthUri(hotp) ?? '')
    expect(parsed).toMatchObject({ ok: true, input: { type: 'hotp', counter: 7 } })
    expect(toOtpauthUri(hotp)).not.toContain('period=')
  })

  it('refuses a Steam token, which has no otpauth form', () => {
    const steam = token({ type: 'steam', label: 'bob', secret: 'aGVsbG8=' })
    expect(toOtpauthUri(steam)).toBeNull()
  })
})
