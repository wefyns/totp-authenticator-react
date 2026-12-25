import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  type MockInstance,
  vi,
} from 'vitest'
import { AlertProvider } from 'src/common'
import { THEME_KEY } from 'src/lib/theme'
import type { Token } from 'src/lib/totp/types'
import { REJECTED_KEY_PREFIX, VAULT_KEY } from 'src/lib/vault/storage'
import { RFC_SECRET, token } from 'src/test/tokens'
import { TotpPage } from './TotpPage'

/** The page gets its time from a clock hook; the tests set that clock by hand. */
const clock = vi.hoisted(() => ({ now: 0 }))
vi.mock('src/hooks/useNow', () => ({ useNow: () => clock.now }))

/** One second before the end of a 30-second step: the moment of the RFC 6238 test vectors. */
const NOW = 59_000
const STEAM_SECRET = 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ=='

const github = token({ type: 'totp', label: 'GitHub', issuer: 'github.com', secret: RFC_SECRET })
const gitlab = token({ type: 'totp', label: 'GitLab', secret: 'JBSWY3DPEHPK3PXP' })
const bitbucket = token({ type: 'hotp', label: 'Bitbucket', secret: RFC_SECRET })

const trigger = (label: string): HTMLElement => screen.getByRole('button', { name: label })

/** The large clickable part of a row, which copies the code. The issuer may follow the name. */
const copyButtonName = (label: string): RegExp => new RegExp(`^Copy code for ${label}(\\s|$)`)
const copyButton = (label: string): HTMLElement =>
  screen.getByRole('button', { name: copyButtonName(label) })
const row = (label: string): HTMLElement => {
  const element = copyButton(label).closest('li')
  if (!element) throw new Error(`No row for ${label}`)
  return element
}
/** The last line of a row is the code. */
const codeShown = (label: string): string | null | undefined =>
  copyButton(label).lastElementChild?.textContent

type Stored = { version: number; tokens: Token[] }

const stored = (): Stored => JSON.parse(window.localStorage.getItem(VAULT_KEY) ?? 'null')
const storedLabels = (): string[] => stored().tokens.map(current => current.label)
const rejectedCopies = (): string[] =>
  Object.keys(window.localStorage).filter(key => key.startsWith(REJECTED_KEY_PREFIX))

const seed = (...tokens: Token[]): void => {
  window.localStorage.setItem(VAULT_KEY, JSON.stringify({ version: 2, tokens }))
}
const jsonFile = (name: string, data: unknown): File =>
  new File([typeof data === 'string' ? data : JSON.stringify(data)], name, {
    type: 'application/json',
  })

/** What the page hands to the clipboard; created afresh before every test. */
let writeText: Mock<(text: string) => Promise<void>>

/** userEvent.setup() puts its own clipboard stub in place, so this one goes in after it. */
function installClipboard(): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}

/** Each menu has a hidden file input next to its trigger. */
function fileInputOf(label: string): HTMLInputElement {
  const input = trigger(label).parentElement?.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error(`The "${label}" menu has no file input`)
  return input
}

/** The page announces what it did through toasts, so it gets its provider. */
function renderPage() {
  const user = userEvent.setup()
  installClipboard()
  const view = render(
    <AlertProvider>
      <TotpPage />
    </AlertProvider>
  )
  return { user, ...view }
}

const page = (
  <AlertProvider>
    <TotpPage />
  </AlertProvider>
)

async function addByHand(user: UserEvent, label: string, secret: string): Promise<void> {
  await user.click(trigger('Add token'))
  await user.click(screen.getByRole('menuitem', { name: 'Enter manually' }))
  const dialog = screen.getByRole('dialog', { name: 'Add token' })
  await user.type(within(dialog).getByLabelText('Account'), label)
  await user.type(within(dialog).getByLabelText('Secret key'), secret)
  await user.click(within(dialog).getByRole('button', { name: 'Add token' }))
}

