import { useCallback, useEffect, useState } from 'react'
import { readThemePreference, writeThemePreference, type ThemePreference } from 'src/lib/theme'

export type { ThemePreference } from 'src/lib/theme'

export interface ThemeState {
  isDark: boolean
  /** Switches between light and dark and remembers the choice. */
  toggle: () => void
}

const PAGE_COLOR = { dark: '#0e1116', light: '#f4f5f7' } as const

/**
 * Dark by default. The menu can switch to light.
 * Colors change only when <html> gets a color-scheme that matches data-theme.
 */
export function useTheme(): ThemeState {
  const [preference, setPreference] = useState<ThemePreference>(
    () => readThemePreference() ?? 'dark'
  )

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preference)
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', preference)
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', PAGE_COLOR[preference])
  }, [preference])

  const toggle = useCallback((): void => {
    const next: ThemePreference = preference === 'dark' ? 'light' : 'dark'
    writeThemePreference(next)
    setPreference(next)
  }, [preference])

  return { isDark: preference === 'dark', toggle }
}
