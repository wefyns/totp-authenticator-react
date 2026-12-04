import { useCallback, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { AlertContext, type AlertApi, type AlertOptions, type AlertType } from './AlertContext'
import { Toast, type ToastData } from './Toast'
import styles from './styles.module.css'

const DURATION_MS = 4000
/** Toasts with an action stay longer, so there is time to read and click. */
const DURATION_WITH_ACTION_MS = 8000

export function AlertProvider({ children }: { children: ReactNode }): ReactElement {
  const [toasts, setToasts] = useState<ToastData[]>([])
  const nextIdRef = useRef(0)

  const dismiss = useCallback((id: number): void => {
    setToasts(current => current.filter(toast => toast.id !== id))
  }, [])

  const show = useCallback((message: string, type: AlertType, options: AlertOptions): void => {
    nextIdRef.current += 1
    const toast: ToastData = {
      id: nextIdRef.current,
      message,
      type,
      duration: options.duration ?? (options.action ? DURATION_WITH_ACTION_MS : DURATION_MS),
      action: options.action,
    }
    // Repeating a message replaces the visible toast instead of stacking copies.
    setToasts(current => [...current.filter(item => item.message !== message), toast])
  }, [])

  const api = useMemo<AlertApi>(
    () => ({
      show: (message, type = 'info', options) => show(message, type, options ?? {}),
      success: (message, options) => show(message, 'success', options ?? {}),
      error: (message, options) => show(message, 'error', options ?? {}),
      info: (message, options) => show(message, 'info', options ?? {}),
    }),
    [show]
  )

  return (
    <AlertContext.Provider value={api}>
      {children}
      <div className={styles.region} aria-live="polite">
        {toasts.map(toast => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </AlertContext.Provider>
  )
}
