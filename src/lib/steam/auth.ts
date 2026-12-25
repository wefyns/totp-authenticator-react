import { generateSteamCode } from 'src/lib/totp/steam'
import type { SteamConfirmationKeys, SteamSession, SteamToken } from 'src/lib/totp/types'
import { readJwt } from './account'
import { rsaEncrypt } from './rsa'
import { callApi, OK, RATE_LIMITED, SteamError, UNAVAILABLE } from './transport'

/** Confirmation type "code from the authenticator". */
const DEVICE_CODE = 3
const MOBILE_APP = 3
const ANDROID = -500
const DEVICE_NAME = 'TOTP Authenticator'

const POLL_ATTEMPTS = 8
const POLL_DELAY_MS = 1500
/** Renew slightly early, so a token does not expire on the way. */
const EXPIRY_MARGIN_S = 60

const LOGIN_ERRORS: Record<number, string> = {
  5: 'Steam did not accept that account name and password.',
  [UNAVAILABLE]: 'Steam is unavailable right now. Try again later.',
  65: 'Steam did not accept the Steam Guard code. Check that this maFile is still the active authenticator.',
  [RATE_LIMITED]: 'Too many sign-in attempts. Steam asks to wait before trying again.',
  88: 'Steam did not accept the Steam Guard code. Check that this maFile is still the active authenticator.',
}

const loginError = (result: number): SteamError =>
  new SteamError('rejected', LOGIN_ERRORS[result] ?? `Steam refused the sign-in (code ${result}).`)

const field = (record: Record<string, unknown>, name: string): string | undefined => {
  const value = record[name]
  return typeof value === 'string' && value ? value : undefined
}

/** Steam's clock in seconds. Confirmations are signed with it, not with the device clock. */
export async function steamTime(): Promise<number> {
  const { response } = await callApi('ITwoFactorService/QueryTime', {})
  const time = Number(response.server_time)
  if (!Number.isInteger(time) || time <= 0) {
    throw new SteamError('network', 'Steam did not report its time.')
  }
  return time
}

export interface SignIn {
  steamId: string
  session: SteamSession
}

/**
 * Signs in with a password, the way the phone app does. The password is encrypted with the key
 * Steam hands out for this attempt, and it is not kept anywhere.
 */
export async function signIn(
  token: SteamToken,
  accountName: string,
  password: string
): Promise<SignIn> {
  const key = await callApi(
    'IAuthenticationService/GetPasswordRSAPublicKey',
    { account_name: accountName },
    'GET'
  )
  if (key.result !== OK) throw loginError(key.result)
  const encrypted = rsaEncrypt(
    password,
    field(key.response, 'publickey_mod') ?? '',
    field(key.response, 'publickey_exp') ?? ''
  )
  if (!encrypted) throw new SteamError('rejected', 'Steam sent an unusable encryption key.')

  const begun = await callApi('IAuthenticationService/BeginAuthSessionViaCredentials', {
    account_name: accountName,
    encrypted_password: encrypted,
    encryption_timestamp: field(key.response, 'timestamp'),
    remember_login: true,
    persistence: 1,
    website_id: 'Mobile',
    device_details: {
      device_friendly_name: DEVICE_NAME,
      platform_type: MOBILE_APP,
      os_type: ANDROID,
    },
  })
  if (begun.result !== OK) throw loginError(begun.result)

  let clientId = field(begun.response, 'client_id')
  const requestId = field(begun.response, 'request_id')
  const steamId = field(begun.response, 'steamid')
  if (!clientId || !requestId || !steamId) throw loginError(5)

  const expected = token.confirmation?.steamId
  if (expected && expected !== steamId) {
    throw new SteamError('rejected', 'That sign-in belongs to a different Steam account.')
  }

  const allowed: unknown = begun.response.allowed_confirmations
  const takesCode =
    Array.isArray(allowed) &&
    allowed.some(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        'confirmation_type' in item &&
        item.confirmation_type === DEVICE_CODE
    )
  if (!takesCode) {
    throw new SteamError('rejected', 'This account does not use a mobile authenticator.')
  }

  const code = generateSteamCode(token.secret, (await steamTime()) * 1000)
  const confirmed = await callApi('IAuthenticationService/UpdateAuthSessionWithSteamGuardCode', {
    client_id: clientId,
    steamid: steamId,
    code,
    code_type: DEVICE_CODE,
  })
  if (confirmed.result !== OK) throw loginError(confirmed.result)

  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS))
    const poll = await callApi('IAuthenticationService/PollAuthSessionStatus', {
      client_id: clientId,
      request_id: requestId,
    })
    if (poll.result !== OK) throw loginError(poll.result)
    clientId = field(poll.response, 'new_client_id') ?? clientId
    const refreshToken = field(poll.response, 'refresh_token')
    const accessToken = field(poll.response, 'access_token')
    if (refreshToken) {
      return { steamId, session: accessToken ? { refreshToken, accessToken } : { refreshToken } }
    }
  }
  throw new SteamError('network', 'Steam did not finish the sign-in in time. Try again.')
}

const signInNeeded = (): SteamError =>
  new SteamError('auth', 'Sign in to Steam to see the confirmations.')

export function isFresh(accessToken: string, nowMs = Date.now()): boolean {
  const { exp } = readJwt(accessToken)
  return exp !== undefined && exp - EXPIRY_MARGIN_S > nowMs / 1000
}

/** Gets a new access token. Fails with `auth` when only a password can help. */
export async function renewSession(keys: SteamConfirmationKeys): Promise<SteamSession> {
  const { session, steamId } = keys
  if (!session || !steamId) throw signInNeeded()
  const { result, response } = await callApi('IAuthenticationService/GenerateAccessTokenForApp', {
    refresh_token: session.refreshToken,
    steamid: steamId,
  })
  // Busy and rate-limited answers say nothing about the sign-in itself.
  if (result === UNAVAILABLE || result === RATE_LIMITED) throw loginError(result)
  const accessToken = field(response, 'access_token')
  if (result !== OK || !accessToken) throw signInNeeded()
  return { refreshToken: field(response, 'refresh_token') ?? session.refreshToken, accessToken }
}
