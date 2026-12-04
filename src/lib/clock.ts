/** A TOTP step is 30 seconds, so a minute of drift is already two wrong codes. */
export const CLOCK_SKEW_LIMIT_MS = 60_000

/**
 * Difference between this device and the clock of the page's own origin, in milliseconds.
 * Positive means the device is behind. Null when the server did not say, or the request failed:
 * codes are still computed from the device clock.
 */
export async function readClockSkew(now = Date.now()): Promise<number | null> {
  const server = await readServerTime()
  if (server === null) return null
  return server - now
}

async function readServerTime(): Promise<number | null> {
  for (const method of ['HEAD', 'GET'] as const) {
    try {
      const response = await fetch(window.location.href, { method, cache: 'no-store' })
      const header = response.headers.get('Date')
      if (!header) continue
      const parsed = Date.parse(header)
      if (!Number.isNaN(parsed)) return parsed
    } catch {
      return null
    }
  }
  return null
}
