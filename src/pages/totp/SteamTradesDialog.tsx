import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react'
import { Button, Dialog, Input } from 'src/common'
import { signIn, type SignIn } from 'src/lib/steam/auth'
import {
  answerTrade,
  fetchConfirmations,
  type ConfirmationList,
  type TradeAnswer,
  type TradeConfirmation,
} from 'src/lib/steam/confirmations'
import { STEAM_COMMUNITY, SteamError } from 'src/lib/steam/transport'
import { tokenTitle } from 'src/lib/totp/token'
import type { SteamConfirmationKeys, SteamSession, SteamToken } from 'src/lib/totp/types'
import styles from './styles.module.css'

export interface SteamTradesDialogProps {
  token: SteamToken | null
  onClose: () => void
  /** A new sign-in, or a renewed one, that should be saved with the token. */
  onSession: (tokenId: string, signedIn: SignIn) => void
}

/** Lists the trades that wait for this authenticator and lets the user accept or decline them. */
export function SteamTradesDialog({
  token,
  onClose,
  onSession,
}: SteamTradesDialogProps): ReactElement {
  return (
    <Dialog
      open={token !== null}
      title={token ? `Trades for ${tokenTitle(token).title}` : 'Trades'}
      onClose={onClose}
    >
      {token?.confirmation ? (
        <Trades
          key={token.id}
          token={token}
          initialKeys={token.confirmation}
          onSession={onSession}
        />
      ) : (
        <p className={styles.paragraph}>
          This token only has the secret for codes. To answer trades, import the maFile of this
          account again with “Import Steam maFile” in the + menu. The file must contain an
          identity_secret.
        </p>
      )}
    </Dialog>
  )
}

const messageOf = (error: unknown): string =>
  error instanceof SteamError ? error.message : 'Something went wrong. Try again.'

interface TradesProps {
  token: SteamToken
  initialKeys: SteamConfirmationKeys
  onSession: SteamTradesDialogProps['onSession']
}

function Trades({ token, initialKeys, onSession }: TradesProps): ReactElement {
  // Requests outlive renders, so they read the newest session from here and not from props.
  const keys = useRef(initialKeys)
  const [view, setView] = useState<'list' | 'sign-in'>('list')
  const [busy, setBusy] = useState(true)
  const [list, setList] = useState<ConfirmationList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const keepSession = (steamId: string, session: SteamSession): void => {
    keys.current = { ...keys.current, steamId, session }
    onSession(token.id, { steamId, session })
  }
  const keepRenewed = (session: SteamSession): void => {
    if (keys.current.steamId) keepSession(keys.current.steamId, session)
  }

  const fail = (reason: unknown): void => {
    // The very first visit without a sign-in is not an error, just the next step.
    if (reason instanceof SteamError && reason.kind === 'auth') {
      setView('sign-in')
      setError(keys.current.session ? reason.message : null)
    } else setError(messageOf(reason))
  }

  const load = async (): Promise<void> => {
    try {
      setList(await fetchConfirmations(keys.current, keepRenewed))
    } catch (reason) {
      setList(null)
      fail(reason)
    }
    setBusy(false)
  }

  const loadOnOpen = useEffectEvent(load)
  useEffect(() => {
    void loadOnOpen()
  }, [])

  const refresh = (): void => {
    setBusy(true)
    setError(null)
    setDone(null)
    void load()
  }

  const answer = async (trade: TradeConfirmation, choice: TradeAnswer): Promise<void> => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await answerTrade(keys.current, trade, choice, keepRenewed)
      setDone(`Trade with ${trade.headline} ${choice === 'allow' ? 'accepted' : 'declined'}.`)
    } catch (reason) {
      fail(reason)
      if (reason instanceof SteamError && reason.kind === 'auth') {
        setBusy(false)
        return
      }
    }
    // Also after a failure: Steam may have acted even though its answer got lost.
    await load()
  }

  if (view === 'sign-in') {
    return (
      <SignInForm
        token={token}
        initialName={initialKeys.accountName ?? token.label}
        notice={error}
        onSignedIn={({ steamId, session }) => {
          keepSession(steamId, session)
          setView('list')
          refresh()
        }}
      />
    )
  }

  return (
    <div className={styles.stack}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <p className={styles.muted} role="status">
        {busy ? 'Asking Steam…' : done}
      </p>

      {list?.trades.length === 0 && !busy && (
        <p className={styles.paragraph}>No trades are waiting for confirmation.</p>
      )}
      {list && list.trades.length > 0 && (
        <ul className={styles.trades}>
          {list.trades.map(trade => (
            <TradeRow
              key={trade.id}
              trade={trade}
              disabled={busy}
              onAnswer={choice => {
                void answer(trade, choice)
              }}
            />
          ))}
        </ul>
      )}
      {list && list.others > 0 && (
        <p className={styles.muted}>
          Steam also has {list.others} other {list.others === 1 ? 'confirmation' : 'confirmations'}{' '}
          waiting, such as market listings or account changes. Answer them in the Steam app.
        </p>
      )}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={refresh} disabled={busy}>
          Refresh
        </Button>
      </div>
    </div>
  )
}

