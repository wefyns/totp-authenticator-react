import { describe, expect, it } from 'vitest'
import { createToken } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import {
  backupFilename,
  mergeTokens,
  parseBackup,
  parseSteamMaFile,
  serializeBackup,
} from './transfer'

const build = (type: 'totp' | 'hotp' | 'steam', label: string, secret: string): Token => {
  const result = createToken({ type, label, secret })
  if (!result.ok) throw new Error(result.message)
  return result.token
}

const github = build('totp', 'GitHub', 'JBSWY3DPEHPK3PXP')
const gitlab = build('totp', 'GitLab', 'JBSWY3DPEHPK3PXQ')
const steam = build('steam', 'bob', 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==')

describe('serializeBackup / parseBackup', () => {
  it('round-trips every token type', () => {
    const parsed = parseBackup(serializeBackup([github, gitlab, steam]))
    expect(parsed).toEqual({ ok: true, tokens: [github, gitlab, steam], rejected: 0 })
  })

  it('describes the export format', () => {
    const backup = JSON.parse(serializeBackup([github]))
    expect(backup).toMatchObject({
      format: 'totp-authenticator',
      version: 2,
      exportedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      tokens: [github],
    })
  })

  it('reads backups of the first version, which were bare arrays', () => {
    const legacy = JSON.stringify([
      {
        id: 'a',
        label: 'GitHub',
        secret: 'JBSWY3DPEHPK3PXP',
        uri: '',
        currentOTP: '000000',
        type: 'totp',
      },
      { id: 'b', label: 'bob', secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==', type: 'steam' },
    ])
    const parsed = parseBackup(legacy)
    expect(parsed.ok && parsed.tokens.map(token => [token.type, token.label, token.id])).toEqual([
      ['totp', 'GitHub', 'a'],
      ['steam', 'bob', 'b'],
    ])
  })

  it('skips unreadable records and counts them', () => {
    const parsed = parseBackup(JSON.stringify([github, { foo: 'bar' }, null]))
    expect(parsed).toEqual({ ok: true, tokens: [github], rejected: 2 })
  })

  it('collapses duplicates inside one file', () => {
    const parsed = parseBackup(JSON.stringify([github, { ...github, label: 'same key' }]))
    expect(parsed).toEqual({ ok: true, tokens: [github], rejected: 0 })
  })

  it('repairs duplicate ids', () => {
    const parsed = parseBackup(
      JSON.stringify([github, { ...build('totp', 'other', 'JBSWY3DPEHPK3PXQ'), id: github.id }])
    )
    expect(parsed.ok && new Set(parsed.tokens.map(token => token.id)).size).toBe(2)
  })

  it('rejects files that are not JSON', () => {
    expect(parseBackup('not json')).toEqual({ ok: false, reason: 'not-json' })
    expect(parseBackup('')).toEqual({ ok: false, reason: 'not-json' })
  })

  it('rejects files without a single usable token', () => {
    expect(parseBackup('{"foo": "bar"}')).toEqual({ ok: false, reason: 'nothing-readable' })
    expect(parseBackup('[]')).toEqual({ ok: false, reason: 'nothing-readable' })
    expect(parseBackup('[{"foo": "bar"}]')).toEqual({ ok: false, reason: 'nothing-readable' })
  })

  it('recognises a Steam maFile and asks for the dedicated import', () => {
    const result = parseBackup(JSON.stringify({ account_name: 'bob', shared_secret: 'aGVsbG8=' }))
    expect(result).toEqual({ ok: false, reason: 'steam-mafile' })
  })

  it('names backup files by date', () => {
    expect(backupFilename(new Date(2024, 4, 31))).toBe('totp-authenticator-backup-2024-05-31.json')
  })
})

describe('parseSteamMaFile', () => {
  it('reads the account name and shared secret', () => {
    const maFile = JSON.stringify({
      account_name: 'bob',
      shared_secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
      serial_number: '123',
      revocation_code: 'R12345',
      identity_secret: 'ignored',
      uri: 'ignored',
      server_time: 'ignored',
    })
    const result = parseSteamMaFile(maFile, 'bob.maFile')
    expect(result).toMatchObject({
      ok: true,
      token: { type: 'steam', label: 'bob', issuer: 'Steam', secret: steam.secret },
    })
  })

  it('falls back to the file name, then to "Steam"', () => {
    const maFile = JSON.stringify({ shared_secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==' })
    const fromFile = parseSteamMaFile(maFile, 'Steam Guard alice.maFile')
    expect(fromFile.ok && fromFile.token.label).toBe('Steam Guard alice')
    const unnamed = parseSteamMaFile(maFile, '.maFile')
    expect(unnamed.ok && unnamed.token.label).toBe('Steam')
  })

  it('does not keep anything but the shared secret', () => {
    const result = parseSteamMaFile(
      JSON.stringify({
        account_name: 'bob',
        shared_secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
        identity_secret: 'identity',
        revocation_code: 'R12345',
      }),
      'bob.maFile'
    )
    expect(result.ok && Object.keys(result.token).sort()).toEqual([
      'addedAt',
      'id',
      'issuer',
      'label',
      'secret',
      'type',
    ])
  })

  it('explains what is wrong with an unusable file', () => {
    expect(parseSteamMaFile('nope', 'a.maFile')).toEqual({ ok: false, reason: 'not-json' })
    expect(parseSteamMaFile('{"account_name": "bob"}', 'a.maFile')).toEqual({
      ok: false,
      reason: 'no-secret',
    })
    expect(
      parseSteamMaFile(
        JSON.stringify({ account_name: 'bob', shared_secret: 'not base64!' }),
        'a.maFile'
      )
    ).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('mergeTokens', () => {
  it('appends new tokens and skips ones that are already in the list', () => {
    const result = mergeTokens([github], [gitlab, { ...github, label: 'renamed copy' }, steam])
    expect(result).toEqual({ tokens: [github, gitlab, steam], added: 2, duplicates: 1 })
  })

  it('does not change the list when everything is a duplicate', () => {
    expect(mergeTokens([github, steam], [steam, github])).toEqual({
      tokens: [github, steam],
      added: 0,
      duplicates: 2,
    })
  })

  it('gives incoming tokens a fresh id when ids collide with different keys', () => {
    const intruder = { ...gitlab, id: github.id }
    const result = mergeTokens([github], [intruder])
    expect(result.added).toBe(1)
    expect(new Set(result.tokens.map(token => token.id)).size).toBe(2)
  })
})
