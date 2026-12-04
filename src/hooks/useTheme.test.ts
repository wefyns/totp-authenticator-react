import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { THEME_KEY, migrateLegacyTheme } from 'src/lib/theme'
import { useTheme } from './useTheme'

type SchemeListener = (event: { matches: boolean }) => void

/** Makes the system report the given scheme; returns a hook that reports later changes. */
function systemScheme(dark: boolean): (changed: { matches: boolean }) => void {
  const listeners: SchemeListener[] = []
  vi.stubGlobal(
    'matchMedia',
    vi.fn(
      (query: string): MediaQueryList =>
        ({
          matches: dark,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
            if (typeof listener === 'function') {
              listeners.push(listener as unknown as SchemeListener)
            }
          },
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as MediaQueryList
    )
  )
  return changed => listeners.forEach(listener => listener(changed))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('migrateLegacyTheme', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('carries a dark theme over from the first version and drops its other settings', () => {
    window.localStorage.setItem(
      'persist:root',
      JSON.stringify({ settings: { language: 'en', token: null, theme: 'dark' } })
    )

    migrateLegacyTheme()

    expect(window.localStorage.getItem('persist:root')).toBeNull()
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark')
  })

  it('does not carry "light" over, which that version used for everybody', () => {
    window.localStorage.setItem('persist:root', JSON.stringify({ settings: { theme: 'light' } }))

    migrateLegacyTheme()

    expect(window.localStorage.getItem('persist:root')).toBeNull()
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('never overrides a choice made in this version', () => {
    window.localStorage.setItem(THEME_KEY, 'light')
    window.localStorage.setItem('persist:root', JSON.stringify({ settings: { theme: 'dark' } }))

    migrateLegacyTheme()

    expect(window.localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('does nothing when there is nothing to migrate', () => {
    migrateLegacyTheme()
    expect(window.localStorage.length).toBe(0)
  })

  it('leaves damaged settings behind without failing', () => {
    window.localStorage.setItem('persist:root', 'not json')

    expect(() => migrateLegacyTheme()).not.toThrow()
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('does not fail when storage is blocked', () => {
    const blocked = {
      getItem: (): string | null => {
        throw new DOMException('SecurityError')
      },
    } as unknown as Storage

    expect(() => migrateLegacyTheme(blocked)).not.toThrow()
  })
})

describe('useTheme', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
  })

  it('starts dark even when the system is light, and the menu can switch to light', () => {
    systemScheme(false)
    const { result } = renderHook(() => useTheme())

    expect(result.current.isDark).toBe(true)
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    act(() => result.current.toggle())
    expect(result.current.isDark).toBe(false)
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('starts from the saved choice, whatever the system says', () => {
    window.localStorage.setItem(THEME_KEY, 'light')
    systemScheme(true)

    const { result } = renderHook(() => useTheme())

    expect(result.current.isDark).toBe(false)
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
  })

  it('stays dark when the system scheme changes and the user has not chosen', () => {
    const systemChanged = systemScheme(false)
    const { result } = renderHook(() => useTheme())
    expect(result.current.isDark).toBe(true)

    act(() => systemChanged({ matches: true }))
    expect(result.current.isDark).toBe(true)
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull()
  })
})
