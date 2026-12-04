import { describe, expect, it } from 'vitest'
import { parseOtpauthUri } from './uri'

describe('parseOtpauthUri', () => {
  it('reads account name and issuer from the standard URI', () => {
    const result = parseOtpauthUri(
      'otpauth://totp/ACME%20Co:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=ACME%20Co'
    )
    expect(result).toEqual({
      ok: true,
      input: {
        type: 'totp',
        label: 'alice@example.com',
        issuer: 'ACME Co',
        secret: 'JBSWY3DPEHPK3PXP',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
      },
    })
  })

  it('applies algorithm, digits and period from the URI', () => {
    const result = parseOtpauthUri(
      'otpauth://totp/alice?secret=jbsw%20y3dp%20ehpk%203pxp&algorithm=SHA256&digits=8&period=60'
    )
    expect(result).toEqual({
      ok: true,
      input: {
        type: 'totp',
        label: 'alice',
        issuer: undefined,
        secret: 'JBSWY3DPEHPK3PXP',
        algorithm: 'SHA256',
        digits: 8,
        period: 60,
      },
    })
  })

  it('reads counter-based tokens', () => {
    expect(parseOtpauthUri('otpauth://hotp/Example:bob?secret=JBSWY3DPEHPK3PXP&counter=7')).toEqual(
      {
        ok: true,
        input: {
          type: 'hotp',
          label: 'bob',
          issuer: 'Example',
          secret: 'JBSWY3DPEHPK3PXP',
          algorithm: 'SHA1',
          digits: 6,
          counter: 7,
        },
      }
    )
  })

  it('takes the issuer from the name when the issuer parameter is absent', () => {
    const result = parseOtpauthUri('otpauth://totp/GitHub:octocat?secret=JBSWY3DPEHPK3PXP')
    expect(result.ok && result.input.issuer).toBe('GitHub')
    expect(result.ok && result.input.label).toBe('octocat')
  })

  it('uses the issuer as the name when the account part is empty', () => {
    const result = parseOtpauthUri('otpauth://totp/Dropbox?secret=JBSWY3DPEHPK3PXP')
    expect(result.ok && result.input.label).toBe('Dropbox')
  })

  it('tolerates a missing double slash and encoded colons', () => {
    const result = parseOtpauthUri('otpauth:///totp/Example%3Acarol?secret=JBSWY3DPEHPK3PXP')
    expect(result.ok && [result.input.issuer, result.input.label]).toEqual(['Example', 'carol'])
  })

  it('reports text that is not a key URI', () => {
    expect(parseOtpauthUri('https://example.com/?secret=JBSWY3DPEHPK3PXP')).toEqual({
      ok: false,
      reason: 'not-otpauth',
    })
    expect(parseOtpauthUri('Wi-Fi: "Home"; Password: "hunter2"')).toEqual({
      ok: false,
      reason: 'not-otpauth',
    })
    expect(parseOtpauthUri('')).toEqual({ ok: false, reason: 'not-otpauth' })
  })

  it('reports a missing or unusable secret', () => {
    expect(parseOtpauthUri('otpauth://totp/alice')).toEqual({ ok: false, reason: 'missing-secret' })
    expect(parseOtpauthUri('otpauth://totp/alice?secret=')).toEqual({
      ok: false,
      reason: 'missing-secret',
    })
    expect(parseOtpauthUri('otpauth://totp/alice?secret=1nvalid!')).toEqual({
      ok: false,
      reason: 'invalid-secret',
    })
  })

  it('reports parameters it cannot apply instead of silently using defaults', () => {
    expect(parseOtpauthUri('otpauth://totp/alice?secret=JBSWY3DPEHPK3PXP&algorithm=MD5')).toEqual({
      ok: false,
      reason: 'invalid-params',
      param: 'algorithm',
    })
    expect(parseOtpauthUri('otpauth://totp/alice?secret=JBSWY3DPEHPK3PXP&digits=0')).toEqual({
      ok: false,
      reason: 'invalid-params',
      param: 'digits',
    })
    expect(parseOtpauthUri('otpauth://totp/alice?secret=JBSWY3DPEHPK3PXP&period=thirty')).toEqual({
      ok: false,
      reason: 'invalid-params',
      param: 'period',
    })
    expect(parseOtpauthUri('otpauth://hotp/alice?secret=JBSWY3DPEHPK3PXP&counter=-1')).toEqual({
      ok: false,
      reason: 'invalid-params',
      param: 'counter',
    })
    expect(parseOtpauthUri('otpauth://push/alice?secret=JBSWY3DPEHPK3PXP')).toEqual({
      ok: false,
      reason: 'invalid-params',
      param: 'type',
    })
  })
})
