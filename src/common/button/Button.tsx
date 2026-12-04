import clsx from 'clsx'
import type { ButtonHTMLAttributes, ReactElement } from 'react'
import styles from './styles.module.css'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  small?: boolean
}

/** Text button. `disabled` is the native attribute: it blocks clicks and keyboard activation. */
export function Button({
  variant = 'primary',
  small = false,
  type = 'button',
  className,
  ...props
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={clsx(styles.button, styles[variant], small && styles.small, className)}
      {...props}
    />
  )
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name: shown as a tooltip and read to screen readers. */
  label: string
  /** `accent` is the round brand button; `quiet` blends into the row it sits in. */
  variant?: 'accent' | 'quiet'
}

export function IconButton({
  label,
  variant = 'accent',
  type = 'button',
  className,
  ...props
}: IconButtonProps): ReactElement {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={clsx(styles.iconButton, styles[variant], className)}
      {...props}
    />
  )
}
