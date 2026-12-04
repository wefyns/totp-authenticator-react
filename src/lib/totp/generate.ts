import * as OTPAuth from 'otpauth'
import { CODE_UNAVAILABLE, STEAM_PERIOD } from './constants'
import { generateSteamCode } from './steam'
import type { HotpToken, Token, TotpToken } from './types'

export function generateTotp(token: TotpToken, timestampMs: number): string {
  try {
    return new OTPAuth.TOTP({
      secret: token.secret,
      algorithm: token.algorithm,
      digits: token.digits,
      period: token.period,
    }).generate({ timestamp: timestampMs })
  } catch {
    return CODE_UNAVAILABLE
  }
}

export function generateHotp(token: HotpToken, counter = token.counter): string {
  try {
    return new OTPAuth.HOTP({
      secret: token.secret,
      algorithm: token.algorithm,
      digits: token.digits,
    }).generate({ counter })
  } catch {
    return CODE_UNAVAILABLE
  }
}

/** Length of one code step in milliseconds; counter-based tokens have no step. */
export function getStepMs(token: Token): number | null {
  switch (token.type) {
    case 'totp':
      return token.period * 1000
    case 'steam':
      return STEAM_PERIOD * 1000
    case 'hotp':
      return null
  }
}

/**
 * Generates the current code for a token inside the time step number `step`.
 *
 * Codes are derived from the step index rather than from "now", so a code can never be
 * generated for the wrong step when a timer tick is late or skipped.
 */
export function generateCode(token: Token, step: number): string {
  switch (token.type) {
    case 'totp':
      return generateTotp(token, step * token.period * 1000)
    case 'steam':
      return generateSteamCode(token.secret, step * STEAM_PERIOD * 1000)
    case 'hotp':
      return generateHotp(token)
  }
}
