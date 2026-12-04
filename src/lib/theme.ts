/**
 * Everything this app stores starts with "totps" (see VAULT_KEY), so that it can be told
 * apart from what other pages on the same origin keep in storage.
 */
export const THEME_KEY = 'totps.theme'

/** Settings of the first version of the app, which kept them through redux-persist. */
const LEGACY_SETTINGS_KEY = 'persist:root'

/** null means "follow the system". */
export type ThemePreference = 'light' | 'dark'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Reads the saved choice without ever throwing: storage can be blocked entirely. */
export function readThemePreference(
  storage: Storage = window.localStorage
): ThemePreference | null {
  try {
    const value = storage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export function writeThemePreference(
  preference: ThemePreference,
  storage: Storage = window.localStorage
): void {
  try {
    storage.setItem(THEME_KEY, preference)
  } catch {
    // The theme still works for this session when storage is blocked.
  }
}

/**
 * Carries a dark theme over from the first version of the app and drops the rest of its
 * settings. "light" is deliberately not carried over: that version used it for everyone,
 * so following the system is the better guess for those users.
 */
export function migrateLegacyTheme(storage: Storage = window.localStorage): void {
  try {
    const raw = storage.getItem(LEGACY_SETTINGS_KEY)
    if (raw === null) return
    storage.removeItem(LEGACY_SETTINGS_KEY)

    if (readThemePreference(storage) !== null) return
    const data: unknown = JSON.parse(raw)
    const theme = isRecord(data) && isRecord(data.settings) ? data.settings.theme : undefined
    if (theme === 'dark') writeThemePreference('dark', storage)
  } catch {
    // Unreadable or blocked storage: there is nothing to carry over.
  }
}
