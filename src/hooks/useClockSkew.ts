import { useEffect, useState } from 'react'
import { CLOCK_SKEW_LIMIT_MS, readClockSkew } from 'src/lib/clock'

const WARNING =
  'The clock on this device looks more than a minute off, so codes may be rejected. Check the date and time in the system settings.'

/** Warns when the device clock disagrees with the page's own server. Never blocks the codes. */
export function useClockSkew(): string | null {
  const [warning, setWarning] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void readClockSkew().then(skew => {
      if (!cancelled && skew !== null && Math.abs(skew) > CLOCK_SKEW_LIMIT_MS) setWarning(WARNING)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return warning
}
