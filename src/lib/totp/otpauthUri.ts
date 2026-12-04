import type { HotpToken, Token, TotpToken } from './types'

/**
 * Builds the otpauth:// link another authenticator can scan.
 * Steam Guard has no such link: a TOTP QR of a Steam secret would produce the wrong code.
 */
export function toOtpauthUri(token: Token): string | null {
  if (token.type === 'steam') return null
  return token.type === 'hotp' ? hotpUri(token) : totpUri(token)
}

function accountPath(token: TotpToken | HotpToken): string {
  const name = token.issuer ? `${token.issuer}:${token.label}` : token.label
  return encodeURIComponent(name)
}

function sharedQuery(token: TotpToken | HotpToken): URLSearchParams {
  const params = new URLSearchParams()
  params.set('secret', token.secret)
  if (token.issuer) params.set('issuer', token.issuer)
  params.set('algorithm', token.algorithm)
  params.set('digits', String(token.digits))
  return params
}

function totpUri(token: TotpToken): string {
  const params = sharedQuery(token)
  params.set('period', String(token.period))
  return `otpauth://totp/${accountPath(token)}?${params.toString()}`
}

function hotpUri(token: HotpToken): string {
  const params = sharedQuery(token)
  params.set('counter', String(token.counter))
  return `otpauth://hotp/${accountPath(token)}?${params.toString()}`
}
