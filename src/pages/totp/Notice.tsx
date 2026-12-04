import clsx from 'clsx'
import type { ReactElement } from 'react'
import { Button } from 'src/common/button/Button'
import styles from './styles.module.css'

export interface NoticeProps {
  tone: 'info' | 'error'
  lines: string[]
  /** When given, the notice can be closed by the user. */
  onDismiss?: () => void
}

/** Inline message block, e.g. about damaged records that were skipped while loading. */
export function Notice({ tone, lines, onDismiss }: NoticeProps): ReactElement {
  return (
    <div
      className={clsx(styles.notice, tone === 'error' && styles.noticeError)}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <ul className={styles.noticeLines}>
        {lines.map(line => (
          <li key={line} className={styles.noticeText}>
            {line}
          </li>
        ))}
      </ul>
      {onDismiss && (
        <Button small variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      )}
    </div>
  )
}
