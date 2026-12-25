import { useCallback, useId, useState, type FormEvent, type ReactElement } from 'react'
import { AddIcon, DownloadIcon, KeyIcon, MenuIcon, QrIcon, UploadIcon } from 'src/assets/icons'
import {
  Button,
  ConfirmDialog,
  Dialog,
  Input,
  Dropdown,
  DropdownCheckboxItem,
  DropdownFileItem,
  DropdownItem,
  DropdownSeparator,
  useAlert,
} from 'src/common'
import { useClockSkew } from 'src/hooks/useClockSkew'
import { useNow } from 'src/hooks/useNow'
import { useTheme } from 'src/hooks/useTheme'
import { useVault } from 'src/hooks/useVault'
import { copyText } from 'src/lib/clipboard'
import type { SignIn } from 'src/lib/steam/auth'
import { canReachSteam } from 'src/lib/steam/transport'
import { CODE_UNAVAILABLE, LIMITS } from 'src/lib/totp/constants'
import { parseMigrationExport } from 'src/lib/totp/migration'
import {
  applyTokenInput,
  createToken,
  toTokenInput,
  tokenKey,
  tokenTitle,
  type TokenInput,
  type TokenValidation,
} from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import {
  backupFilename,
  downloadFile,
  parseBackup,
  parseSteamMaFile,
  readFileText,
  serializeBackup,
} from 'src/lib/vault/transfer'
import { ImportBackupDialog, type PendingImport } from './ImportBackupDialog'
import { Notice } from './Notice'
import { PassphraseDialog } from './PassphraseDialog'
import { QrScannerDialog, type ImportedMigration } from './QrScannerDialog'
import { SteamTradesDialog } from './SteamTradesDialog'
import { TokenForm } from './TokenForm'
import { TokenQrDialog } from './TokenQrDialog'
import { TotpList } from './TotpList'
import styles from './styles.module.css'

const JSON_FILES = '.json,application/json'
/** No filter: systems do not know .maFile and grey such files out. The content is checked anyway. */
const ANY_FILE = ''

const EMPTY_DRAFT: TokenInput = { type: 'totp', label: '', secret: '' }

const BACKUP_ERRORS = {
  'not-json': 'That file is not valid JSON, so it cannot be a backup.',
  'nothing-readable': 'No usable tokens were found in that file.',
  'steam-mafile': 'That is a Steam maFile. Use “Import Steam maFile” in the + menu instead.',
} as const

const MAFILE_ERRORS = {
  'not-json': 'That file is not valid JSON, so it cannot be a maFile.',
  'no-secret': 'That maFile has no shared_secret.',
  invalid: 'The shared_secret in that maFile cannot be used.',
} as const

const nameOf = (token: Token): string => tokenTitle(token).title

const countLabel = (count: number, noun: string): string =>
  count === 1 ? `1 ${noun}` : `${count} ${noun}s`

interface EditorState {
  /** The token being edited, or null when adding a new one. */
  token: Token | null
  /** Values the form starts with. */
  draft: TokenInput
}

