export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512'

interface TokenBase {
  /** Stable id: list key and drag identity. */
  id: string
  /** Account name, shown as the title. */
  label: string
  /** Service name, shown under the account. */
  issuer?: string
  /** Creation time, in milliseconds since the epoch. */
  addedAt: number
}

export interface TotpToken extends TokenBase {
  type: 'totp'
  /** Canonical base32: upper case, unpadded. */
  secret: string
  algorithm: OtpAlgorithm
  digits: number
  /** Step length in seconds. */
  period: number
}

export interface HotpToken extends TokenBase {
  type: 'hotp'
  secret: string
  algorithm: OtpAlgorithm
  digits: number
  /** Counter value of the code that is currently shown. */
  counter: number
}

/** Steam sign-in that lets the app ask for confirmations. Both values are JWTs. */
export interface SteamSession {
  /** Lives about a day; renewed with the refresh token. */
  accessToken?: string
  refreshToken: string
}

/** What answering trade confirmations needs on top of the code. Only the extension stores it. */
export interface SteamConfirmationKeys {
  /** Steam `identity_secret`, base64. */
  identitySecret: string
  /** 64-bit id, kept as text: it does not fit into a JavaScript number. */
  steamId?: string
  deviceId?: string
  /** Steam login name. The label can be edited, so it is kept apart. */
  accountName?: string
  session?: SteamSession
}

export interface SteamToken extends TokenBase {
  type: 'steam'
  /** Steam `shared_secret`, base64. */
  secret: string
  confirmation?: SteamConfirmationKeys
}

export type Token = TotpToken | HotpToken | SteamToken
export type TokenType = Token['type']
