import { constants, createHmac, generateKeyPairSync, privateDecrypt } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  api,
  FRESH,
  IDENTITY,
  installSteam,
  page,
  SERVER_TIME,
  STALE,
  STEAM_ID,
  trade,
} from 'src/test/steam'
import { generateSteamCode } from 'src/lib/totp/steam'
import type { SteamConfirmationKeys, SteamToken } from 'src/lib/totp/types'
import { renewSession, signIn } from './auth'
import { answerTrade, confirmationKey, fetchConfirmations } from './confirmations'
import { rsaEncrypt } from './rsa'
import { canReachSteam } from './transport'

const keys = (accessToken?: string): SteamConfirmationKeys => ({
  identitySecret: IDENTITY,
  steamId: STEAM_ID,
  deviceId: 'android:x',
  session: { refreshToken: 'refresh', accessToken },
})

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = publicKey.export({ format: 'jwk' })
const hex = (value = ''): string => Buffer.from(value, 'base64url').toString('hex')

afterEach(() => vi.unstubAllGlobals())

const signature = (tag: string): string => {
  const time = Buffer.alloc(8)
  time.writeBigUInt64BE(BigInt(SERVER_TIME))
  return createHmac('sha1', Buffer.from(IDENTITY, 'base64'))
    .update(time)
    .update(tag)
    .digest('base64')
}

describe('crypto', () => {
  it('signs requests the same way as node:crypto', () => {
    expect(confirmationKey(IDENTITY, SERVER_TIME, 'allow')).toBe(signature('allow'))
  })

  it('encrypts a password that the private key can read', () => {
    const encrypted = rsaEncrypt('pässword 1', hex(jwk.n), hex(jwk.e))
    const plain = privateDecrypt(
      { key: privateKey, padding: constants.RSA_PKCS1_PADDING },
      Buffer.from(encrypted ?? '', 'base64')
    )
    expect(plain.toString()).toBe('pässword 1')
  })

  it('refuses a broken key or a text that is too long', () => {
    expect(rsaEncrypt('x', 'zz', '010001')).toBeNull()
    expect(rsaEncrypt('x'.repeat(300), hex(jwk.n), hex(jwk.e))).toBeNull()
  })
})

describe('fetchConfirmations', () => {
  it('is unavailable on a normal site', () => {
    expect(canReachSteam()).toBe(false)
  })

  it('sends a signed request with the cookie of that account and removes the cookie', async () => {
    const steam = installSteam({
      getlist: () => page({ success: true, conf: [trade(), trade({ type: 3, id: '9' })] }),
    })
    const list = await fetchConfirmations(keys(FRESH), vi.fn())

    expect(list.others).toBe(1)
    expect(list.trades).toEqual([
      expect.objectContaining({ id: '1111', nonce: '2222', offerId: '3333', headline: 'Alice' }),
    ])
    const [call] = steam.named('getlist')
    expect(Object.fromEntries(call!.url.searchParams)).toEqual({
      p: 'android:x',
      a: STEAM_ID,
      k: signature('conf'),
      t: String(SERVER_TIME),
      m: 'react',
      tag: 'conf',
    })
    expect(call!.cookie).toBe(`steamLoginSecure=${STEAM_ID}%7C%7C${FRESH}`)
    expect(steam.cookieLeft()).toBeUndefined()
  })

  it('renews an expired access token first and hands it over for saving', async () => {
    const steam = installSteam({
      GenerateAccessTokenForApp: () => api({ access_token: FRESH }),
      getlist: () => page({ success: true, conf: [] }),
    })
    const onSession = vi.fn()
    await fetchConfirmations(keys(STALE), onSession)

    expect(onSession).toHaveBeenCalledWith({ refreshToken: 'refresh', accessToken: FRESH })
    expect(steam.named('getlist')).toHaveLength(1)
  })

  it('renews once when Steam rejects a token early, then asks to sign in', async () => {
    const steam = installSteam({
      GenerateAccessTokenForApp: () => api({ access_token: FRESH }),
      getlist: () => page({ success: false, needauth: true }),
    })
    await expect(fetchConfirmations(keys(FRESH), vi.fn())).rejects.toMatchObject({ kind: 'auth' })
    expect(steam.named('getlist')).toHaveLength(2)
  })

  it('does not mistake an outage for a lost sign-in', async () => {
    installSteam({ GenerateAccessTokenForApp: () => new Response('<html>', { status: 503 }) })
    await expect(renewSession(keys())).rejects.toMatchObject({ kind: 'network' })

    installSteam({ GenerateAccessTokenForApp: () => api({}, 15) })
    await expect(renewSession(keys())).rejects.toMatchObject({ kind: 'auth' })
  })

  it('passes on the reason Steam gives', async () => {
    installSteam({ getlist: () => page({ success: false, message: 'Oh no', detail: 'Later.' }) })
    await expect(fetchConfirmations(keys(FRESH), vi.fn())).rejects.toThrow('Oh no Later.')
  })
})

