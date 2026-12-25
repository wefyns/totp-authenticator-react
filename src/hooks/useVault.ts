import { useCallback, useEffect, useRef, useState } from 'react'
import { decryptTokens, encryptTokens } from 'src/lib/vault/cipher'
import { inspectVault, saveEnvelope, saveVault } from 'src/lib/vault/storage'
import { mergeTokens, type MergeResult } from 'src/lib/vault/transfer'
import type { Token } from 'src/lib/totp/types'

/** How long the tab must stay hidden before a passphrase-protected list locks itself. */
export const LOCK_AFTER_HIDDEN_MS = 5 * 60 * 1000

export interface VaultState {
  tokens: Token[]
  /** Notes from loading, e.g. about damaged records that were skipped. */
  notices: string[]
  saveError: string | null
  /** A passphrase is set and the secrets are not in memory. */
  locked: boolean
  hasPassword: boolean
}

export interface Vault extends VaultState {
  dismissNotices: () => void
  add: (token: Token) => void
  /** Adds tokens that are not in the list yet. */
  addMany: (incoming: Token[]) => MergeResult
  update: (token: Token) => void
  /** Changes the token as it is now, for results that arrive after an async wait. */
  change: (id: string, apply: (token: Token) => Token) => void
  remove: (id: string) => void
  /** Puts a token back, e.g. after an undo. */
  insertAt: (token: Token, index: number) => void
  move: (from: number, to: number) => void
  replaceAll: (tokens: Token[]) => void
  /** Encrypts the current list. The passphrase stays in memory until `lock`. */
  enablePassword: (password: string) => Promise<boolean>
  /** Writes the list back as plain text. Only works while unlocked. */
  disablePassword: () => boolean
  /** False when the passphrase does not open the stored list. Storage is not touched. */
  unlock: (password: string) => Promise<boolean>
  lock: () => void
}

function initialState(): VaultState {
  const stored = inspectVault()
  if (stored.kind === 'locked') {
    return { tokens: [], notices: [], saveError: null, locked: true, hasPassword: true }
  }
  return { ...stored.result, saveError: null, locked: false, hasPassword: false }
}

/**
 * The token list: the single source of truth for what is shown and what is saved.
 *
 * Tokens are loaded once, before the first render, and every change is written to
 * storage right away. Saving never throws; a failure is reported through `saveError`.
 * With a passphrase, the write is encrypted and the passphrase is kept only in memory.
 */
export function useVault(): Vault {
  const [state, setState] = useState<VaultState>(initialState)
  const tokensRef = useRef(state.tokens)
  const passwordRef = useRef<string | null>(null)
  const generation = useRef(0)
  const lockedRef = useRef(state.locked)

  const persist = useCallback((tokens: Token[]): void => {
    tokensRef.current = tokens
    const password = passwordRef.current
    if (!password) {
      const result = saveVault(tokens)
      setState(current => ({
        ...current,
        tokens,
        locked: false,
        saveError: result.ok ? null : result.message,
      }))
      return
    }

    const write = ++generation.current
    setState(current => ({ ...current, tokens, locked: false, hasPassword: true }))
    void encryptTokens(tokens, password).then(envelope => {
      if (write !== generation.current) return
      const result = saveEnvelope(envelope)
      setState(current => ({ ...current, saveError: result.ok ? null : result.message }))
    })
  }, [])

  const commit = useCallback(
    (update: (tokens: Token[]) => Token[]): void => {
      // Locked means the passphrase is not in memory, so a commit must not overwrite the blob.
      if (lockedRef.current && passwordRef.current === null) return
      persist(update(tokensRef.current))
    },
    [persist]
  )

  const add = useCallback(
    (token: Token): void => {
      commit(tokens => [...tokens, token])
    },
    [commit]
  )

  const addMany = useCallback(
    (incoming: Token[]): MergeResult => {
      const merge = mergeTokens(tokensRef.current, incoming)
      if (merge.added > 0) commit(() => merge.tokens)
      return merge
    },
    [commit]
  )

  const update = useCallback(
    (token: Token): void => {
      commit(tokens => tokens.map(current => (current.id === token.id ? token : current)))
    },
    [commit]
  )

  const change = useCallback(
    (id: string, apply: (token: Token) => Token): void => {
      commit(tokens => tokens.map(current => (current.id === id ? apply(current) : current)))
    },
    [commit]
  )

  const remove = useCallback(
    (id: string): void => {
      commit(tokens => tokens.filter(token => token.id !== id))
    },
    [commit]
  )

  const insertAt = useCallback(
    (token: Token, index: number): void => {
      commit(tokens => {
        const next = tokens.slice()
        next.splice(Math.max(0, Math.min(index, next.length)), 0, token)
        return next
      })
    },
    [commit]
  )

  const move = useCallback(
    (from: number, to: number): void => {
      commit(tokens => {
        const next = tokens.slice()
        const [moved] = next.splice(from, 1)
        if (!moved) return tokens
        next.splice(to, 0, moved)
        return next
      })
    },
    [commit]
  )

  const replaceAll = useCallback(
    (tokens: Token[]): void => {
      commit(() => tokens)
    },
    [commit]
  )

  const dismissNotices = useCallback((): void => {
    setState(current => ({ ...current, notices: [] }))
  }, [])

  const enablePassword = useCallback(async (password: string): Promise<boolean> => {
    if (lockedRef.current) return false
    lockedRef.current = false
    passwordRef.current = password
    const write = ++generation.current
    const envelope = await encryptTokens(tokensRef.current, password)
    if (write !== generation.current) return true
    const result = saveEnvelope(envelope)
    setState(current => ({
      ...current,
      hasPassword: true,
      locked: false,
      saveError: result.ok ? null : result.message,
    }))
    return result.ok
  }, [])

  const disablePassword = useCallback((): boolean => {
    if (passwordRef.current === null) return false
    lockedRef.current = false
    passwordRef.current = null
    generation.current += 1
    const result = saveVault(tokensRef.current)
    setState(current => ({
      ...current,
      hasPassword: false,
      locked: false,
      saveError: result.ok ? null : result.message,
    }))
    return result.ok
  }, [])

  const unlock = useCallback(async (password: string): Promise<boolean> => {
    const stored = inspectVault()
    if (stored.kind !== 'locked') return false
    const opened = await decryptTokens(stored.envelope, password)
    if (!opened.ok) return false
    passwordRef.current = password
    lockedRef.current = false
    tokensRef.current = opened.tokens
    setState(current => ({
      ...current,
      tokens: opened.tokens,
      locked: false,
      hasPassword: true,
      saveError: null,
    }))
    return true
  }, [])

  const lock = useCallback((): void => {
    if (!state.hasPassword && passwordRef.current === null) return
    passwordRef.current = null
    lockedRef.current = true
    tokensRef.current = []
    setState(current => ({ ...current, tokens: [], locked: true, hasPassword: true }))
  }, [state.hasPassword])

  useEffect(() => {
    if (!state.hasPassword || state.locked) return
    let timer = 0
    const onVisibility = (): void => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'hidden') {
        timer = window.setTimeout(() => lock(), LOCK_AFTER_HIDDEN_MS)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [state.hasPassword, state.locked, lock])

  return {
    ...state,
    dismissNotices,
    add,
    addMany,
    update,
    change,
    remove,
    insertAt,
    move,
    replaceAll,
    enablePassword,
    disablePassword,
    unlock,
    lock,
  }
}
