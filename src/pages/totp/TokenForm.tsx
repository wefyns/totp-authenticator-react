import { useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react'
import { Button, Input, SelectField } from 'src/common'
import {
  DEFAULT_ALGORITHM,
  DEFAULT_COUNTER,
  DEFAULT_DIGITS,
  DEFAULT_PERIOD,
} from 'src/lib/totp/constants'
import { type TokenField, type TokenInput, type TokenValidation } from 'src/lib/totp/token'
import type { OtpAlgorithm, TokenType } from 'src/lib/totp/types'
import styles from './styles.module.css'

export interface TokenFormProps {
  /** Prefilled values: a draft from a QR code, or an existing token to edit. */
  initial?: TokenInput
  submitLabel?: string
  /** Validates and stores the token. Returning a failed validation keeps the form open. */
  onSave: (input: TokenInput) => TokenValidation
  onCancel: () => void
}

type Errors = Partial<Record<TokenField, string>>

type Field = 'type' | 'issuer' | 'label' | 'secret' | 'algorithm' | 'digits' | 'period' | 'counter'

interface Fields {
  type: TokenType
  issuer: string
  label: string
  secret: string
  algorithm: OtpAlgorithm
  digits: string
  period: string
  counter: string
}

const TYPE_OPTIONS = [
  { value: 'totp', label: 'Time-based (TOTP)' },
  { value: 'hotp', label: 'Counter-based (HOTP)' },
  { value: 'steam', label: 'Steam Guard' },
]

const ALGORITHM_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'SHA1', label: 'SHA-1' },
  { value: 'SHA256', label: 'SHA-256' },
  { value: 'SHA512', label: 'SHA-512' },
]

const COMMON_DIGITS = ['6', '7', '8']

/** Which control to focus for each validation error. */
const CONTROL_FOR: Record<TokenField, Field> = {
  form: 'label',
  secret: 'secret',
  algorithm: 'algorithm',
  digits: 'digits',
  period: 'period',
  counter: 'counter',
}

const toFields = (initial?: TokenInput): Fields => ({
  type: initial?.type ?? 'totp',
  issuer: initial?.issuer ?? '',
  label: initial?.label ?? '',
  secret: initial?.secret ?? '',
  algorithm: initial?.algorithm ?? DEFAULT_ALGORITHM,
  digits: String(initial?.digits ?? DEFAULT_DIGITS),
  period: String(initial?.period ?? DEFAULT_PERIOD),
  counter: String(initial?.counter ?? DEFAULT_COUNTER),
})

/** Empty number fields fall back to the default. */
const optionalNumber = (value: string): number | undefined => {
  const text = value.trim()
  return text === '' ? undefined : Number(text)
}

/** Only the settings that matter for the chosen type are passed on. */
const toInput = (fields: Fields): TokenInput => {
  const common = {
    type: fields.type,
    label: fields.label,
    issuer: fields.issuer,
    secret: fields.secret,
  }
  switch (fields.type) {
    case 'steam':
      return common
    case 'hotp':
      return {
        ...common,
        algorithm: fields.algorithm,
        digits: optionalNumber(fields.digits),
        counter: optionalNumber(fields.counter),
      }
    case 'totp':
      return {
        ...common,
        algorithm: fields.algorithm,
        digits: optionalNumber(fields.digits),
        period: optionalNumber(fields.period),
      }
  }
}

const SECRET_HINTS: Record<TokenType, string> = {
  totp: 'Base32 or hex. Spaces, dashes and lower case are fine.',
  hotp: 'Base32 or hex. Spaces, dashes and lower case are fine.',
  steam: 'The Steam Guard shared secret (base64), as found in a maFile.',
}

/** Add/edit form. Everything is validated on submit; the first problem gets focus. */
export function TokenForm({
  initial,
  submitLabel = 'Save',
  onSave,
  onCancel,
}: TokenFormProps): ReactElement {
  const [fields, setFields] = useState<Fields>(() => toFields(initial))
  const [errors, setErrors] = useState<Errors>({})

  const set =
    (field: Field) =>
    (value: string, _event: ChangeEvent<HTMLElement>): void => {
      setFields(current => ({ ...current, [field]: value }))
      // "Enter an account name or an issuer" belongs to two fields at once.
      const clearsFormError = field === 'label' || field === 'issuer'
      setErrors(current => ({
        ...current,
        [field]: undefined,
        ...(clearsFormError ? { form: undefined } : {}),
      }))
    }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const result = onSave(toInput(fields))
    if (result.ok) return

    setErrors({ [result.field]: result.message })
    const control = event.currentTarget.elements.namedItem(CONTROL_FOR[result.field])
    if (control instanceof HTMLElement) control.focus()
  }

  const hasAdvancedError = (['algorithm', 'digits', 'period', 'counter'] as const).some(
    field => errors[field]
  )
  // Keep an unusual imported value (e.g. 9 digits) selectable instead of silently showing 6.
  const digitOptions = COMMON_DIGITS.includes(fields.digits)
    ? COMMON_DIGITS
    : [fields.digits, ...COMMON_DIGITS]

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <Input
        label="Issuer"
        name="issuer"
        value={fields.issuer}
        onChange={set('issuer')}
        placeholder="GitHub"
        autoComplete="off"
        maxLength={120}
      />
      <Input
        label="Account"
        name="label"
        value={fields.label}
        onChange={set('label')}
        placeholder="alice@example.com"
        hint="The account name, or anything that identifies this token."
        autoComplete="off"
        maxLength={120}
        error={errors.form}
      />
      <Input
        label="Secret key"
        name="secret"
        value={fields.secret}
        onChange={set('secret')}
        hint={SECRET_HINTS[fields.type]}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        error={errors.secret}
      />
      <SelectField
        label="Type"
        name="type"
        value={fields.type}
        onChange={set('type')}
        options={TYPE_OPTIONS}
      />

      {fields.type !== 'steam' && (
        <details className={styles.advanced} open={hasAdvancedError ? true : undefined}>
          <summary className={styles.summary}>Advanced settings</summary>
          <div className={styles.advancedGrid}>
            <SelectField
              label="Algorithm"
              name="algorithm"
              value={fields.algorithm}
              onChange={set('algorithm')}
              options={ALGORITHM_OPTIONS}
              error={errors.algorithm}
            />
            <SelectField
              label="Digits"
              name="digits"
              value={fields.digits}
              onChange={set('digits')}
              options={digitOptions.map(value => ({ value, label: value }))}
              error={errors.digits}
            />
            {fields.type === 'totp' ? (
              <Input
                label="Period (seconds)"
                name="period"
                inputMode="numeric"
                value={fields.period}
                onChange={set('period')}
                error={errors.period}
              />
            ) : (
              <Input
                label="Counter"
                name="counter"
                inputMode="numeric"
                value={fields.counter}
                onChange={set('counter')}
                hint="Codes are counted on from this number."
                error={errors.counter}
              />
            )}
          </div>
        </details>
      )}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  )
}
