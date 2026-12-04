import { base64ToBytes, bytesToBase64 } from 'src/lib/crypto/encoding'
import { readToken } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'

/** OWASP's PBKDF2-SHA-256 recommendation. Unlocking takes a fraction of a second on purpose. */
export const VAULT_KDF_ITERATIONS = 600_000

export interface EncryptedVault {
  version: 3
  kdf: 'PBKDF2-SHA-256'
  iterations: number
  salt: string
  iv: string
  ciphertext: string
}

export type DecryptResult =
  { ok: true; tokens: Token[] } | { ok: false; reason: 'rejected' | 'damaged' }

const subtle = (): SubtleCrypto => globalThis.crypto.subtle

export function isEncryptedVault(value: unknown): value is EncryptedVault {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    record.version === 3 &&
    record.kdf === 'PBKDF2-SHA-256' &&
    typeof record.iterations === 'number' &&
    record.iterations > 0 &&
    typeof record.salt === 'string' &&
    typeof record.iv === 'string' &&
    typeof record.ciphertext === 'string'
  )
}

export async function encryptTokens(
  tokens: Token[],
  password: string,
  iterations = VAULT_KDF_ITERATIONS
): Promise<EncryptedVault> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, copyBytes(salt), iterations)
  const plaintext = new TextEncoder().encode(JSON.stringify(tokens))
  const ciphertext = new Uint8Array(
    await subtle().encrypt({ name: 'AES-GCM', iv: copyBytes(iv) }, key, plaintext)
  )
  return {
    version: 3,
    kdf: 'PBKDF2-SHA-256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  }
}

/** A wrong password and a tampered blob both come back as `rejected`. Nothing is written. */
export async function decryptTokens(
  envelope: EncryptedVault,
  password: string
): Promise<DecryptResult> {
  const salt = base64ToBytes(envelope.salt)
  const iv = base64ToBytes(envelope.iv)
  const ciphertext = base64ToBytes(envelope.ciphertext)
  if (!salt || !iv || !ciphertext) return { ok: false, reason: 'damaged' }

  let plaintext: ArrayBuffer
  try {
    const key = await deriveKey(password, copyBytes(salt), envelope.iterations)
    plaintext = await subtle().decrypt(
      { name: 'AES-GCM', iv: copyBytes(iv) },
      key,
      copyBytes(ciphertext)
    )
  } catch {
    return { ok: false, reason: 'rejected' }
  }

  let data: unknown
  try {
    data = JSON.parse(new TextDecoder().decode(plaintext))
  } catch {
    return { ok: false, reason: 'damaged' }
  }
  if (!Array.isArray(data)) return { ok: false, reason: 'damaged' }

  const tokens: Token[] = []
  for (const record of data) {
    const token = readToken(record)
    if (token) tokens.push(token)
  }
  return { ok: true, tokens }
}

function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const material = await subtle().importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}
