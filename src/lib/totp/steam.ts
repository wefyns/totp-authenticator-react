import { base64ToBytes } from 'src/lib/crypto/encoding'
import { hmacSha1 } from 'src/lib/crypto/sha1'
import { CODE_UNAVAILABLE, STEAM_PERIOD } from './constants'

const CODE_LENGTH = 5
/** Steam uses its own alphabet instead of digits. */
const ALPHABET = '23456789BCDFGHJKMNPQRTVWXY'

/**
 * Generates a Steam Guard code for the given moment.
 *
 * Same dynamic truncation as HOTP, but the 31-bit number is then written in base 26
 * using Steam's alphabet. `secret` is the account's base64 `shared_secret`.
 */
export function generateSteamCode(secret: string, timestampMs: number): string {
  const key = base64ToBytes(secret)
  if (!key?.length) return CODE_UNAVAILABLE

  const seconds = Math.floor(timestampMs / 1000)
  const counter = Math.floor(seconds / STEAM_PERIOD)
  const message = new Uint8Array(8)
  const view = new DataView(message.buffer)
  view.setUint32(0, Math.floor(counter / 2 ** 32))
  view.setUint32(4, counter >>> 0)

  const hmac = hmacSha1(key, message)
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f
  let material =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    ((hmac[offset + 1] ?? 0) << 16) |
    ((hmac[offset + 2] ?? 0) << 8) |
    (hmac[offset + 3] ?? 0)
  material >>>= 0

  let code = ''
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += ALPHABET[material % ALPHABET.length] ?? ''
    material = Math.floor(material / ALPHABET.length)
  }
  return code
}
