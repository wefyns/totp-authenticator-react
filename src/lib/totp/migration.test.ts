import { describe, expect, it } from 'vitest'
import { bytesToBase32, bytesToBase64 } from 'src/lib/crypto/encoding'
import { parseMigrationExport } from './migration'

const SECRET = Uint8Array.from([0x48, 0x69])

function varint(value: number): number[] {
  const bytes: number[] = []
  let rest = value
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80)
    rest = Math.floor(rest / 128)
  }
  bytes.push(rest)
  return bytes
}

function lengthField(field: number, data: Uint8Array): number[] {
  return [...varint((field << 3) | 2), ...varint(data.length), ...data]
}

function textField(field: number, text: string): number[] {
  return lengthField(field, new TextEncoder().encode(text))
}

function varintField(field: number, value: number): number[] {
  return [...varint(field << 3), ...varint(value)]
}

function otpParameters(): Uint8Array {
  return Uint8Array.from([
    ...lengthField(1, SECRET),
    ...textField(2, 'alice'),
    ...textField(3, 'GitHub'),
    ...varintField(4, 1),
    ...varintField(5, 1),
    ...varintField(6, 2),
  ])
}

function migrationUri(parameters: Uint8Array, batchSize = 1): string {
  const payload = Uint8Array.from([
    ...lengthField(1, parameters),
    ...varintField(3, batchSize),
    ...varintField(4, 0),
  ])
  return `otpauth-migration://offline?data=${encodeURIComponent(bytesToBase64(payload))}`
}

describe('parseMigrationExport', () => {
  it('reads one Google Authenticator account out of a migration link', () => {
    const parsed = parseMigrationExport(migrationUri(otpParameters()))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.rejected).toBe(0)
    expect(parsed.tokens).toHaveLength(1)
    expect(parsed.tokens[0]).toMatchObject({
      type: 'totp',
      label: 'alice',
      issuer: 'GitHub',
      secret: bytesToBase32(SECRET),
      algorithm: 'SHA1',
      digits: 6,
    })
  })

  it('counts an account whose algorithm this app cannot use', () => {
    const parameters = Uint8Array.from([
      ...lengthField(1, SECRET),
      ...textField(2, 'alice'),
      ...varintField(4, 4),
      ...varintField(6, 2),
    ])
    const parsed = parseMigrationExport(migrationUri(parameters))
    expect(parsed).toMatchObject({ ok: true, tokens: [], rejected: 1 })
  })

  it('leaves an ordinary otpauth link alone', () => {
    expect(parseMigrationExport('otpauth://totp/GitHub:alice?secret=JBSWY3DPEHPK3PXP')).toEqual({
      ok: false,
      reason: 'not-migration',
    })
  })

  it('rejects a migration link whose payload is not base64', () => {
    expect(parseMigrationExport('otpauth-migration://offline?data=%%%')).toEqual({
      ok: false,
      reason: 'invalid',
    })
  })
})