export function TotpPage(): ReactElement {
  const titleId = useId()
  const vault = useVault()
  const alert = useAlert()
  const theme = useTheme()
  const now = useNow()

  const clockWarning = useClockSkew()
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null)
  const [removal, setRemoval] = useState<{ token: Token; index: number } | null>(null)
  const [qrToken, setQrToken] = useState<Token | null>(null)
  const [tradesId, setTradesId] = useState<string | null>(null)
  const [passphraseOpen, setPassphraseOpen] = useState(false)
  const [dropPassphrase, setDropPassphrase] = useState(false)
  const [unlockPassword, setUnlockPassword] = useState('')
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [unlocking, setUnlocking] = useState(false)

  const steamReachable = canReachSteam()
  const tradesToken = vault.tokens.find(token => token.id === tradesId)

  const { change } = vault
  const saveSteamSession = useCallback(
    (id: string, { steamId, session }: SignIn): void => {
      change(id, token =>
        token.type === 'steam' && token.confirmation
          ? { ...token, confirmation: { ...token.confirmation, steamId, session } }
          : token
      )
    },
    [change]
  )

  const copyCode = async (token: Token, code: string): Promise<void> => {
    const name = nameOf(token)
    if (code === CODE_UNAVAILABLE) {
      alert.error(`A code cannot be generated for ${name}. Edit the token and check its secret.`)
      return
    }
    if (await copyText(code)) alert.success(`Code for ${name} copied.`)
    else alert.error('Copying failed: the browser blocked access to the clipboard.')
  }

  /** Single write path for the add and edit forms. */
  const saveToken = (input: TokenInput): TokenValidation => {
    const editing = editor?.token ?? null
    const result = editing ? applyTokenInput(editing, input) : createToken(input)
    if (!result.ok) return result

    if (editing) vault.update(result.token)
    else vault.add(result.token)
    setEditor(null)
    setScannerOpen(false)
    alert.success(editing ? 'Token updated.' : 'Token added.')
    return result
  }

  const requestRemoval = (token: Token): void => {
    setRemoval({ token, index: vault.tokens.findIndex(current => current.id === token.id) })
  }

  const confirmRemoval = (): void => {
    if (!removal) return
    const { token, index } = removal
    vault.remove(token.id)
    setRemoval(null)
    alert.info(`Token “${nameOf(token)}” removed.`, {
      action: { label: 'Undo', onClick: () => vault.insertAt(token, index) },
    })
  }

  const nextCode = (token: Token): void => {
    if (token.type !== 'hotp' || token.counter >= LIMITS.maxCounter) return
    vault.update({ ...token, counter: token.counter + 1 })
  }

  const readTextFile = async (file: File): Promise<string | null> => {
    try {
      return await readFileText(file)
    } catch {
      alert.error(`“${file.name}” could not be read.`)
      return null
    }
  }

  const readBackupFile = async (file: File): Promise<void> => {
    const text = await readTextFile(file)
    if (text === null) return

    const parsed = parseBackup(text)
    if (!parsed.ok) {
      alert.error(BACKUP_ERRORS[parsed.reason])
      return
    }
    setPendingImport({ filename: file.name, tokens: parsed.tokens, rejected: parsed.rejected })
  }

  const importByAdding = (): void => {
    if (!pendingImport) return
    const merge = vault.addMany(pendingImport.tokens)
    setPendingImport(null)

    if (merge.added === 0) alert.info('Every token in that backup is already in your list.')
    else if (merge.duplicates > 0) {
      alert.success(
        `Added ${countLabel(merge.added, 'token')}; skipped ${countLabel(merge.duplicates, 'token')} ` +
          `that ${merge.duplicates === 1 ? 'was' : 'were'} already in the list.`
      )
    } else alert.success(`Added ${countLabel(merge.added, 'token')}.`)
  }

  const importByReplacing = (): void => {
    if (!pendingImport) return
    const previous = vault.tokens
    vault.replaceAll(pendingImport.tokens)
    const count = pendingImport.tokens.length
    setPendingImport(null)
    alert.success(`List replaced with ${countLabel(count, 'token')}.`, {
      action: { label: 'Undo', onClick: () => vault.replaceAll(previous) },
    })
  }

  const readMaFile = async (file: File): Promise<void> => {
    const text = await readTextFile(file)
    if (text === null) return

    // A normal site cannot use the confirmation keys, so it does not keep them either.
    const parsed = parseSteamMaFile(text, file.name, { withConfirmations: steamReachable })
    if (!parsed.ok) {
      alert.error(MAFILE_ERRORS[parsed.reason])
      return
    }
    const { token } = parsed
    const existing = vault.tokens.find(current => tokenKey(current) === tokenKey(token))
    if (existing) {
      const { confirmation } = token
      if (confirmation) {
        vault.change(existing.id, current =>
          current.type === 'steam' ? { ...current, confirmation } : current
        )
        alert.success(`Trade confirmations for ${nameOf(existing)} updated from the maFile.`)
        return
      }
      alert.info('That Steam account is already in your list.')
      return
    }
    vault.add(token)
    alert.success(`Steam Guard for ${nameOf(token)} added.`)
  }

  const acceptMigration = (imported: ImportedMigration): void => {
    setScannerOpen(false)
    if (imported.tokens.length === 0) {
      alert.error('No usable accounts were found in that export.')
      return
    }
    setPendingImport({
      filename: 'Google Authenticator',
      tokens: imported.tokens,
      rejected: imported.rejected,
    })
    if (imported.moreBatches) {
      alert.info(
        'Google split this export into several codes. Import this batch, then scan the next one.'
      )
    }
  }

  const readMigrationFile = async (file: File): Promise<void> => {
    const text = await readTextFile(file)
    if (text === null) return
    const parsed = parseMigrationExport(text)
    if (!parsed.ok) {
      alert.error(
        parsed.reason === 'not-migration'
          ? 'That file is not a Google Authenticator export.'
          : 'That Google Authenticator export could not be read.'
      )
      return
    }
    acceptMigration({
      tokens: parsed.tokens,
      rejected: parsed.rejected,
      moreBatches: (parsed.batchSize ?? 1) > 1,
    })
  }

  const unlock = (event: FormEvent): void => {
    event.preventDefault()
    setUnlocking(true)
    void vault.unlock(unlockPassword).then(opened => {
      setUnlocking(false)
      if (opened) {
        setUnlockPassword('')
        setUnlockError(null)
        return
      }
      setUnlockError('That passphrase does not open the saved tokens. Nothing was changed.')
    })
  }

  const exportBackup = (): void => {
    if (vault.tokens.length === 0) {
      alert.info('There is nothing to export yet.')
      return
    }
    downloadFile(backupFilename(), serializeBackup(vault.tokens), 'application/json')
    alert.info(
      'Backup exported. It contains your secret keys in plain text, so keep it somewhere safe.',
      { duration: 8000 }
    )
  }

  const query = search.trim().toLowerCase()
  const visibleTokens = query
    ? vault.tokens.filter(token => {
        const { title, subtitle } = tokenTitle(token)
        return `${title} ${subtitle ?? ''}`.toLowerCase().includes(query)
      })
    : vault.tokens

  const removalName = removal ? nameOf(removal.token) : ''

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby={titleId}>
        <header className={styles.header}>
          <h1 id={titleId} className={styles.title}>
            Authenticator
          </h1>
          <div className={styles.toolbar}>
            {!vault.locked && (
              <Dropdown label="Add token" icon={<AddIcon />}>
                <DropdownItem
                  onSelect={() => setEditor({ token: null, draft: EMPTY_DRAFT })}
                  icon={<KeyIcon />}
                >
                  Enter manually
                </DropdownItem>
                <DropdownItem onSelect={() => setScannerOpen(true)} icon={<QrIcon />}>
                  Scan QR code
                </DropdownItem>
                <DropdownSeparator />
                <DropdownFileItem
                  accept={ANY_FILE}
                  onFile={file => {
                    void readMaFile(file)
                  }}
                  icon={<UploadIcon />}
                >
                  Import Steam maFile
                </DropdownFileItem>
                <DropdownFileItem
                  accept=".txt,text/plain"
                  onFile={file => {
                    void readMigrationFile(file)
                  }}
                  icon={<UploadIcon />}
                >
                  Import Google Authenticator export
                </DropdownFileItem>
              </Dropdown>
            )}

            <Dropdown label="Menu" icon={<MenuIcon />} align="end">
              <DropdownCheckboxItem checked={theme.isDark} onToggle={theme.toggle}>
                Dark theme
              </DropdownCheckboxItem>
              {!vault.locked && (
                <DropdownItem
                  onSelect={() => (vault.hasPassword ? vault.lock() : setPassphraseOpen(true))}
                >
                  {vault.hasPassword ? 'Lock' : 'Set passphrase'}
                </DropdownItem>
              )}
              {vault.hasPassword && !vault.locked && (
                <DropdownItem onSelect={() => setDropPassphrase(true)}>
                  Remove passphrase
                </DropdownItem>
              )}
              {!vault.locked && (
                <>
                  <DropdownSeparator />
                  <DropdownItem onSelect={exportBackup} icon={<DownloadIcon />}>
                    Export backup
                  </DropdownItem>
                  <DropdownFileItem
                    accept={JSON_FILES}
                    onFile={file => {
                      void readBackupFile(file)
                    }}
                    icon={<UploadIcon />}
                  >
                    Import backup
                  </DropdownFileItem>
                </>
              )}
            </Dropdown>
          </div>
        </header>

        {vault.saveError && <Notice tone="error" lines={[vault.saveError]} />}
        {clockWarning && <Notice tone="info" lines={[clockWarning]} />}
        {vault.notices.length > 0 && (
          <Notice tone="info" lines={vault.notices} onDismiss={vault.dismissNotices} />
        )}

        {vault.locked ? (
          <form className={styles.stack} onSubmit={unlock}>
            <p className={styles.paragraph}>
              Saved tokens are locked. Enter the passphrase to show codes.
            </p>
            <Input
              label="Passphrase"
              name="unlock"
              type="password"
              value={unlockPassword}
              onChange={value => setUnlockPassword(value)}
              autoComplete="current-password"
              error={unlockError ?? undefined}
            />
            <Button type="submit" disabled={unlocking || unlockPassword === ''}>
              Unlock
            </Button>
          </form>
        ) : vault.tokens.length > 0 ? (
          <>
            <div className={styles.search}>
              <Input
                label="Search"
                name="search"
                value={search}
                onChange={value => setSearch(value)}
                placeholder="Account or issuer"
              />
            </div>
            {visibleTokens.length > 0 ? (
              <TotpList
                tokens={visibleTokens}
                now={now}
                reorder={query === ''}
                onMove={vault.move}
                onCopy={(token, code) => {
                  void copyCode(token, code)
                }}
                onEdit={token => setEditor({ token, draft: toTokenInput(token) })}
                onShowQr={setQrToken}
                onShowTrades={steamReachable ? token => setTradesId(token.id) : undefined}
                onNextCode={nextCode}
                onRemoveRequest={requestRemoval}
              />
            ) : (
              <div className={styles.empty}>
                <p className={styles.emptyTitle}>No matching tokens</p>
                <p className={styles.emptyText}>
                  Nothing in the list matches that search. The saved order is unchanged.
                </p>
              </div>
            )}
          </>
        ) : (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No tokens yet</p>
            <p className={styles.emptyText}>
              Add one with the + button: type a key, scan a QR code, or import a backup.
            </p>
          </div>
        )}
      </section>

      <Dialog
        open={editor !== null}
        title={editor?.token ? 'Edit token' : 'Add token'}
        onClose={() => setEditor(null)}
      >
        {editor && (
          <TokenForm
            initial={editor.draft}
            submitLabel={editor.token ? 'Save changes' : 'Add token'}
            onSave={saveToken}
            onCancel={() => setEditor(null)}
          />
        )}
      </Dialog>

      <QrScannerDialog
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSave={saveToken}
        onImport={acceptMigration}
      />

      <TokenQrDialog token={qrToken} onClose={() => setQrToken(null)} />

      <SteamTradesDialog
        token={tradesToken?.type === 'steam' ? tradesToken : null}
        onClose={() => setTradesId(null)}
        onSession={saveSteamSession}
      />

      <PassphraseDialog
        open={passphraseOpen}
        onClose={() => setPassphraseOpen(false)}
        onSubmit={vault.enablePassword}
      />

      <ConfirmDialog
        open={dropPassphrase}
        title="Store tokens without a passphrase?"
        message="The list will be saved as plain text in this browser again, the way it is now when no passphrase is set."
        confirmLabel="Remove passphrase"
        onConfirm={() => {
          vault.disablePassword()
          setDropPassphrase(false)
        }}
        onCancel={() => setDropPassphrase(false)}
      />

      <ImportBackupDialog
        pending={pendingImport}
        existingCount={vault.tokens.length}
        onAdd={importByAdding}
        onReplace={importByReplacing}
        onCancel={() => setPendingImport(null)}
      />

      <ConfirmDialog
        open={removal !== null}
        title="Remove token?"
        message={
          'Codes for “' +
          removalName +
          '” will no longer be generated here. Make sure you still have the secret key or another way to sign in, or you could be locked out of that account.'
        }
        confirmLabel="Remove"
        danger
        onConfirm={confirmRemoval}
        onCancel={() => setRemoval(null)}
      />
    </main>
  )
}
