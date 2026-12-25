import { useCallback, useMemo, type HTMLAttributes, type ReactElement } from 'react'
import {
  CopyIcon,
  DeleteIcon,
  EditIcon,
  GripIcon,
  MenuIcon,
  NextIcon,
  QrIcon,
  TradeIcon,
} from 'src/assets/icons'
import { CountdownRing, Dropdown, DropdownItem, DropdownSeparator, IconButton } from 'src/common'
import { CODE_UNAVAILABLE, LIMITS } from 'src/lib/totp/constants'
import { formatCode } from 'src/lib/totp/format'
import { generateCode, getStepMs } from 'src/lib/totp/generate'
import { tokenTitle } from 'src/lib/totp/token'
import type { SteamToken, Token } from 'src/lib/totp/types'
import styles from './styles.module.css'

/** Props handed out by the drag-and-drop list for the element that starts a drag. */
export type DragHandleProps = HTMLAttributes<HTMLElement>

export interface TotpItemProps {
  token: Token
  /** Current time from useNow(). */
  now: number
  dragHandleProps?: DragHandleProps
  onCopy: (token: Token, code: string) => void
  onEdit: (token: Token) => void
  onShowQr?: (token: Token) => void
  /** Steam tokens only; left out where Steam cannot be reached. */
  onShowTrades?: (token: SteamToken) => void
  /** Counter-based tokens only: moves on to the next code. */
  onNextCode: (token: Token) => void
  onRemoveRequest: (token: Token) => void
}

/** One row of the list: name, the current code, the countdown and the actions menu. */
export function TotpItem({
  token,
  now,
  dragHandleProps,
  onCopy,
  onEdit,
  onShowQr,
  onShowTrades,
  onNextCode,
  onRemoveRequest,
}: TotpItemProps): ReactElement {
  const { title, subtitle } = tokenTitle(token)
  const stepMs = getStepMs(token)
  // The code is derived from the step index, so a late or skipped tick can never show
  // a code from the previous step next to a countdown that has already moved on.
  const step = stepMs ? Math.floor(now / stepMs) : 0
  const code = useMemo(() => generateCode(token, step), [token, step])
  const remainingMs = stepMs ? stepMs - (now % stepMs) : 0
  const atCounterLimit = token.type === 'hotp' && token.counter >= LIMITS.maxCounter

  const copy = useCallback((): void => onCopy(token, code), [onCopy, token, code])
  const nextCode = useCallback((): void => onNextCode(token), [onNextCode, token])

  return (
    <div className={styles.item}>
      {dragHandleProps ? (
        // Keyboard: Space picks the token up, arrows move it, Space drops it, Escape cancels.
        <IconButton
          label={`Reorder ${title}`}
          variant="quiet"
          className={styles.handle}
          {...dragHandleProps}
        >
          <GripIcon width={18} height={18} />
        </IconButton>
      ) : (
        <span className={styles.handlePlaceholder} aria-hidden="true" />
      )}

      <button
        type="button"
        className={styles.main}
        onClick={copy}
        title="Copy code"
        aria-label={`Copy code for ${subtitle ? `${title} (${subtitle})` : title}`}
      >
        <span className={styles.name}>
          {title}
          {token.type === 'steam' && <span className={styles.badge}>Steam</span>}
        </span>
        {subtitle && <span className={styles.issuer}>{subtitle}</span>}
        <span className={styles.code}>{formatCode(code)}</span>
      </button>

      {stepMs ? (
        <CountdownRing remainingMs={remainingMs} totalMs={stepMs} className={styles.countdown} />
      ) : (
        <IconButton
          label="Next code"
          variant="quiet"
          disabled={code === CODE_UNAVAILABLE || atCounterLimit}
          onClick={nextCode}
        >
          <NextIcon />
        </IconButton>
      )}

      <Dropdown label={`Actions for ${title}`} icon={<MenuIcon />} align="end" compact>
        <DropdownItem onSelect={copy} icon={<CopyIcon />}>
          Copy code
        </DropdownItem>
        {token.type === 'steam' && onShowTrades && (
          <DropdownItem onSelect={() => onShowTrades(token)} icon={<TradeIcon />}>
            Trade confirmations
          </DropdownItem>
        )}
        <DropdownItem onSelect={() => onEdit(token)} icon={<EditIcon />}>
          Edit
        </DropdownItem>
        {onShowQr && (
          <DropdownItem onSelect={() => onShowQr(token)} icon={<QrIcon />}>
            Show QR code
          </DropdownItem>
        )}
        {token.type === 'hotp' && (
          <DropdownItem onSelect={nextCode} icon={<NextIcon />} disabled={atCounterLimit}>
            Next code
          </DropdownItem>
        )}
        <DropdownSeparator />
        <DropdownItem onSelect={() => onRemoveRequest(token)} icon={<DeleteIcon />} danger>
          Remove
        </DropdownItem>
      </Dropdown>
    </div>
  )
}
