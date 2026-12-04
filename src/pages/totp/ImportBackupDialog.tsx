import type { ReactElement } from 'react'
import { Button, Dialog } from 'src/common'
import type { Token } from 'src/lib/totp/types'
import styles from './styles.module.css'

/** A backup file that was read successfully and waits for the user's decision. */
export interface PendingImport {
  filename: string
  /** Usable tokens from the file. */
  tokens: Token[]
  /** Records in the file that could not be read. */
  rejected: number
}

export interface ImportBackupDialogProps {
  pending: PendingImport | null
  /** Number of tokens currently in the list. */
  existingCount: number
  onAdd: () => void
  onReplace: () => void
  onCancel: () => void
}

/** "1 token", "2 records" */
function countLabel(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`
}

/**
 * Asks what to do with a backup. "Replace" removes every current token, so it is an
 * explicit choice and never happens just by picking a file.
 */
export function ImportBackupDialog({
  pending,
  existingCount,
  onAdd,
  onReplace,
  onCancel,
}: ImportBackupDialogProps): ReactElement {
  const count = pending?.tokens.length ?? 0

  return (
    <Dialog
      open={pending !== null}
      title="Import backup"
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onReplace}>
            Replace all
          </Button>
          <Button onClick={onAdd}>Add {count === 1 ? 'token' : `${count} tokens`}</Button>
        </>
      }
    >
      {pending && (
        <>
          <p className={styles.paragraph}>
            <strong>{pending.filename}</strong> contains{' '}
            {count === 1 ? 'one readable token' : `${count} readable tokens`}
            {pending.rejected > 0 && (
              <>
                , plus {countLabel(pending.rejected, 'record')} that could not be read and will be
                skipped
              </>
            )}
            .
          </p>
          <ul className={styles.options}>
            <li>
              <strong>Add</strong> keeps {yourTokens(existingCount)} and appends the new ones.
              Tokens that are already in the list are skipped.
            </li>
            <li>
              <strong>Replace all</strong> removes every current token and keeps only what is in the
              file. You can undo this right afterwards.
            </li>
          </ul>
        </>
      )}
    </Dialog>
  )
}

function yourTokens(count: number): string {
  if (count === 0) return 'your empty list'
  return count === 1 ? 'your current token' : `your ${count} current tokens`
}
