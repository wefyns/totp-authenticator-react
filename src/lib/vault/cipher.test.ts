import { describe, expect, it } from 'vitest'
import { token } from 'src/test/tokens'
import { decryptTokens, encryptTokens } from './cipher'
import { inspectVault, VAULT_KEY, type StorageLike } from './storage'

const github = token({ type: 'totp', label: 'GitHub', secret: 'JBSWY3DPEHPK3PXP' })

function memory(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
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
}

describe('vault cipher', () => {
  it('round-trips tokens and does not store the secret as plain text', async () => {
    const envelope = await encryptTokens([github], 'correct horse', 1_000)
    expect(JSON.stringify(envelope)).not.toContain(github.secret)

    const opened = await decryptTokens(envelope, 'correct horse')
    expect(opened).toEqual({ ok: true, tokens: [github] })
  })

  it('rejects a wrong passphrase without changing the stored blob', async () => {
    const storage = memory()
    const envelope = await encryptTokens([github], 'correct horse', 1_000)
    storage.setItem(VAULT_KEY, JSON.stringify(envelope))
    const before = storage.getItem(VAULT_KEY)

    expect(await decryptTokens(envelope, 'nope')).toEqual({ ok: false, reason: 'rejected' })
    expect(storage.getItem(VAULT_KEY)).toBe(before)
    expect(inspectVault(storage)).toMatchObject({ kind: 'locked' })
  })
})
