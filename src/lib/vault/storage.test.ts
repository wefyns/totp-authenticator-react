import { describe, expect, it, vi } from 'vitest'
import { createToken } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import { loadVault, REJECTED_KEY_PREFIX, saveVault, VAULT_KEY, type StorageLike } from './storage'

/** An in-memory Storage with the same failure modes as the real one. */
function createStorage(initial: Record<string, string> = {}): {
  storage: StorageLike
  data: Map<string, string>
  state: { failWrites: boolean }
} {
  const data = new Map(Object.entries(initial))
  const state = { failWrites: false }
  const storage: StorageLike = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      if (state.failWrites) throw new DOMException('QuotaExceededError')
      data.set(key, String(value))
    },
    removeItem: key => {
      data.delete(key)
    },
    key: index => [...data.keys()][index] ?? null,
    get length() {
      return data.size
    },
  }
  return { storage, data, state }
}

const build = (label: string, secret = 'JBSWY3DPEHPK3PXP'): Token => {
  const result = createToken({ type: 'totp', label, secret })
  if (!result.ok) throw new Error(result.message)
  return result.token
}

const legacyRecord = (label: string, secret = 'JBSWY3DPEHPK3PXP'): string =>
  JSON.stringify({ id: label, label, secret, uri: '', currentOTP: '000000', type: 'totp' })

const rejectedCopies = (data: Map<string, string>): [string, string][] =>
  [...data.entries()].filter(([key]) => key.startsWith(REJECTED_KEY_PREFIX))

