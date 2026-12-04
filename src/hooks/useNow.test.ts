import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNow } from './useNow'

const setVisibility = (state: DocumentVisibilityState): void => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}

const visibilityChanges = (): void => {
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.250Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    setVisibility('visible')
  })

  it('starts with the current time', () => {
    const { result } = renderHook(() => useNow())
    expect(result.current).toBe(Date.now())
  })

  it('changes right after every wall-clock second', () => {
    const { result } = renderHook(() => useNow())
    expect(result.current % 1000).toBe(250)

    // The first tick waits for the next second to begin; later ones land on it.
    act(() => {
      vi.advanceTimersByTime(770)
    })
    expect(result.current).toBe(Date.now())
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe(Date.now())
    expect(result.current % 1000).toBe(20)
  })

  it('stops while the tab is hidden and catches up at once when it is shown again', () => {
    // Hidden tabs throttle timers to about once a minute, which is exactly how codes go stale.
    const { result } = renderHook(() => useNow())
    const before = result.current

    setVisibility('hidden')
    visibilityChanges()
    act(() => {
      vi.advanceTimersByTime(10 * 60 * 1000)
    })
    expect(result.current).toBe(before)

    setVisibility('visible')
    visibilityChanges()
    expect(result.current).toBe(before + 10 * 60 * 1000)

    // Ticking resumes from there, again aligned with the second.
    act(() => {
      vi.advanceTimersByTime(769)
    })
    expect(result.current).toBe(before + 10 * 60 * 1000)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current).toBe(before + 10 * 60 * 1000 + 770)
  })

  it('re-synchronises when the window regains focus or is shown from the back-forward cache', () => {
    const { result } = renderHook(() => useNow())
    const before = result.current

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(result.current).toBe(before + 30_000)

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    act(() => {
      window.dispatchEvent(new Event('pageshow'))
    })
    expect(result.current).toBe(before + 35_000)
  })

  it('cleans up after itself', () => {
    const { unmount } = renderHook(() => useNow())
    expect(vi.getTimerCount()).toBe(1)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
