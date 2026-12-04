import { createId } from 'src/lib/id'
import { readToken } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import { isEncryptedVault, type EncryptedVault } from './cipher'

/** Same key as the first version of the app, so existing tokens are picked up automatically. */
export const VAULT_KEY = 'totps'
/** Copies of data that could not be read, kept so that nothing is lost silently. */
export const REJECTED_KEY_PREFIX = `${VAULT_KEY}.rejected.`
/** At most this many copies of unreadable data are kept. */
const MAX_REJECTED_COPIES = 5

const VAULT_VERSION = 2

/** The subset of the Storage API that is used; handy for tests. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export interface LoadVaultResult {
  tokens: Token[]
  /** Human-readable notes about anything that was skipped or recovered. */
  notices: string[]
}

export type StoredVault =
  | { kind: 'plain'; result: LoadVaultResult }
  | { kind: 'locked'; envelope: EncryptedVault }
  | { kind: 'unavailable'; result: LoadVaultResult }

export type SaveVaultResult = { ok: true } | { ok: false; message: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Keeps a copy of unreadable data. Best effort: storage may be full or blocked. */
function keepRejectedCopy(storage: StorageLike, data: unknown): void {
  try {
    // Strings (e.g. JSON that failed to parse) are stored verbatim so the copy is not double-encoded.
    storage.setItem(
      REJECTED_KEY_PREFIX + new Date().toISOString(),
      typeof data === 'string' ? data : JSON.stringify(data)
    )
  } catch {
    return
  }

  try {
    const copies: string[] = []
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key?.startsWith(REJECTED_KEY_PREFIX)) copies.push(key)
    }
    // ISO timestamps sort chronologically, so the oldest copies go first.
    for (const key of copies.sort().slice(0, Math.max(copies.length - MAX_REJECTED_COPIES, 0))) {
      storage.removeItem(key)
    }
  } catch {
    // Pruning is optional.
  }
}

function collectTokens(records: unknown[], storage: StorageLike): LoadVaultResult {
  const tokens: Token[] = []
  const rejected: unknown[] = []
  const ids = new Set<string>()

  for (const record of records) {
    const token = readToken(record)
    if (!token) {
      rejected.push(record)
      continue
    }
    tokens.push(ids.has(token.id) ? { ...token, id: createId() } : token)
    ids.add(token.id)
  }

  const notices: string[] = []
  if (rejected.length === 1) {
    keepRejectedCopy(storage, rejected)
    notices.push(
      '1 token was too damaged to read and was skipped; the rest of your list is intact. ' +
        'A copy of it is kept in this browser under a "totps.rejected…" key.'
    )
  } else if (rejected.length > 1) {
    keepRejectedCopy(storage, rejected)
    notices.push(
      `${rejected.length} tokens were too damaged to read and were skipped; the rest of your list is intact. ` +
        'A copy of them is kept in this browser under a "totps.rejected…" key.'
    )
  }

  return { tokens, notices }
}

/**
 * Tells a plaintext list apart from a locked one. An encrypted vault is never treated
 * as corrupt and is never rewritten by this function.
 */
export function inspectVault(storage: StorageLike = window.localStorage): StoredVault {
  let raw: string | null
  try {
    raw = storage.getItem(VAULT_KEY)
  } catch {
    return {
      kind: 'unavailable',
      result: {
        tokens: [],
        notices: [
          'Browser storage is unavailable. Tokens can be used, but changes will not be saved.',
        ],
      },
    }
  }
  if (raw === null) return { kind: 'plain', result: { tokens: [], notices: [] } }

  try {
    const data: unknown = JSON.parse(raw)
    if (isEncryptedVault(data)) return { kind: 'locked', envelope: data }
  } catch {
    // loadVault reports the unreadable copy.
  }
  return { kind: 'plain', result: loadVault(storage) }
}

export function saveEnvelope(
  envelope: EncryptedVault,
  storage: StorageLike = window.localStorage
): SaveVaultResult {
  try {
    storage.setItem(VAULT_KEY, JSON.stringify(envelope))
    return { ok: true }
  } catch {
    return {
      ok: false,
      message:
        'Changes could not be saved: browser storage is full or blocked. Keep this tab open and export a backup.',
    }
  }
}

/**
 * Loads tokens without ever throwing: unreadable data is set aside (with a copy kept)
 * and reported through `notices` instead of taking the whole app down.
 * An encrypted vault is left untouched and comes back with no tokens; use `inspectVault`.
 */
export function loadVault(storage: StorageLike = window.localStorage): LoadVaultResult {
  let raw: string | null
  try {
    raw = storage.getItem(VAULT_KEY)
  } catch {
    return {
      tokens: [],
      notices: [
        'Browser storage is unavailable. Tokens can be used, but changes will not be saved.',
      ],
    }
  }
  if (raw === null) return { tokens: [], notices: [] }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    keepRejectedCopy(storage, raw)
    return {
      tokens: [],
      notices: [
        'Saved data was corrupted and could not be read. A raw copy is kept in this browser under a "totps.rejected…" key.',
      ],
    }
  }

  // The first version of the app stored a bare array.
  if (Array.isArray(data)) return collectTokens(data, storage)
  if (isEncryptedVault(data)) return { tokens: [], notices: [] }
  if (isRecord(data) && data.version === VAULT_VERSION && Array.isArray(data.tokens)) {
    return collectTokens(data.tokens, storage)
  }

  keepRejectedCopy(storage, data)
  return {
    tokens: [],
    notices: [
      'Saved data had an unrecognized format and was ignored. A copy is kept in this browser under a "totps.rejected…" key.',
    ],
  }
}

export function saveVault(
  tokens: Token[],
  storage: StorageLike = window.localStorage
): SaveVaultResult {
  try {
    storage.setItem(VAULT_KEY, JSON.stringify({ version: VAULT_VERSION, tokens }))
    return { ok: true }
  } catch {
    return {
      ok: false,
      message:
        'Changes could not be saved: browser storage is full or blocked. Keep this tab open and export a backup.',
    }
  }
}