describe('loadVault', () => {
  it('starts empty when nothing was saved', () => {
    expect(loadVault(createStorage().storage)).toEqual({ tokens: [], notices: [] })
  })

  it('reads tokens saved by this app', () => {
    const tokens = [build('GitHub'), build('GitLab', 'JBSWY3DPEHPK3PXQ')]
    const { storage } = createStorage({ [VAULT_KEY]: JSON.stringify({ version: 2, tokens }) })
    expect(loadVault(storage)).toEqual({ tokens, notices: [] })
  })

  it('migrates the bare array written by the first version, keeping ids', () => {
    const { storage } = createStorage({
      [VAULT_KEY]: `[${legacyRecord('GitHub')}, ${legacyRecord('GitLab', 'JBSWY3DPEHPK3PXQ')}]`,
    })
    const { tokens, notices } = loadVault(storage)
    expect(tokens.map(token => [token.id, token.label, token.secret])).toEqual([
      ['GitHub', 'GitHub', 'JBSWY3DPEHPK3PXP'],
      ['GitLab', 'GitLab', 'JBSWY3DPEHPK3PXQ'],
    ])
    expect(notices).toEqual([])
  })

  it('migrates Steam records of the first version', () => {
    const steam = JSON.stringify({
      id: 's1',
      label: 'bob',
      secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==',
      type: 'steam',
    })
    const { storage } = createStorage({ [VAULT_KEY]: `[${steam}]` })
    expect(loadVault(storage).tokens[0]).toMatchObject({ id: 's1', type: 'steam', label: 'bob' })
  })

  it('skips damaged records, keeps a copy of them and says so', () => {
    const { storage, data } = createStorage({
      [VAULT_KEY]: `[${legacyRecord('GitHub')}, ${JSON.stringify({ foo: 'bar' })}, "junk"]`,
    })
    const { tokens, notices } = loadVault(storage)

    expect(tokens.map(token => token.label)).toEqual(['GitHub'])
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatch(/^2 tokens were too damaged to read/)
    expect(notices[0]).toMatch(/rest of your list is intact/)

    const copies = rejectedCopies(data)
    expect(copies).toHaveLength(1)
    expect(JSON.parse(copies[0]?.[1] ?? '')).toEqual([{ foo: 'bar' }, 'junk'])
  })

  it('uses the singular form for a single damaged record', () => {
    const { storage } = createStorage({ [VAULT_KEY]: `[${legacyRecord('GitHub')}, {"foo":1}]` })
    expect(loadVault(storage).notices[0]).toMatch(/^1 token was too damaged to read/)
  })

  it('recovers from corrupted JSON instead of crashing', () => {
    // This exact situation used to leave the app as a blank page, permanently.
    const raw = '[{"label": "GitHub", "secret": "JBS'
    const { storage, data } = createStorage({ [VAULT_KEY]: raw })
    const result = loadVault(storage)

    expect(result.tokens).toEqual([])
    expect(result.notices[0]).toMatch(/corrupted/)
    expect(rejectedCopies(data)).toHaveLength(1)
    expect(rejectedCopies(data)[0]?.[1]).toBe(raw)
  })

  it('sets aside data of an unrecognized format, such as a Steam maFile', () => {
    const maFile = JSON.stringify({ account_name: 'bob', shared_secret: 'aGVsbG8=' })
    const { storage, data } = createStorage({ [VAULT_KEY]: maFile })
    const result = loadVault(storage)

    expect(result.tokens).toEqual([])
    expect(result.notices[0]).toMatch(/unrecognized format/)
    expect(rejectedCopies(data)).toHaveLength(1)
    expect(rejectedCopies(data)[0]?.[1]).toBe(maFile)
  })

  it('never takes the app down for a record that cannot generate codes', () => {
    // One such record used to leave the app as a blank page, permanently.
    const { storage } = createStorage({
      [VAULT_KEY]: JSON.stringify({
        version: 2,
        tokens: [build('GitHub'), { ...build('Bad'), secret: 'abc!def' }],
      }),
    })
    const result = loadVault(storage)
    expect(result.tokens.map(token => token.label)).toEqual(['GitHub'])
    expect(result.notices).toHaveLength(1)
  })

  it('repairs duplicate ids', () => {
    const token = build('GitHub')
    const { storage } = createStorage({
      [VAULT_KEY]: JSON.stringify({ version: 2, tokens: [token, token] }),
    })
    const { tokens } = loadVault(storage)
    expect(tokens).toHaveLength(2)
    expect(new Set(tokens.map(current => current.id)).size).toBe(2)
  })

  it('keeps at most five copies of unreadable data', () => {
    const { storage, data } = createStorage()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      for (let round = 0; round < 8; round++) {
        vi.setSystemTime(new Date(1_700_000_000_000 + round * 1000))
        data.set(VAULT_KEY, 'not json')
        loadVault(storage)
      }
    } finally {
      vi.useRealTimers()
    }

    const copies = rejectedCopies(data).map(([key]) => key)
    expect(copies).toHaveLength(5)
    // The three oldest copies were dropped.
    expect(copies[0]).toContain(new Date(1_700_000_003_000).toISOString())
  })

  it('reports when storage cannot be read', () => {
    const { storage } = createStorage()
    const broken: StorageLike = {
      ...storage,
      getItem: () => {
        throw new DOMException('SecurityError')
      },
    }
    expect(loadVault(broken)).toMatchObject({
      tokens: [],
      notices: [expect.stringMatching(/unavailable/)],
    })
  })
})

describe('saveVault', () => {
  it('writes the current format', () => {
    const { storage, data } = createStorage({ [VAULT_KEY]: `[${legacyRecord('GitHub')}]` })
    const tokens = [build('GitHub'), build('GitLab', 'JBSWY3DPEHPK3PXQ')]
    expect(saveVault(tokens, storage)).toEqual({ ok: true })
    expect(JSON.parse(data.get(VAULT_KEY) ?? '')).toEqual({ version: 2, tokens })
  })

  it('reports a full or blocked storage instead of throwing', () => {
    const { storage, state } = createStorage()
    state.failWrites = true
    expect(saveVault([build('GitHub')], storage)).toMatchObject({ ok: false })
  })
})
