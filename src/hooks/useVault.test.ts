import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MergeResult } from 'src/lib/vault/transfer'
import { VAULT_KEY } from 'src/lib/vault/storage'
import type { Token } from 'src/lib/totp/types'
import { RFC_SECRET, token } from 'src/test/tokens'
import { useVault } from './useVault'

// Same parameters, different keys: tokens count as the same only when they generate the same codes.
const github = token({ type: 'totp', label: 'GitHub', secret: RFC_SECRET })
const gitlab = token({ type: 'totp', label: 'GitLab', secret: 'JBSWY3DPEHPK3PXP' })
const bitbucket = token({
  type: 'totp',
  label: 'Bitbucket',
  secret: 'KRUGS4ZANFZSAYJAONSWY3DPEHPK3PXP',
})

type Stored = { version: number; tokens: Token[] }

const stored = (): Stored => JSON.parse(window.localStorage.getItem(VAULT_KEY) ?? 'null')
const storedLabels = (): string[] => stored().tokens.map(current => current.label)

describe('useVault', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('reads what an earlier version saved, without rewriting it', () => {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify([github]))
    const raw = window.localStorage.getItem(VAULT_KEY)

    const { result } = renderHook(() => useVault())

    expect(result.current.tokens).toEqual([github])
    expect(result.current.saveError).toBeNull()
    expect(window.localStorage.getItem(VAULT_KEY)).toBe(raw)
  })

  it('saves every change the moment it is made', () => {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify([github, gitlab, bitbucket]))
    const { result } = renderHook(() => useVault())

    act(() => result.current.add(token({ type: 'steam', label: 'bob', secret: 'aGVsbG8=' })))
    expect(stored()).toEqual({ version: 2, tokens: result.current.tokens })

    act(() => result.current.update({ ...gitlab, label: 'GitLab Inc.' }))
    expect(storedLabels()).toEqual(['GitHub', 'GitLab Inc.', 'Bitbucket', 'bob'])

    act(() => result.current.move(0, 2))
    expect(storedLabels()).toEqual(['GitLab Inc.', 'Bitbucket', 'GitHub', 'bob'])

    act(() => result.current.remove(bitbucket.id))
    expect(storedLabels()).toEqual(['GitLab Inc.', 'GitHub', 'bob'])

    act(() => result.current.insertAt(bitbucket, 1))
    expect(storedLabels()).toEqual(['GitLab Inc.', 'Bitbucket', 'GitHub', 'bob'])

    act(() => result.current.replaceAll([gitlab]))
    expect(storedLabels()).toEqual(['GitLab'])
  })

  it('is safe to call twice in a row within one event', () => {
    // React state only arrives at the next render, so a second change must still build
    // on the first one rather than on what was rendered before.
    const { result } = renderHook(() => useVault())

    act(() => {
      result.current.add(github)
      result.current.add(gitlab)
    })

    expect(result.current.tokens).toHaveLength(2)
    expect(storedLabels()).toEqual(['GitHub', 'GitLab'])
  })

  it('ignores an impossible move', () => {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify([github, gitlab]))
    const { result } = renderHook(() => useVault())

    act(() => result.current.move(5, 0))

    expect(storedLabels()).toEqual(['GitHub', 'GitLab'])
  })

  it('adds only tokens that are not in the list yet', () => {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify([github]))
    const { result } = renderHook(() => useVault())
    const outcome: { merge?: MergeResult } = {}

    act(() => {
      outcome.merge = result.current.addMany([gitlab, github])
    })

    expect(outcome.merge).toMatchObject({ added: 1, duplicates: 1 })
    expect(storedLabels()).toEqual(['GitHub', 'GitLab'])
  })

  it('reports when a change could not be saved, and recovers from it', () => {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify({ version: 2, tokens: [github] }))
    const { result } = renderHook(() => useVault())
    const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError')
    })

    act(() => result.current.add(gitlab))
    expect(result.current.saveError).toMatch(/could not be saved/)
    // The change itself is kept in memory, so nothing disappears while the tab stays open.
    expect(result.current.tokens).toHaveLength(2)
    expect(storedLabels()).toEqual(['GitHub'])

    failing.mockRestore()
    act(() => result.current.add(bitbucket))

    expect(result.current.saveError).toBeNull()
    expect(storedLabels()).toEqual(['GitHub', 'GitLab', 'Bitbucket'])
  })

  it('clears loading notes on request', () => {
    window.localStorage.setItem(VAULT_KEY, '[{"label": "GitHub", "secret": "JBS')
    const { result } = renderHook(() => useVault())
    expect(result.current.notices).toHaveLength(1)

    act(() => result.current.dismissNotices())

    expect(result.current.notices).toEqual([])
  })
})
