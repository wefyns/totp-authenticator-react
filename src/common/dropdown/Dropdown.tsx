import clsx from 'clsx'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { type DropdownApi, DropdownContext } from './DropdownContext'
import styles from './styles.module.css'

export interface DropdownProps {
  /** Accessible name of the menu, e.g. "Add token". */
  label: string
  icon: ReactNode
  /** Which edge of the menu lines up with the trigger. */
  align?: 'start' | 'end'
  /** A smaller trigger for rows that already have other controls. */
  compact?: boolean
  children: ReactNode
}

const ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]'
const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [tabindex]'

export function Dropdown({
  label,
  icon,
  align = 'start',
  compact = false,
  children,
}: DropdownProps): ReactElement {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const fileCallbackRef = useRef<((file: File) => void) | null>(null)
  // Set by keyboard opening; consumed right after the menu renders.
  const focusOnOpenRef = useRef<'first' | 'last' | null>(null)

  const closeAndFocusTrigger = useCallback((): void => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])

  const api = useMemo<DropdownApi>(
    () => ({
      // Items hand focus back to the trigger, unless their action moves it on (e.g. a dialog).
      close: closeAndFocusTrigger,
      pickFile: (accept, onFile) => {
        const input = fileInputRef.current
        if (!input) return
        fileCallbackRef.current = onFile
        input.accept = accept
        input.click()
      },
    }),
    [closeAndFocusTrigger]
  )

  // Focus the first (or last) item when the menu was opened with the keyboard.
  useLayoutEffect(() => {
    if (!open) return
    const where = focusOnOpenRef.current
    if (!where) return
    focusOnOpenRef.current = null
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [])
    const target = where === 'first' ? items[0] : items[items.length - 1]
    target?.focus()
  }, [open])

  // A press anywhere else closes the menu. The listener only lives while it is open.
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (target instanceof Node && rootRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  // Leaving the menu with Tab (or Shift+Tab past the trigger) closes it.
  const handleBlur = (event: FocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget
    if (next instanceof Node && rootRef.current?.contains(next)) return
    setOpen(false)
  }

  // Pressing the menu's padding must not steal focus from the item that has it.
  const handleMenuMouseDown = (event: MouseEvent<HTMLElement>): void => {
    const target = event.target
    if (target instanceof Element && !target.closest(INTERACTIVE_SELECTOR)) {
      event.preventDefault()
    }
  }

  /**
   * Keyboard control of the trigger and of the open menu. The handler sits on the root
   * because focus can be on either: opening by click leaves it on the trigger, from where
   * Escape and the arrow keys must work as well.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!open) {
      if (event.target !== triggerRef.current) return
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      focusOnOpenRef.current = event.key === 'ArrowDown' ? 'first' : 'last'
      setOpen(true)
      return
    }

    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [])
    const currentIndex = items.findIndex(item => item === document.activeElement)
    let target: HTMLElement | undefined

    switch (event.key) {
      case 'ArrowDown':
        target = items[(currentIndex + 1) % items.length]
        break
      case 'ArrowUp':
        // From the trigger, "up" enters the menu at its end.
        target =
          currentIndex < 0
            ? items[items.length - 1]
            : items[(currentIndex - 1 + items.length) % items.length]
        break
      case 'Home':
        target = items[0]
        break
      case 'End':
        target = items[items.length - 1]
        break
      case 'Escape':
        event.preventDefault()
        closeAndFocusTrigger()
        return
      default:
        return
    }

    event.preventDefault()
    target?.focus()
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    const onFile = fileCallbackRef.current
    fileCallbackRef.current = null
    // Allow picking the same file again later.
    event.target.value = ''
    if (file) onFile?.(file)
  }

  return (
    <div ref={rootRef} className={styles.root} onBlur={handleBlur} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={clsx(styles.trigger, compact && styles.triggerCompact)}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(current => !current)}
      >
        {icon}
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          className={clsx(styles.menu, align === 'end' && styles.alignEnd)}
          onMouseDown={handleMenuMouseDown}
        >
          <DropdownContext.Provider value={api}>{children}</DropdownContext.Provider>
        </div>
      )}
      {/* Lives outside the menu so that it survives the menu closing. */}
      <input
        ref={fileInputRef}
        type="file"
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChange}
      />
    </div>
  )
}