interface TradeRowProps {
  trade: TradeConfirmation
  disabled: boolean
  onAnswer: (answer: TradeAnswer) => void
}

/** One trade. Neither answer can be taken back, so each one takes a second click. */
function TradeRow({ trade, disabled, onAnswer }: TradeRowProps): ReactElement {
  const [choice, setChoice] = useState<TradeAnswer | null>(null)

  return (
    <li className={styles.trade}>
      <h3 className={styles.tradeTitle}>{trade.headline}</h3>
      {trade.summary.map((line, index) => (
        <p key={index} className={styles.paragraph}>
          {line}
        </p>
      ))}
      {trade.warning && <p className={styles.error}>{trade.warning}</p>}
      {trade.createdAt !== undefined && (
        <p className={styles.muted}>{new Date(trade.createdAt).toLocaleString()}</p>
      )}
      {trade.offerId && (
        <a
          className={styles.tradeLink}
          href={`${STEAM_COMMUNITY}/tradeoffer/${trade.offerId}/`}
          target="_blank"
          rel="noreferrer"
        >
          Open the offer on Steam
        </a>
      )}

      {choice === null ? (
        <div className={styles.actions}>
          <Button small variant="secondary" disabled={disabled} onClick={() => setChoice('cancel')}>
            Decline
          </Button>
          <Button small disabled={disabled} onClick={() => setChoice('allow')}>
            Accept
          </Button>
        </div>
      ) : (
        <>
          <p className={styles.paragraph}>
            {choice === 'allow'
              ? 'Accept this trade? Steam does not return items that were given away.'
              : 'Decline this trade? The offer will be cancelled.'}
          </p>
          <div className={styles.actions}>
            <Button small variant="secondary" disabled={disabled} onClick={() => setChoice(null)}>
              Back
            </Button>
            <Button
              small
              variant={choice === 'allow' ? 'primary' : 'danger'}
              disabled={disabled}
              onClick={() => onAnswer(choice)}
            >
              {choice === 'allow' ? 'Yes, accept' : 'Yes, decline'}
            </Button>
          </div>
        </>
      )}
    </li>
  )
}

interface SignInFormProps {
  token: SteamToken
  initialName: string
  notice: string | null
  onSignedIn: (signedIn: SignIn) => void
}

function SignInForm({ token, initialName, notice, onSignedIn }: SignInFormProps): ReactElement {
  const [name, setName] = useState(initialName)
  const [password, setPassword] = useState('')
  const [error, setError] = useState(notice)
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await signIn(token, name.trim(), password))
    } catch (reason) {
      setError(messageOf(reason))
      setBusy(false)
    }
  }

  return (
    <form
      className={styles.stack}
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        void submit()
      }}
    >
      <p className={styles.paragraph}>
        Sign in to Steam to see the trades. The password goes only to Steam and is not saved; the
        Steam Guard code is filled in for you. The sign-in itself is saved with this token.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Input
        label="Steam account name"
        name="steam-account"
        value={name}
        onChange={value => setName(value)}
        autoComplete="username"
      />
      <Input
        label="Steam password"
        name="steam-password"
        type="password"
        value={password}
        onChange={value => setPassword(value)}
        autoComplete="current-password"
      />
      <div className={styles.actions}>
        <Button type="submit" disabled={busy || !name.trim() || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </div>
    </form>
  )
}
