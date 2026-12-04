import { createContext, useContext } from 'react'

export type AlertType = 'success' | 'error' | 'info'

export interface AlertAction {
  label: string
  onClick: () => void
}

export interface AlertOptions {
  /** Time before the toast disappears by itself. */
  duration?: number
  /** A single button, e.g. "Undo". */
  action?: AlertAction
}

export interface AlertApi {
  show: (message: string, type?: AlertType, options?: AlertOptions) => void
  success: (message: string, options?: AlertOptions) => void
  error: (message: string, options?: AlertOptions) => void
  info: (message: string, options?: AlertOptions) => void
}

export const AlertContext = createContext<AlertApi | null>(null)

export function useAlert(): AlertApi {
  const alert = useContext(AlertContext)
  if (!alert) throw new Error('useAlert must be used inside <AlertProvider>.')
  return alert
}
