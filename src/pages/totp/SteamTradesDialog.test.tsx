import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AlertProvider } from 'src/common'
import type { SteamConfirmationKeys } from 'src/lib/totp/types'
import { VAULT_KEY } from 'src/lib/vault/storage'
import { api, FRESH, IDENTITY, installSteam, page, STEAM_ID, trade } from 'src/test/steam'
import { TotpPage } from './TotpPage'

const SECRET = 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ=='

const signedIn: SteamConfirmationKeys = {
  identitySecret: IDENTITY,
  steamId: STEAM_ID,
  session: { refreshToken: 'refresh', accessToken: FRESH },
}

function seed(confirmation?: SteamConfirmationKeys): void {
  const token = { type: 'steam', id: 't', label: 'bob', addedAt: 0, secret: SECRET, confirmation }
  window.localStorage.setItem(VAULT_KEY, JSON.stringify({ version: 2, tokens: [token] }))
}
const saved = () => JSON.parse(window.localStorage.getItem(VAULT_KEY) ?? 'null').tokens[0]

async function openMenu() {
  const user = userEvent.setup()
  render(
    <AlertProvider>
      <TotpPage />
    </AlertProvider>
  )
  await user.click(screen.getByRole('button', { name: 'Actions for bob' }))
  return user
}
async function openTrades() {
  const user = await openMenu()
  await user.click(screen.getByRole('menuitem', { name: 'Trade confirmations' }))
  return user
}
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('trade confirmations', () => {
  it('are not offered on a normal site', async () => {
    seed(signedIn)
    await openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Trade confirmations' })).not.toBeInTheDocument()
  })

  it('accepts a trade only after a second click, then reloads the list', async () => {
    let waiting = [trade()]
    const steam = installSteam({
      getlist: () => page({ success: true, conf: waiting }),
      ajaxop: () => {
        waiting = []
        return page({ success: true })
      },
    })
    seed(signedIn)
    const user = await openTrades()

    expect(await screen.findByText('You will give up your AK-47')).toBeInTheDocument()
    await waitFor(() => expect(button('Accept')).toBeEnabled())
    await user.click(button('Accept'))
    expect(steam.named('ajaxop')).toHaveLength(0)

    await user.click(button('Yes, accept'))
    expect(await screen.findByText('Trade with Alice accepted.')).toBeInTheDocument()
    expect(screen.getByText('No trades are waiting for confirmation.')).toBeInTheDocument()
    expect(steam.named('ajaxop')).toHaveLength(1)
    expect(steam.named('ajaxop')[0]!.url.searchParams.get('op')).toBe('allow')
  })

  it('declines a trade and can step back first', async () => {
    const steam = installSteam({
      getlist: () => page({ success: true, conf: [trade()] }),
      ajaxop: () => page({ success: true }),
    })
    seed(signedIn)
    const user = await openTrades()

    await waitFor(() => expect(button('Accept')).toBeEnabled())
    await user.click(button('Accept'))
    await user.click(button('Back'))
    await user.click(button('Decline'))
    await user.click(button('Yes, decline'))
    expect(await screen.findByText('Trade with Alice declined.')).toBeInTheDocument()
    expect(steam.named('ajaxop').map(call => call.url.searchParams.get('op'))).toEqual(['cancel'])
  })

  it('shows a refusal and never claims success', async () => {
    installSteam({
      getlist: () => page({ success: true, conf: [trade()] }),
      ajaxop: () => page({ success: false, message: 'Items are gone' }),
    })
    seed(signedIn)
    const user = await openTrades()

    await waitFor(() => expect(button('Accept')).toBeEnabled())
    await user.click(button('Accept'))
    await user.click(button('Yes, accept'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Items are gone')
    expect(screen.queryByText(/accepted\./)).not.toBeInTheDocument()
  })

  it('counts other confirmations without offering to answer them', async () => {
    installSteam({ getlist: () => page({ success: true, conf: [trade({ type: 6 })] }) })
    seed(signedIn)
    await openTrades()
    expect(await screen.findByText(/1 other confirmation waiting/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
  })

  it('asks to sign in when there is no session, and saves it but not the password', async () => {
    installSteam({
      GetPasswordRSAPublicKey: () =>
        api({ publickey_mod: 'c'.repeat(512), publickey_exp: '010001', timestamp: '7' }),
      BeginAuthSessionViaCredentials: () =>
        api({
          client_id: '1',
          request_id: 'r',
          steamid: STEAM_ID,
          allowed_confirmations: [{ confirmation_type: 3 }],
        }),
      UpdateAuthSessionWithSteamGuardCode: () => api({}),
      PollAuthSessionStatus: () => api({ refresh_token: 'new-refresh', access_token: FRESH }),
      getlist: () => page({ success: true, conf: [trade()] }),
    })
    seed({ identitySecret: IDENTITY, accountName: 'bob_login' })
    const user = await openTrades()

    expect(await screen.findByLabelText('Steam account name')).toHaveValue('bob_login')
    await user.type(screen.getByLabelText('Steam password'), 'hunter2')
    await user.click(button('Sign in'))

    expect(await screen.findByText('Alice')).toBeInTheDocument()
    expect(saved().confirmation).toMatchObject({
      steamId: STEAM_ID,
      session: { refreshToken: 'new-refresh', accessToken: FRESH },
    })
    expect(JSON.stringify(window.localStorage)).not.toContain('hunter2')
  })

  it('adds the keys to a token that was imported without them', async () => {
    installSteam({ getlist: () => page({ success: true, conf: [] }) })
    seed()
    const user = await openTrades()
    expect(screen.getByText(/only has the secret for codes/)).toBeInTheDocument()
    await user.click(button('Close'))

    await user.click(button('Add token'))
    const input = button('Add token').parentElement?.querySelector('input[type="file"]')
    const file = `{"shared_secret":"${SECRET}","identity_secret":"${IDENTITY}","Session":{"SteamID":${STEAM_ID}}}`
    await user.click(screen.getByRole('menuitem', { name: 'Import Steam maFile' }))
    await user.upload(
      input as HTMLInputElement,
      new File([file], 'a.json', { type: 'application/json' })
    )

    expect(await screen.findByText(/Trade confirmations for bob updated/)).toBeInTheDocument()
    expect(saved()).toMatchObject({
      id: 't',
      confirmation: { identitySecret: IDENTITY, steamId: STEAM_ID },
    })
  })
})
