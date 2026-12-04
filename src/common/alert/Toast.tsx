import { useEffect, useState, type ReactElement } from 'react'
import { CloseIcon } from 'src/assets/icons'
import type { AlertType } from './AlertContext'
import styles from './styles.module.css'

export interface ToastData {
  id: number
  message: string
  type: AlertType
  /** Time before the toast disappears by itself. */
  duration: number
  action?: { label: string; onClick: () => void }
}

export interface ToastProps {
  toast: ToastData
  onDismiss: (id: number) => void
}

export function Toast({ toast, onDismiss }: ToastProps): ReactElement {
  const { action } = toast
  // The countdown pauses while the toast is being read or its button is being used.
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration)
    return () => window.clearTimeout(timer)
  }, [paused, toast.duration, toast.id, onDismiss])

  return (
    <div
      className={styles.toast}
      data-type={toast.type}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.message}>{toast.message}</span>
      {action && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            action.onClick()
            onDismiss(toast.id)
          }}
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        className={styles.close}
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
      >
        <CloseIcon width={16} height={16} />
      </button>
    </div>
  )
}
