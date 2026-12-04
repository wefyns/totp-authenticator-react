import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLOCK_SKEW_LIMIT_MS, readClockSkew } from './clock'

describe('readClockSkew', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns how far the device is behind the server Date header', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ headers: { get: () => 'Thu, 01 Jan 1970 00:02:00 GMT' } })
    )
    await expect(readClockSkew(60_000)).resolves.toBe(60_000)
  })

  it('returns null when the request fails, so codes can still be computed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(readClockSkew()).resolves.toBeNull()
  })

  it('treats a minute of drift as the warning threshold', () => {
    expect(CLOCK_SKEW_LIMIT_MS).toBe(60_000)
  })
})
