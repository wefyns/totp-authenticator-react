import { describe, expect, it } from 'vitest'
import { applyTokenInput, readToken, toTokenInput } from 'src/lib/totp/token'
import type { SteamToken } from 'src/lib/totp/types'
import { parseBackup, parseSteamMaFile, serializeBackup } from 'src/lib/vault/transfer'
import { deviceIdFor, readJwt } from './account'

const SECRET = 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ=='
const IDENTITY = 'BMrcfHl0Pql0hVWtmWBd9oh0stY='
// Not representable as a JavaScript number: JSON.parse turns it into …680.
const STEAM_ID = '76561198012345679'

/** Written by hand, because JSON.stringify could not produce the unquoted id. */
const SDA_FILE = `{
  "account_name": "bob", "shared_secret": "${SECRET}", "identity_secret": "${IDENTITY}",
  "device_id": "android:1-2", "revocation_code": "R12345",
  "Session": { "SteamID": ${STEAM_ID}, "AccessToken": "access", "RefreshToken": "refresh" }
}`

const confirmations = { withConfirmations: true }

function imported(source = SDA_FILE): SteamToken {
  const result = parseSteamMaFile(source, 'bob.maFile', confirmations)
  if (!result.ok) throw new Error(result.reason)
  return result.token
}

describe('confirmation keys from a maFile', () => {
  it('keeps every digit of the Steam id', () => {
    expect(imported().confirmation).toEqual({
      identitySecret: IDENTITY,
      steamId: STEAM_ID,
      deviceId: 'android:1-2',
      accountName: 'bob',
      session: { accessToken: 'access', refreshToken: 'refresh' },
    })
  })

  it('reads the steamguard-cli layout', () => {
    const file = `{"account_name":"bob","steam_id":${STEAM_ID},"shared_secret":"${SECRET}",
      "identity_secret":"${IDENTITY}","tokens":{"access_token":"a","refresh_token":"r"}}`
    expect(imported(file).confirmation).toMatchObject({
      steamId: STEAM_ID,
      session: { accessToken: 'a', refreshToken: 'r' },
    })
  })

  it('takes nothing extra unless asked to', () => {
    const result = parseSteamMaFile(SDA_FILE, 'bob.maFile')
    expect(result.ok && result.token.confirmation).toBeUndefined()
  })

  it('imports the code even when the identity secret is missing or broken', () => {
    const broken = SDA_FILE.replace(IDENTITY, '***')
    expect(imported(broken).confirmation).toBeUndefined()
    expect(imported(broken).secret).toBe(SECRET)
  })
})

describe('confirmation keys on a stored token', () => {
  it('survive saving and loading', () => {
    const token = imported()
    expect(readToken(JSON.parse(JSON.stringify(token)))).toEqual(token)
  })

  it('go into a backup without the sign-in', () => {
    const text = serializeBackup([imported()])
    expect(text).not.toContain('refresh')
    const backup = parseBackup(text)
    const [token] = backup.ok ? backup.tokens : []
    expect(token?.type === 'steam' && token.confirmation).toEqual({
      identitySecret: IDENTITY,
      steamId: STEAM_ID,
      deviceId: 'android:1-2',
      accountName: 'bob',
    })
  })

  it('stay after a rename and go away with another secret', () => {
    const token = imported()
    const renamed = applyTokenInput(token, { ...toTokenInput(token), label: 'main' })
    expect(renamed.ok && renamed.token).toEqual({ ...token, label: 'main' })

    const other = applyTokenInput(token, { ...toTokenInput(token), secret: IDENTITY })
    expect(other.ok && other.token).not.toHaveProperty('confirmation')
  })
})

describe('helpers', () => {
  it('reads JWT claims and shrugs at anything else', () => {
    const body = Buffer.from('{"sub":"1","exp":5}').toString('base64url')
    expect(readJwt(`x.${body}.y`)).toEqual({ sub: '1', exp: 5 })
    expect(readJwt('nonsense')).toEqual({})
    expect(readJwt('a.!!!.b')).toEqual({})
  })

  it('derives a device id only when the file had none', () => {
    expect(deviceIdFor({ identitySecret: IDENTITY, deviceId: 'android:x' }, STEAM_ID)).toBe(
      'android:x'
    )
    expect(deviceIdFor({ identitySecret: IDENTITY }, STEAM_ID)).toMatch(
      /^android:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
    )
  })
})