describe('answerTrade', () => {
  it.each(['allow', 'cancel'] as const)('sends "%s" for exactly that trade', async answer => {
    const steam = installSteam({ ajaxop: () => page({ success: true }) })
    await answerTrade(keys(FRESH), { id: '1111', nonce: '2222' }, answer, vi.fn())

    expect(Object.fromEntries(steam.named('ajaxop')[0]!.url.searchParams)).toMatchObject({
      op: answer,
      tag: answer,
      cid: '1111',
      ck: '2222',
      k: signature(answer),
    })
  })

  it('fails when Steam does not confirm it', async () => {
    installSteam({ ajaxop: () => page({ success: false }) })
    await expect(
      answerTrade(keys(FRESH), { id: '1', nonce: '2' }, 'allow', vi.fn())
    ).rejects.toMatchObject({ kind: 'rejected' })
  })
})

describe('signIn', () => {
  const token: SteamToken = {
    type: 'steam',
    id: 't',
    label: 'bob',
    addedAt: 0,
    secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
    confirmation: keys(),
  }
  const begin = (over: Record<string, unknown> = {}) => ({
    client_id: '10',
    request_id: 'req',
    steamid: STEAM_ID,
    allowed_confirmations: [{ confirmation_type: 3 }],
    ...over,
  })
  const rsaKey = () => api({ publickey_mod: hex(jwk.n), publickey_exp: hex(jwk.e), timestamp: '7' })

  it('signs in with the code for Steam’s own time', async () => {
    const steam = installSteam({
      GetPasswordRSAPublicKey: rsaKey,
      BeginAuthSessionViaCredentials: () => api(begin()),
      UpdateAuthSessionWithSteamGuardCode: () => api({}),
      PollAuthSessionStatus: () => api({ refresh_token: 'r', access_token: 'a' }),
    })
    await expect(signIn(token, 'bob', 'hunter2')).resolves.toEqual({
      steamId: STEAM_ID,
      session: { refreshToken: 'r', accessToken: 'a' },
    })
    expect(steam.named('UpdateAuthSessionWithSteamGuardCode')[0]!.input).toEqual({
      client_id: '10',
      steamid: STEAM_ID,
      code_type: 3,
      code: generateSteamCode(token.secret, SERVER_TIME * 1000),
    })
    expect(JSON.stringify(steam.calls.map(call => call.input))).not.toContain('hunter2')
  })

  it('explains a wrong password', async () => {
    installSteam({
      GetPasswordRSAPublicKey: rsaKey,
      BeginAuthSessionViaCredentials: () => api({}, 5),
    })
    await expect(signIn(token, 'bob', 'x')).rejects.toThrow(/account name and password/)
  })

  it('stops before sending a code when the account is a different one', async () => {
    const steam = installSteam({
      GetPasswordRSAPublicKey: rsaKey,
      BeginAuthSessionViaCredentials: () => api(begin({ steamid: '76561198000000001' })),
    })
    await expect(signIn(token, 'eve', 'x')).rejects.toThrow(/different Steam account/)
    expect(steam.named('UpdateAuthSessionWithSteamGuardCode')).toHaveLength(0)
  })
})
