import { CODE_UNAVAILABLE } from './constants'

/** Splits a code into groups of three for display, the way most authenticators do. */
export function formatCode(code: string): string {
  if (code === CODE_UNAVAILABLE || code.length <= 4) return code
  return code.replace(/(.{3})(?=.)/g, '$1 ')
}

/** `2024-05-31` in local time, used for backup file names. */
export function toDateInput(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
