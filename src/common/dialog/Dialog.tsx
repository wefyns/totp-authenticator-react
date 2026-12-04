import {
  useEffect,
  useId,
  useRef,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { CloseIcon } from 'src/assets/icons'
import { IconButton } from 'src/common/button/Button'
import styles from './styles.module.css'

export interface DialogProps {
  open: boolean
  title: ReactNode
  onClose: () => void
  /** Content is mounted only while the dialog is open, so any form state starts fresh. */
  children: ReactNode
  footer?: ReactNode
}

/**
 * Modal dialog on top of the native <dialog> element, which provides the focus trap,
 * Escape handling, focus restoration and the inert backdrop for free.
 */
export function Dialog({ open, title, onClose, children, footer }: DialogProps): ReactElement {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  // Escape triggers the browser's "cancel" event; route it through onClose as well.
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>): void => {
    event.preventDefault()
    onClose()
  }

  // The dialog element itself is only hit when the backdrop is clicked.
  const handleBackdropClick = (event: SyntheticEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      {open && (
        <>
          <header className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <IconButton label="Close" variant="quiet" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </header>
          <div className={styles.body}>{children}</div>
          {footer && <footer className={styles.footer}>{footer}</footer>}
        </>
      )}
    </dialog>
  )
}
