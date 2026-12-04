const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** Decodes RFC 4648 base32 (padding optional). Returns null on any character outside the alphabet. */
export function base32ToBytes(value: string): Uint8Array | null {
  let buffer = 0
  let bits = 0
  const bytes: number[] = []

  for (const char of value.replace(/=+$/, '')) {
    const digit = BASE32_ALPHABET.indexOf(char)
    if (digit === -1) return null
    buffer = ((buffer << 5) | digit) & 0xffff
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >>> bits) & 0xff)
    }
  }

  return Uint8Array.from(bytes)
}

/** Encodes bytes as unpadded RFC 4648 base32. */
export function bytesToBase32(bytes: Uint8Array): string {
  let buffer = 0
  let bits = 0
  let result = ''

  for (const byte of bytes) {
    buffer = ((buffer << 8) | byte) & 0xffff
    bits += 8
    while (bits >= 5) {
      bits -= 5
      result += BASE32_ALPHABET[(buffer >>> bits) & 31] ?? ''
    }
  }
  if (bits > 0) {
    result += BASE32_ALPHABET[(buffer << (5 - bits)) & 31] ?? ''
  }

  return result
}

/** Decodes a hex string with an even number of digits. */
export function hexToBytes(value: string): Uint8Array | null {
  if (!value || value.length % 2 !== 0) return null
  const bytes = new Uint8Array(value.length / 2)

  for (let i = 0; i < bytes.length; i++) {
    const byte = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16)
    if (Number.isNaN(byte)) return null
    bytes[i] = byte
  }

  return bytes
}

/** Encodes bytes as standard base64. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * Decodes standard or URL-safe base64, ignoring whitespace. Padding is optional.
 * Returns null when the value is not valid base64.
 */
export function base64UrlToBytes(value: string): Uint8Array | null {
  const compact = value.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!compact) return null
  const padded = compact + '='.repeat((4 - (compact.length % 4)) % 4)
  return base64ToBytes(padded)
}

/** Decodes base64, ignoring whitespace. Returns null when the value is not valid base64. */
export function base64ToBytes(value: string): Uint8Array | null {
  const compact = value.replace(/\s+/g, '')
  if (!compact) return null

  try {
    const binary = atob(compact)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}
