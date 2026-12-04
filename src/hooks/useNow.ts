import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

const TICK_DELAY_MS = 20

/**
 * Current time, updated right after every wall-clock second while the tab is visible.
 *
 * Timers in hidden tabs are throttled to roughly once a minute, so the moment a step
 * boundary is missed is exactly when a code would go stale. The clock is therefore
 * frozen while hidden and re-synchronised synchronously when the user comes back,
 * which makes components recompute their codes before the page is painted again.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let timer: number | undefined

    // Align ticks with the clock so the countdown and the codes change on the second.
    const scheduleTick = (): void => {
      timer = window.setTimeout(
        () => {
          setNow(Date.now())
          scheduleTick()
        },
        1000 - (Date.now() % 1000) + TICK_DELAY_MS
      )
    }
    const stop = (): void => {
      window.clearTimeout(timer)
      timer = undefined
    }
    const resync = (): void => setNow(Date.now())

    const handleVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible') {
        stop()
        return
      }
      stop()
      flushSync(resync)
      scheduleTick()
    }

    scheduleTick()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', resync)
    window.addEventListener('pageshow', resync)

    return () => {
      stop()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', resync)
      window.removeEventListener('pageshow', resync)
    }
  }, [])

  return now
}
