import { type TokenInput, createToken } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'

/** A valid token for tests; fails loudly when the input is not acceptable. */
export function token(input: TokenInput): Token {
  const result = createToken(input)
  if (!result.ok) throw new Error(result.message)
  return result.token
}

/** Base32 of "12345678901234567890", the key of the RFC 6238 / RFC 4226 test vectors. */
export const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
