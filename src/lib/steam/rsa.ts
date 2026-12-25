import { bytesToBase64 } from 'src/lib/crypto/encoding'

const HEX = /^[0-9a-f]+$/i

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n
  let factor = base % modulus
  for (let rest = exponent; rest > 0n; rest >>= 1n) {
    if (rest & 1n) result = (result * factor) % modulus
    factor = (factor * factor) % modulus
  }
  return result
}

/**
 * RSA with PKCS #1 v1.5 padding, base64. Steam's login wants exactly this, and WebCrypto only
 * offers OAEP for encryption. Only the public key is involved, so timing reveals nothing secret
 * about the key. Returns null when the key is unusable or the text does not fit.
 */
export function rsaEncrypt(text: string, modulusHex: string, exponentHex: string): string | null {
  if (!HEX.test(modulusHex) || !HEX.test(exponentHex)) return null
  const modulus = BigInt(`0x${modulusHex}`)
  if (modulus === 0n) return null
  const size = Math.ceil(modulus.toString(16).length / 2)
  const message = new TextEncoder().encode(text)
  const paddingLength = size - message.length - 3
  if (paddingLength < 8) return null

  // 00 02 <random non-zero bytes> 00 <message>
  const block = new Uint8Array(size)
  block[1] = 2
  const padding = block.subarray(2, 2 + paddingLength)
  crypto.getRandomValues(padding)
  for (let i = 0; i < padding.length; i++) {
    while (padding[i] === 0) crypto.getRandomValues(padding.subarray(i, i + 1))
  }
  block.set(message, size - message.length)

  const toHex = (bytes: Uint8Array): string =>
    Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  const encrypted = modPow(BigInt(`0x${toHex(block)}`), BigInt(`0x${exponentHex}`), modulus)
    .toString(16)
    .padStart(size * 2, '0')
  return bytesToBase64(
    Uint8Array.from({ length: size }, (_, i) =>
      Number.parseInt(encrypted.slice(i * 2, i * 2 + 2), 16)
    )
  )
}
