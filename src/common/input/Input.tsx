import clsx from 'clsx'
import {
  useId,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactElement,
} from 'react'
import { EyeOffIcon, EyeOnIcon } from 'src/assets/icons'
import styles from './styles.module.css'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'id'> {
  label: string
  id?: string
  error?: string
  hint?: string
  onChange?: (value: string, event: ChangeEvent<HTMLInputElement>) => void
}

export function Input({
  label,
  id,
  error,
  hint,
  type = 'text',
  className,
  onChange,
  ...props
}: InputProps): ReactElement {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const noteId = `${inputId}-note`
  const [revealed, setRevealed] = useState(false)
  const isSecret = type === 'password'
  const note = error ?? hint

  return (
    <div className={clsx(styles.field, className)}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={styles.wrapper}>
        <input
          id={inputId}
          className={clsx(styles.input, error && styles.invalid)}
          type={isSecret && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          onChange={event => onChange?.(event.target.value, event)}
          {...props}
        />
        {isSecret && (
          <button
            type="button"
            className={styles.toggle}
            aria-label={revealed ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={revealed}
            onClick={() => setRevealed(current => !current)}
          >
            {revealed ? <EyeOffIcon /> : <EyeOnIcon />}
          </button>
        )}
      </div>
      {note && (
        <p id={noteId} className={error ? styles.error : styles.hint}>
          {note}
        </p>
      )}
    </div>
  )
}
