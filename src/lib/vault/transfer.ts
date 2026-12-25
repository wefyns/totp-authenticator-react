import { createId } from 'src/lib/id'
import { readMaFileKeys, withoutSession } from 'src/lib/steam/account'
import { toDateInput } from 'src/lib/totp/format'
import { readToken, tokenKey, validateTokenInput } from 'src/lib/totp/token'
import type { SteamToken, Token } from 'src/lib/totp/types'

const BACKUP_FORMAT = 'totp-authenticator'
const BACKUP_VERSION = 2

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Reads a text file with FileReader, which works everywhere (Blob.text() is newer). */
export function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const { result } = reader
      if (typeof result === 'string') resolve(result)
      else reject(new Error('The file could not be read as text.'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'))
    reader.readAsText(file)
  })
}

/** Triggers a download of a text file. */
export function downloadFile(filename: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoking right away can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Steam sign-ins are left out: they expire, and a file that carries one opens the account. */
export function serializeBackup(tokens: Token[]): string {
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    tokens: tokens.map(withoutSession),
  }
  return JSON.stringify(backup, null, 2)
}

export function backupFilename(date = new Date()): string {
  return `totp-authenticator-backup-${toDateInput(date)}.json`
}

export type ParseBackupResult =
  | { ok: true; tokens: Token[]; rejected: number }
  | { ok: false; reason: 'not-json' | 'nothing-readable' | 'steam-mafile' }

/**
 * Reads a backup made by this app: the current format, or the bare array written by the
 * first version. Unreadable tokens are counted in `rejected`.
 */
export function parseBackup(text: string): ParseBackupResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }

  if (isRecord(data) && typeof data.shared_secret === 'string') {
    return { ok: false, reason: 'steam-mafile' }
  }

  const records = Array.isArray(data)
    ? data
    : isRecord(data) && data.format === BACKUP_FORMAT && Array.isArray(data.tokens)
      ? data.tokens
      : null
  if (!records) return { ok: false, reason: 'nothing-readable' }

  const tokens: Token[] = []
  const seen = new Set<string>()
  const ids = new Set<string>()
  let rejected = 0
  for (const record of records) {
    const token = readToken(record)
    if (!token) {
      rejected++
      continue
    }
    const key = tokenKey(token)
    if (seen.has(key)) continue
    seen.add(key)
    tokens.push(ids.has(token.id) ? { ...token, id: createId() } : token)
    ids.add(token.id)
  }

  if (tokens.length === 0) return { ok: false, reason: 'nothing-readable' }
  return { ok: true, tokens, rejected }
}

export type ParseMaFileResult =
  { ok: true; token: SteamToken } | { ok: false; reason: 'not-json' | 'no-secret' | 'invalid' }

/**
 * Reads a Steam Desktop Authenticator maFile: `{ "account_name": "…", "shared_secret": "…" }`.
 * Only the shared secret is used unless `withConfirmations` asks for the identity secret and
 * the saved sign-in as well. The revocation code is always ignored.
 */
export function parseSteamMaFile(
  text: string,
  filename: string,
  { withConfirmations = false }: { withConfirmations?: boolean } = {}
): ParseMaFileResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }

  if (!isRecord(data) || typeof data.shared_secret !== 'string' || !data.shared_secret.trim()) {
    return { ok: false, reason: 'no-secret' }
  }

  const accountName = typeof data.account_name === 'string' ? data.account_name.trim() : ''
  const label = accountName || filename.replace(/\.[^.]+$/, '').trim() || 'Steam'
  const result = validateTokenInput({
    type: 'steam',
    label,
    issuer: 'Steam',
    secret: data.shared_secret,
  })

  if (!result.ok || result.token.type !== 'steam') return { ok: false, reason: 'invalid' }
  const confirmation = withConfirmations ? readMaFileKeys(data, text) : undefined
  return { ok: true, token: confirmation ? { ...result.token, confirmation } : result.token }
}

export interface MergeResult {
  tokens: Token[]
  /** Tokens from the file that were new. */
  added: number
  /** Tokens from the file that were already in the list. */
  duplicates: number
}

/** Adds the incoming tokens at the end of the list, skipping ones that are already there. */
export function mergeTokens(existing: Token[], incoming: Token[]): MergeResult {
  const seen = new Set(existing.map(tokenKey))
  const ids = new Set(existing.map(token => token.id))
  const fresh: Token[] = []
  let duplicates = 0

  for (const token of incoming) {
    const key = tokenKey(token)
    if (seen.has(key)) {
      duplicates++
      continue
    }
    seen.add(key)
    ids.add(token.id)
    fresh.push(
      existing.some(current => current.id === token.id) ? { ...token, id: createId() } : token
    )
  }

  return { tokens: [...existing, ...fresh], added: fresh.length, duplicates }
}
