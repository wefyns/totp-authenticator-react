import clsx from 'clsx'
import { useId, type ChangeEvent, type ReactElement, type SelectHTMLAttributes } from 'react'
import styles from './styles.module.css'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectFieldProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'id'
> {
  label: string
  id?: string
  options: readonly SelectOption[]
  error?: string
  onChange?: (value: string, event: ChangeEvent<HTMLSelectElement>) => void
}

/** Styled native <select>: accessible and keyboard-friendly without extra code. */
export function SelectField({
  label,
  id,
  options,
  error,
  className,
  onChange,
  ...props
}: SelectFieldProps): ReactElement {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const errorId = `${selectId}-error`

  return (
    <div className={clsx(styles.field, className)}>
      <label className={styles.label} htmlFor={selectId}>
        {label}
      </label>
      <div className={styles.wrapper}>
        <select
          id={selectId}
          className={clsx(styles.input, styles.select, error && styles.invalid)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={event => onChange?.(event.target.value, event)}
          {...props}
        >
          {options.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className={styles.chevron} aria-hidden="true">
          ▾
        </span>
      </div>
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  )
}