async function removeToken(user: UserEvent, label: string): Promise<void> {
  await user.click(within(row(label)).getByRole('button', { name: `Actions for ${label}` }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
  await user.click(
    within(screen.getByRole('dialog', { name: 'Remove token?' })).getByRole('button', {
      name: 'Remove',
    })
  )
}

/**
 * Picks a file the way a user does: through the menu item that opens the picker.
 * The native picker itself is silenced; jsdom has none.
 */
async function pickFile(user: UserEvent, menu: string, item: string, file: File): Promise<void> {
  await user.click(trigger(menu))
  await user.click(screen.getByRole('menuitem', { name: item }))
  await user.upload(fileInputOf(menu), file)
}

/** Feeds a file to "Import backup" and waits for the dialog it opens. */
async function importBackup(user: UserEvent, file: File): Promise<HTMLElement> {
  await pickFile(user, 'Menu', 'Import backup', file)
  return screen.findByRole('dialog', { name: 'Import backup' })
}

/** Feeds a file to "Import Steam maFile" in the + menu. */
function importMaFile(user: UserEvent, file: File): Promise<void> {
  // No browser knows the .maFile extension, so a real one arrives without a MIME type.
  return pickFile(user, 'Add token', 'Import Steam maFile', new File([file], file.name))
}

describe('TotpPage', () => {
  let downloads: Blob[]
  let anchorClick: MockInstance<HTMLAnchorElement['click']>

  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    clock.now = NOW

    writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true })

    // Downloads go through object URLs and a link click, which jsdom would only log about.
    downloads = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation(data => {
      if (data instanceof Blob) downloads.push(data)
      return 'blob:download'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
  })

  it('picks up the list of the first version and shows the code for right now', () => {
    window.localStorage.setItem(
      VAULT_KEY,
      JSON.stringify([
        {
          id: 'github',
          label: 'GitHub',
          secret: RFC_SECRET,
          type: 'totp',
          uri: '',
          currentOTP: '000000',
        },
      ])
    )

    renderPage()

    // Not the code that was stored with it.
    expect(codeShown('GitHub')).toBe('287 082')
  })

  it('shows a new code as soon as the step is over', () => {
    seed(github)
    const { rerender } = renderPage()
    expect(codeShown('GitHub')).toBe('287 082')

    clock.now = 60_020
    rerender(page)

    expect(codeShown('GitHub')).not.toBe('287 082')
  })

  it('tells about damaged saved data instead of crashing', () => {
    // This exact situation used to leave the app as a blank page, permanently.
    const raw = '[{"label": "GitHub", "secret": "JBS'
    window.localStorage.setItem(VAULT_KEY, raw)

    renderPage()

    expect(screen.getByRole('heading', { name: 'Authenticator' })).toBeInTheDocument()
    const notice = screen.getByText(/corrupted/)
    expect(notice.closest('[role="status"]')).not.toBeNull()
    expect(screen.getByText('No tokens yet')).toBeInTheDocument()
    // Nothing is thrown away: the original stays, and a copy is kept aside.
    expect(window.localStorage.getItem(VAULT_KEY)).toBe(raw)
    expect(rejectedCopies()).toHaveLength(1)
  })

  it('keeps the healthy tokens when one saved record is damaged', () => {
    const damaged = { id: 'bad', label: 'Bad', secret: 'abc!def', type: 'totp' }
    window.localStorage.setItem(VAULT_KEY, JSON.stringify([github, damaged]))

    renderPage()

    expect(copyButton('GitHub')).toBeInTheDocument()
    expect(screen.getByText(/1 token was too damaged to read/)).toBeInTheDocument()
    expect(rejectedCopies()).toHaveLength(1)
  })

  it('adds a token typed by hand and saves it in the current format', async () => {
    const { user } = renderPage()
    expect(screen.getByText('No tokens yet')).toBeInTheDocument()

    await addByHand(user, 'GitHub', 'jbsw y3dp ehpk 3pxp')

    expect(
      await screen.findByRole('button', { name: copyButtonName('GitHub') })
    ).toBeInTheDocument()
    expect(screen.getByText('Token added.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument()

    expect(stored().version).toBe(2)
    expect(stored().tokens[0]).toMatchObject({ type: 'totp', secret: 'JBSWY3DPEHPK3PXP' })
  })

  it('keeps the form open when the token cannot be used', async () => {
    const { user } = renderPage()

    await addByHand(user, 'GitHub', 'not a key!')

    expect(screen.getByRole('dialog', { name: 'Add token' })).toBeInTheDocument()
    expect(screen.getByText(/does not look like a valid secret key/)).toBeInTheDocument()
    expect(stored()).toBeNull()
  })

  it('edits a token in place, keeping its place in the list', async () => {
    seed(github, gitlab)
    const { user } = renderPage()

    await user.click(within(row('GitHub')).getByRole('button', { name: 'Actions for GitHub' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit token' })
    const account = within(dialog).getByLabelText('Account')
    expect(account).toHaveValue('GitHub')
    await user.clear(account)
    await user.type(account, 'GitHub: work')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(screen.getByText('Token updated.')).toBeInTheDocument()
    expect(stored().tokens.map(current => [current.id, current.label])).toEqual([
      [github.id, 'GitHub: work'],
      [gitlab.id, 'GitLab'],
    ])
  })

  it('asks before removing a token, and can undo it', async () => {
    seed(github, gitlab, bitbucket)
    const { user } = renderPage()

    await user.click(within(row('GitLab')).getByRole('button', { name: 'Actions for GitLab' }))
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
    const confirmation = screen.getByRole('dialog', { name: 'Remove token?' })
    expect(confirmation).toHaveTextContent(/could be locked out/)
    // Nothing is removed before it is confirmed.
    expect(storedLabels()).toEqual(['GitHub', 'GitLab', 'Bitbucket'])

    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }))
    expect(copyButton('GitLab')).toBeInTheDocument()

    await removeToken(user, 'GitLab')
    expect(screen.queryByRole('button', { name: copyButtonName('GitLab') })).not.toBeInTheDocument()
    expect(storedLabels()).toEqual(['GitHub', 'Bitbucket'])
    expect(screen.getByText('Token “GitLab” removed.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    // Back where it was, not at the end of the list, and generating codes again.
    expect(storedLabels()).toEqual(['GitHub', 'GitLab', 'Bitbucket'])
    expect(codeShown('GitLab')).toMatch(/^\d{3} \d{3}$/)
  })

  it('warns when a change could not be saved, and keeps the change for now', async () => {
    seed(github)
    const { user } = renderPage()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError')
    })

    await removeToken(user, 'GitHub')

    expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/)
    expect(screen.queryByRole('button', { name: copyButtonName('GitHub') })).not.toBeInTheDocument()
    expect(storedLabels()).toEqual(['GitHub'])
  })

  it('imports a backup by adding the new tokens to the list', async () => {
    seed(github)
    const { user } = renderPage()
    const backup = {
      format: 'totp-authenticator',
      version: 2,
      exportedAt: '2026-01-01T00:00:00.000Z',
      tokens: [
        gitlab,
        { ...github, id: 'another-copy' },
        { id: 'broken', label: 'Broken', secret: 'nope!' },
      ],
    }

    const dialog = await importBackup(user, jsonFile('backup.json', backup))
    expect(dialog).toHaveTextContent(/2 readable tokens, plus 1 record that could not be read/)
    expect(dialog).toHaveTextContent('Add keeps your current token')
    expect(storedLabels()).toEqual(['GitHub'])

    await user.click(within(dialog).getByRole('button', { name: 'Add 2 tokens' }))

    expect(storedLabels()).toEqual(['GitHub', 'GitLab'])
    expect(
      screen.getByText('Added 1 token; skipped 1 token that was already in the list.')
    ).toBeInTheDocument()
  })

  it('reads a bare array from the first version as a backup', async () => {
    const { user } = renderPage()
    const legacy = [
      {
        id: 'old-1',
        label: 'GitHub',
        secret: RFC_SECRET,
        type: 'totp',
        uri: '',
        currentOTP: '000000',
      },
    ]

    const dialog = await importBackup(user, jsonFile('old-export.json', legacy))
    await user.click(within(dialog).getByRole('button', { name: 'Add token' }))

    expect(stored().tokens[0]).toMatchObject({ id: 'old-1', label: 'GitHub', type: 'totp' })
  })

  it('imports a backup by replacing the list, with a way back', async () => {
    seed(github)
    const { user } = renderPage()

    const dialog = await importBackup(user, jsonFile('backup.json', [gitlab, bitbucket]))
    await user.click(within(dialog).getByRole('button', { name: 'Replace all' }))

    expect(storedLabels()).toEqual(['GitLab', 'Bitbucket'])
    expect(screen.getByText('List replaced with 2 tokens.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(storedLabels()).toEqual(['GitHub'])
  })

  it('has nothing to add when every token is already there', async () => {
    seed(github)
    const { user } = renderPage()

    const dialog = await importBackup(user, jsonFile('backup.json', [github]))
    await user.click(within(dialog).getByRole('button', { name: 'Add token' }))

    expect(storedLabels()).toEqual(['GitHub'])
    expect(
      screen.getByText('Every token in that backup is already in your list.')
    ).toBeInTheDocument()
  })

  it('explains files that are no backup', async () => {
    const { user } = renderPage()

    await pickFile(user, 'Menu', 'Import backup', jsonFile('notes.json', { hello: 1 }))
    expect(await screen.findByText('No usable tokens were found in that file.')).toBeInTheDocument()

    await pickFile(user, 'Menu', 'Import backup', jsonFile('broken.json', '{ not json'))
    expect(await screen.findByText(/is not valid JSON/)).toBeInTheDocument()

    await pickFile(
      user,
      'Menu',
      'Import backup',
      jsonFile('maFile.json', { account_name: 'bob', shared_secret: STEAM_SECRET })
    )
    expect(await screen.findByText(/is a Steam maFile/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Import backup' })).not.toBeInTheDocument()
    expect(stored()).toBeNull()
  })

  it('adds a Steam account from a maFile, using only its shared secret', async () => {
    const { user } = renderPage()

    await importMaFile(
      user,
      jsonFile('account.maFile', {
        account_name: 'bob',
        shared_secret: STEAM_SECRET,
        identity_secret: 'BMrcfHl0Pql0hVWtmWBd9oh0stY=',
        revocation_code: 'R12345',
      })
    )

    expect(await screen.findByRole('button', { name: copyButtonName('bob') })).toBeInTheDocument()
    expect(codeShown('bob')).toBe('YWW HH')
    expect(screen.getByText('Steam Guard for bob added.')).toBeInTheDocument()
    expect(stored().tokens[0]).toEqual({
      type: 'steam',
      label: 'bob',
      issuer: 'Steam',
      secret: STEAM_SECRET,
      id: expect.any(String),
      addedAt: expect.any(Number),
    })
  })

  it('does not add the same Steam account twice', async () => {
    seed(token({ type: 'steam', label: 'bob', secret: STEAM_SECRET }))
    const { user } = renderPage()

    await importMaFile(
      user,
      jsonFile('account.maFile', { account_name: 'bob', shared_secret: STEAM_SECRET })
    )

    expect(
      await screen.findByText('That Steam account is already in your list.')
    ).toBeInTheDocument()
    expect(storedLabels()).toEqual(['bob'])
  })

  it('explains a maFile without a shared secret', async () => {
    const { user } = renderPage()

    await importMaFile(user, jsonFile('account.maFile', { account_name: 'bob' }))

    expect(await screen.findByText('That maFile has no shared_secret.')).toBeInTheDocument()
  })

  it('moves a counter-based token on to its next code', async () => {
    seed(bitbucket)
    const { user } = renderPage()
    expect(codeShown('Bitbucket')).toBe('755 224')

    await user.click(within(row('Bitbucket')).getByRole('button', { name: 'Next code' }))

    expect(codeShown('Bitbucket')).toBe('287 082')
    expect(stored().tokens[0]).toMatchObject({ type: 'hotp', counter: 1 })
  })

  it('copies the code of a row when it is clicked', async () => {
    seed(github)
    const { user } = renderPage()

    await user.click(copyButton('GitHub'))

    expect(writeText).toHaveBeenCalledExactlyOnceWith('287082')
    expect(screen.getByText('Code for GitHub copied.')).toBeInTheDocument()
  })

  it('says so when the browser refuses to copy', async () => {
    seed(github)
    const { user } = renderPage()
    writeText.mockRejectedValue(new Error('NotAllowedError'))

    await user.click(copyButton('GitHub'))

    expect(screen.getByText(/Copying failed/)).toBeInTheDocument()
  })

  it('starts dark and switches to light when asked', async () => {
    const { user } = renderPage()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    await user.click(trigger('Menu'))
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Dark theme' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)

    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light')

    await user.click(trigger('Menu'))
    expect(screen.getByRole('menuitemcheckbox', { name: 'Dark theme' })).toHaveAttribute(
      'aria-checked',
      'false'
    )
  })

  it('exports every token as a backup file', async () => {
    seed(github, gitlab)
    const { user } = renderPage()

    await user.click(trigger('Menu'))
    await user.click(screen.getByRole('menuitem', { name: 'Export backup' }))

    expect(downloads).toHaveLength(1)
    expect(JSON.parse((await downloads[0]?.text()) ?? '')).toMatchObject({
      format: 'totp-authenticator',
      version: 2,
      tokens: [github, gitlab],
    })
    expect(anchorClick).toHaveBeenCalledOnce()
    expect(anchorClick.mock.instances[0]).toHaveAttribute(
      'download',
      expect.stringMatching(/^totp-authenticator-backup-\d{4}-\d{2}-\d{2}\.json$/)
    )
    expect(
      screen.getByText(/Backup exported\. It contains your secret keys in plain text/)
    ).toBeInTheDocument()
  })

  it('has nothing to export from an empty list', async () => {
    const { user } = renderPage()

    await user.click(trigger('Menu'))
    await user.click(screen.getByRole('menuitem', { name: 'Export backup' }))

    expect(screen.getByText('There is nothing to export yet.')).toBeInTheDocument()
    expect(anchorClick).not.toHaveBeenCalled()
  })
})
