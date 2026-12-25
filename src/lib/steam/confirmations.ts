import { base64ToBytes, bytesToBase64 } from 'src/lib/crypto/encoding'
import { hmacSha1 } from 'src/lib/crypto/sha1'
import type { SteamConfirmationKeys, SteamSession } from 'src/lib/totp/types'
import { deviceIdFor } from './account'
import { isFresh, renewSession, steamTime } from './auth'
import { getAsAccount, SteamError } from './transport'

const TRADE = 2

export interface TradeConfirmation {
  id: string
  /** One-time key Steam issued for this confirmation. */
  nonce: string
  /** Trade offer id. */
  offerId?: string
  /** Name of the other side. */
  headline: string
  /** Steam's own lines about what is given and received. */
  summary: string[]
  /** Steam's own warning about this trade. */
  warning?: string
  createdAt?: number
}

export interface ConfirmationList {
  trades: TradeConfirmation[]
  /** Market listings, account changes and so on: counted, never answered from here. */
  others: number
}

export type TradeAnswer = 'allow' | 'cancel'

/** Signature of a mobileconf request: HMAC-SHA-1 over the 8-byte time followed by the tag. */
export function confirmationKey(identitySecret: string, time: number, tag: string): string {
  const key = base64ToBytes(identitySecret)
  if (!key) throw new SteamError('rejected', 'The identity secret of this account is unusable.')
  const tagBytes = new TextEncoder().encode(tag)
  const message = new Uint8Array(8 + tagBytes.length)
  const view = new DataView(message.buffer)
  view.setUint32(0, Math.floor(time / 2 ** 32))
  view.setUint32(4, time >>> 0)
  message.set(tagBytes, 8)
  return bytesToBase64(hmacSha1(key, message))
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export function readConfirmationList(data: Record<string, unknown>): ConfirmationList {
  const records: unknown[] = Array.isArray(data.conf) ? data.conf : []
  const trades: TradeConfirmation[] = []
  let others = 0
  for (const record of records) {
    const id = isRecord(record) ? text(record.id) : ''
    const nonce = isRecord(record) ? text(record.nonce) : ''
    if (!isRecord(record) || record.type !== TRADE || !id || !nonce) {
      others++
      continue
    }
    const offerId = text(record.creator_id)
    const warning = text(record.warn)
    trades.push({
      id,
      nonce,
      headline: text(record.headline) || 'Trade offer',
      summary: Array.isArray(record.summary) ? record.summary.map(text).filter(Boolean) : [],
      ...(/^\d+$/.test(offerId) ? { offerId } : {}),
      ...(warning ? { warning } : {}),
      ...(typeof record.creation_time === 'number'
        ? { createdAt: record.creation_time * 1000 }
        : {}),
    })
  }
  return { trades, others }
}

/** Called with every renewed session, so it can be saved. */
export type OnSession = (session: SteamSession) => void

async function request(
  path: 'getlist' | 'ajaxop',
  tag: string,
  extra: Record<string, string>,
  keys: SteamConfirmationKeys,
  onSession: OnSession
): Promise<Record<string, unknown>> {
  const { steamId } = keys
  if (!keys.session || !steamId) {
    throw new SteamError('auth', 'Sign in to Steam to see the confirmations.')
  }

  const renew = async (): Promise<string> => {
    const session = await renewSession(keys)
    onSession(session)
    return session.accessToken ?? ''
  }
  const attempt = async (accessToken: string): Promise<Record<string, unknown>> => {
    const time = await steamTime()
    const params = new URLSearchParams({
      p: deviceIdFor(keys, steamId),
      a: steamId,
      k: confirmationKey(keys.identitySecret, time, tag),
      t: String(time),
      m: 'react',
      tag,
      ...extra,
    })
    return getAsAccount(path, params, `steamLoginSecure=${steamId}%7C%7C${accessToken}`)
  }
  const refused = (data: Record<string, unknown>): boolean =>
    data.needauth === true || data.needsauth === true

  const saved = keys.session.accessToken
  const usable = saved !== undefined && isFresh(saved)
  let data = await attempt(usable ? saved : await renew())
  // A token can be revoked before it expires; one renewal settles whether the sign-in is alive.
  if (usable && refused(data)) data = await attempt(await renew())
  if (refused(data)) {
    throw new SteamError('auth', 'Steam no longer accepts this sign-in. Sign in again.')
  }
  if (data.success !== true) {
    const reason = [text(data.message), text(data.detail)].filter(Boolean).join(' ')
    throw new SteamError('rejected', reason || 'Steam refused the request without a reason.')
  }
  return data
}

export async function fetchConfirmations(
  keys: SteamConfirmationKeys,
  onSession: OnSession
): Promise<ConfirmationList> {
  return readConfirmationList(await request('getlist', 'conf', {}, keys, onSession))
}

export async function answerTrade(
  keys: SteamConfirmationKeys,
  trade: Pick<TradeConfirmation, 'id' | 'nonce'>,
  answer: TradeAnswer,
  onSession: OnSession
): Promise<void> {
  await request('ajaxop', answer, { op: answer, cid: trade.id, ck: trade.nonce }, keys, onSession)
}
