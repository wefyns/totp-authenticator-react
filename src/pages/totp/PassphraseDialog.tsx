import { useState, type FormEvent, type ReactElement } from 'react'
import { Button, Dialog, Input } from 'src/common'
import styles from './styles.module.css'

const MINIMUM_LENGTH = 8

export interface PassphraseDialogProps {
  open: boolean
  onClose: () => void
  onSubmit: (password: string) => Promise<boolean> | boolean
}

/**
 * Turns on the optional passphrase. Forgetting it means the only way back is erasing the
 * vault, which the copy under the field says before the user confirms.
 */
export function PassphraseDialog({ open, onClose, onSubmit }: PassphraseDialogProps): ReactElement {
  return (
    <Dialog open={open} title="Protect with a passphrase" onClose={onClose}>
      {open && <PassphraseForm onSubmit={onSubmit} onClose={onClose} />}
    </Dialog>
  )
}

function PassphraseForm({
  onSubmit,
  onClose,
}: Pick<PassphraseDialogProps, 'onSubmit' | 'onClose'>): ReactElement {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (password.length < MINIMUM_LENGTH) {
      setError(`Use at least ${MINIMUM_LENGTH} characters.`)
      return
    }
    if (password !== confirm) {
      setError('The two entries do not match.')
      return
    }
    setBusy(true)
    void Promise.resolve(onSubmit(password)).then(ok => {
      setBusy(false)
      if (ok) onClose()
      else setError('The passphrase could not be saved.')
    })
  }

  return (
    <form className={styles.stack} onSubmit={submit}>
      <p className={styles.paragraph}>
        The list is encrypted in this browser. There is no recovery: a forgotten passphrase can only
        be cleared by erasing the saved tokens. The exported backup stays plain text, and it says so
        when you export.
      </p>
      <Input
        label="Passphrase"
        name="passphrase"
        type="password"
        value={password}
        onChange={value => setPassword(value)}
        autoComplete="new-password"
        error={error ?? undefined}
      />
      <Input
        label="Repeat passphrase"
        name="confirm"
        type="password"
        value={confirm}
        onChange={value => setConfirm(value)}
        autoComplete="new-password"
      />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          Protect
        </Button>
      </div>
    </form>
  )
}
