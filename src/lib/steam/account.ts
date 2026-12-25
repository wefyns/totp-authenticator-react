import { base64ToBytes, base64UrlToBytes } from 'src/lib/crypto/encoding'
import { sha1 } from 'src/lib/crypto/sha1'
import type { SteamConfirmationKeys, SteamSession, Token } from 'src/lib/totp/types'

const STEAM_ID = /^\d{17}$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

const steamIdOf = (value: unknown): string | undefined => {
  const id = text(value)
  return id && STEAM_ID.test(id) ? id : undefined
}

/** Reads the claims of a JWT without checking its signature: only Steam can do that. */
export function readJwt(token: string): { sub?: string; exp?: number } {
  const bytes = base64UrlToBytes(token.split('.')[1] ?? '')
  if (!bytes) return {}
  try {
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!isRecord(claims)) return {}
    return {
      ...(typeof claims.sub === 'string' ? { sub: claims.sub } : {}),
      ...(typeof claims.exp === 'number' ? { exp: claims.exp } : {}),
    }
  } catch {
    return {}
  }
}

function readSession(refresh: unknown, access: unknown): SteamSession | undefined {
  const refreshToken = text(refresh)
  if (!refreshToken) return undefined
  const accessToken = text(access)
  return accessToken ? { refreshToken, accessToken } : { refreshToken }
}

interface RawKeys {
  identitySecret: unknown
  steamId: unknown
  deviceId: unknown
  accountName: unknown
  session: SteamSession | undefined
}

function buildKeys(raw: RawKeys): SteamConfirmationKeys | undefined {
  const identitySecret = text(raw.identitySecret)
  if (!identitySecret || !base64ToBytes(identitySecret)) return undefined

  const steamId = steamIdOf(raw.steamId)
  const deviceId = text(raw.deviceId)
  const accountName = text(raw.accountName)
  return {
    identitySecret,
    ...(steamId ? { steamId } : {}),
    ...(deviceId ? { deviceId } : {}),
    ...(accountName ? { accountName } : {}),
    ...(raw.session ? { session: raw.session } : {}),
  }
}

/** Reads the keys from storage or a backup. Anything unusable is dropped; the code still works. */
export function readConfirmationKeys(value: unknown): SteamConfirmationKeys | undefined {
  if (!isRecord(value)) return undefined
  const session = isRecord(value.session) ? value.session : {}
  return buildKeys({
    identitySecret: value.identitySecret,
    steamId: value.steamId,
    deviceId: value.deviceId,
    accountName: value.accountName,
    session: readSession(session.refreshToken, session.accessToken),
  })
}

/**
 * Reads the keys from a maFile of Steam Desktop Authenticator (`Session`) or steamguard-cli
 * (`tokens`). `source` is the raw text: maFiles store the 64-bit Steam id as a bare number,
 * and JSON.parse silently rounds it to a different account.
 */
export function readMaFileKeys(
  data: Record<string, unknown>,
  source: string
): SteamConfirmationKeys | undefined {
  const saved = isRecord(data.Session) ? data.Session : {}
  const tokens = isRecord(data.tokens) ? data.tokens : {}
  const session = readSession(
    saved.RefreshToken ?? tokens.refresh_token,
    saved.AccessToken ?? tokens.access_token
  )
  const inFile = /"steam_?id"\s*:\s*"?(\d{17})\b/i.exec(source)?.[1]

  return buildKeys({
    identitySecret: data.identity_secret,
    steamId: inFile ?? (session ? readJwt(session.refreshToken).sub : undefined),
    deviceId: data.device_id,
    accountName: data.account_name,
    session,
  })
}

/** The id the phone app would send. Files without one get the usual value derived from the account. */
export function deviceIdFor(keys: SteamConfirmationKeys, steamId: string): string {
  if (keys.deviceId) return keys.deviceId
  const hex = Array.from(sha1(new TextEncoder().encode(steamId)), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('')
  const parts = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ]
  return `android:${parts.join('-')}`
}

export function withoutSession(token: Token): Token {
  if (token.type !== 'steam' || !token.confirmation?.session) return token
  const { session: _session, ...confirmation } = token.confirmation
  return { ...token, confirmation }
}
