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

export interface SteamToken extends TokenBase {
  type: 'steam'
  /** Steam `shared_secret`, base64. */
  secret: string
}

export type Token = TotpToken | HotpToken | SteamToken
export type TokenType = Token['type']
