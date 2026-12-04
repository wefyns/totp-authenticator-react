import clsx from 'clsx'
import type { ButtonHTMLAttributes, ReactElement, ReactNode } from 'react'
import { CheckIcon } from 'src/assets/icons'
import { useDropdown } from './DropdownContext'
import styles from './styles.module.css'

/** `type` is always "button", so that a menu item can never submit a form. */
export interface DropdownItemProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  /** Called after a click or Enter/Space. The menu closes by itself. */
  onSelect: () => void
  icon?: ReactNode
  /** Styles the item as a destructive action. */
  danger?: boolean
}

export function DropdownItem({
  onSelect,
  icon,
  danger = false,
  className,
  children,
  ...props
}: DropdownItemProps): ReactElement {
  const { close } = useDropdown()
  return (
    <button
      type="button"
      role="menuitem"
      className={clsx(styles.item, danger && styles.danger, className)}
      onClick={() => {
        onSelect()
        close()
      }}
      {...props}
    >
      <span className={styles.icon}>{icon}</span>
      <span className={styles.label}>{children}</span>
    </button>
  )
}

export interface DropdownFileItemProps extends Omit<DropdownItemProps, 'onSelect'> {
  accept: string
  /** Called with the chosen file, or not at all when the picker is dismissed. */
  onFile: (file: File) => void
}

/** Menu item that opens a file picker. The menu closes before the picker opens. */
export function DropdownFileItem({
  accept,
  onFile,
  icon,
  danger = false,
  className,
  children,
  ...props
}: DropdownFileItemProps): ReactElement {
  const { close, pickFile } = useDropdown()
  return (
    <button
      type="button"
      role="menuitem"
      className={clsx(styles.item, danger && styles.danger, className)}
      onClick={() => {
        close()
        pickFile(accept, onFile)
      }}
      {...props}
    >
      <span className={styles.icon}>{icon}</span>
      <span className={styles.label}>{children}</span>
    </button>
  )
}

export interface DropdownCheckboxItemProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type'
> {
  checked: boolean
  /** Called after a click or Enter/Space. The menu closes by itself. */
  onToggle: () => void
}

export function DropdownCheckboxItem({
  checked,
  onToggle,
  className,
  children,
  ...props
}: DropdownCheckboxItemProps): ReactElement {
  const { close } = useDropdown()
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      className={clsx(styles.item, className)}
      onClick={() => {
        onToggle()
        close()
      }}
      {...props}
    >
      <span className={styles.icon}>
        <span className={clsx(styles.checkbox, checked && styles.checkboxChecked)}>
          {checked && <CheckIcon width={14} height={14} />}
        </span>
      </span>
      <span className={styles.label}>{children}</span>
    </button>
  )
}

export function DropdownSeparator(): ReactElement {
  return <div role="separator" className={styles.separator} />
}
