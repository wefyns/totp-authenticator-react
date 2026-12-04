import { base64UrlToBytes, bytesToBase32 } from 'src/lib/crypto/encoding'
import { createToken } from './token'
import type { OtpAlgorithm, Token, TokenType } from './types'

export type MigrationResult =
  | {
      ok: true
      tokens: Token[]
      rejected: number
      /** Google splits a large export across several QR codes. */
      batchSize: number | null
      batchIndex: number | null
    }
  | { ok: false; reason: 'not-migration' | 'invalid' }

interface Reader {
  bytes: Uint8Array
  offset: number
}

/**
 * Reads a Google Authenticator transfer, either the `otpauth-migration://` link from
 * its QR code or the same link saved as text.
 */
export function parseMigrationExport(text: string): MigrationResult {
  const trimmed = text.trim()
  if (!trimmed.startsWith('otpauth-migration:')) return { ok: false, reason: 'not-migration' }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, reason: 'invalid' }
  }

  const data = url.searchParams.get('data')
  if (!data) return { ok: false, reason: 'invalid' }
  const payload = base64UrlToBytes(data)
  if (!payload) return { ok: false, reason: 'invalid' }
  return decodePayload(payload)
}

function decodePayload(bytes: Uint8Array): MigrationResult {
  const reader = { bytes, offset: 0 }
  const tokens: Token[] = []
  let rejected = 0
  let batchSize: number | null = null
  let batchIndex: number | null = null

  while (reader.offset < reader.bytes.length) {
    const tag = readVarint(reader)
    if (tag === null) return { ok: false, reason: 'invalid' }
    const field = Math.floor(tag / 8)
    const wire = tag % 8

    if (field === 1 && wire === 2) {
      const message = readBytes(reader)
      if (!message) return { ok: false, reason: 'invalid' }
      const token = readOtpParameters(message)
      if (token) tokens.push(token)
      else rejected += 1
      continue
    }
    if (field === 3 && wire === 0) {
      batchSize = readVarint(reader)
      if (batchSize === null) return { ok: false, reason: 'invalid' }
      continue
    }
    if (field === 4 && wire === 0) {
      batchIndex = readVarint(reader)
      if (batchIndex === null) return { ok: false, reason: 'invalid' }
      continue
    }
    if (!skipField(reader, wire)) return { ok: false, reason: 'invalid' }
  }

  if (tokens.length === 0 && rejected === 0) return { ok: false, reason: 'invalid' }
  return { ok: true, tokens, rejected, batchSize, batchIndex }
}

function readOtpParameters(bytes: Uint8Array): Token | null {
  const reader = { bytes, offset: 0 }
  let secret: Uint8Array | null = null
  let name = ''
  let issuer = ''
  let algorithm = 0
  let digits = 0
  let type = 0
  let counter = 0

  while (reader.offset < reader.bytes.length) {
    const tag = readVarint(reader)
    if (tag === null) return null
    const field = Math.floor(tag / 8)
    const wire = tag % 8

    if (field === 1 && wire === 2) {
      secret = readBytes(reader)
      if (!secret) return null
      continue
    }
    if (field === 2 && wire === 2) {
      const value = readBytes(reader)
      if (!value) return null
      name = new TextDecoder().decode(value)
      continue
    }
    if (field === 3 && wire === 2) {
      const value = readBytes(reader)
      if (!value) return null
      issuer = new TextDecoder().decode(value)
      continue
    }
    if (wire === 0 && (field === 4 || field === 5 || field === 6 || field === 7)) {
      const value = readVarint(reader)
      if (value === null) return null
      if (field === 4) algorithm = value
      else if (field === 5) digits = value
      else if (field === 6) type = value
      else counter = value
      continue
    }
    if (!skipField(reader, wire)) return null
  }

  if (!secret || secret.length === 0) return null
  const otpAlgorithm = algorithmOf(algorithm)
  const otpDigits = digitsOf(digits)
  const otpType = typeOf(type)
  if (!otpAlgorithm || otpDigits === null || !otpType) return null

  const result = createToken({
    type: otpType,
    label: name,
    issuer: issuer || undefined,
    secret: bytesToBase32(secret),
    algorithm: otpAlgorithm,
    digits: otpDigits,
    ...(otpType === 'hotp' ? { counter } : {}),
  })
  return result.ok ? result.token : null
}

function algorithmOf(value: number): OtpAlgorithm | null {
  if (value === 0 || value === 1) return 'SHA1'
  if (value === 2) return 'SHA256'
  if (value === 3) return 'SHA512'
  return null
}

function digitsOf(value: number): number | null {
  if (value === 0 || value === 1) return 6
  if (value === 2) return 8
  return null
}

function typeOf(value: number): TokenType | null {
  if (value === 0 || value === 2) return 'totp'
  if (value === 1) return 'hotp'
  return null
}

function readVarint(reader: Reader): number | null {
  let result = 0
  let shift = 0
  while (reader.offset < reader.bytes.length && shift <= 28) {
    const byte = reader.bytes[reader.offset] ?? 0
    reader.offset += 1
    result += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) return result
    shift += 7
  }
  return null
}

function readBytes(reader: Reader): Uint8Array | null {
  const length = readVarint(reader)
  if (length === null || reader.offset + length > reader.bytes.length) return null
  const slice = reader.bytes.slice(reader.offset, reader.offset + length)
  reader.offset += length
  return slice
}

function skipField(reader: Reader, wire: number): boolean {
  if (wire === 0) return readVarint(reader) !== null
  if (wire === 1) return skip(reader, 8)
  if (wire === 5) return skip(reader, 4)
  if (wire === 2) {
    const length = readVarint(reader)
    return length !== null && skip(reader, length)
  }
  return false
}

function skip(reader: Reader, length: number): boolean {
  if (reader.offset + length > reader.bytes.length) return false
  reader.offset += length
  return true
}
