import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createToken, toTokenInput, type TokenInput } from 'src/lib/totp/token'
import { RFC_SECRET, token } from 'src/test/tokens'
import { TokenForm } from './TokenForm'

const account = (): HTMLElement => screen.getByLabelText('Account')
const secret = (): HTMLElement => screen.getByLabelText('Secret key')
const submit = (): HTMLElement => screen.getByRole('button', { name: 'Add token' })

function renderForm(initial?: TokenInput) {
  const user = userEvent.setup()
  const onSave = vi.fn(createToken)
  const onCancel = vi.fn()
  render(
    <TokenForm initial={initial} submitLabel="Add token" onSave={onSave} onCancel={onCancel} />
  )
  return { user, onSave, onCancel }
}

describe('TokenForm', () => {
  it('hands the typed values over and leaves the judging to onSave', async () => {
    const { user, onSave } = renderForm()

    await user.type(account(), 'GitHub')
    await user.type(screen.getByLabelText('Issuer'), 'github.com')
    await user.type(secret(), 'jbsw y3dp ehpk 3pxp')
    await user.click(submit())

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      type: 'totp',
      label: 'GitHub',
      issuer: 'github.com',
      secret: 'jbsw y3dp ehpk 3pxp',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    })
    // Spaces and lower case in the key are fine.
    expect(onSave.mock.results[0]?.value).toMatchObject({
      ok: true,
      token: { secret: 'JBSWY3DPEHPK3PXP' },
    })
  })

  it('puts the error next to the field it concerns and moves focus there', async () => {
    const { user } = renderForm()

    await user.click(submit())

    expect(screen.getByText('Enter an account name or an issuer.')).toBeInTheDocument()
    expect(account()).toHaveFocus()
    expect(account()).toHaveAttribute('aria-invalid', 'true')
    expect(account()).toHaveAccessibleDescription('Enter an account name or an issuer.')
  })

  it('keeps what was typed when the token is not accepted', async () => {
    const { user, onSave } = renderForm()
    await user.type(account(), 'GitHub')
    await user.type(secret(), 'not a key!')
    await user.click(submit())

    expect(onSave.mock.results[0]?.value).toMatchObject({ ok: false, field: 'secret' })
    expect(screen.getByText(/does not look like a valid secret key/)).toBeInTheDocument()
    expect(account()).toHaveValue('GitHub')
    expect(secret()).toHaveValue('not a key!')
    expect(secret()).toHaveFocus()
  })

  it('clears an error as soon as its field is edited', async () => {
    const { user } = renderForm()
    await user.click(submit())
    expect(account()).toHaveAttribute('aria-invalid', 'true')

    await user.type(account(), 'G')

    expect(account()).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText('Enter an account name or an issuer.')).not.toBeInTheDocument()
  })

  it('opens the advanced settings when the problem lies inside them', async () => {
    const { user } = renderForm()
    await user.type(account(), 'GitHub')
    await user.type(secret(), 'JBSWY3DPEHPK3PXP')
    const summary = screen.getByText('Advanced settings')
    const details = summary.closest('details')
    if (!details) throw new Error('The advanced settings are not a <details> element')

    await user.click(summary)
    const period = screen.getByLabelText('Period (seconds)')
    await user.clear(period)
    await user.type(period, '0')
    // The user may well fold the settings away again before saving.
    await user.click(summary)
    expect(details).not.toHaveAttribute('open')

    await user.click(submit())

    expect(details).toHaveAttribute('open')
    expect(
      screen.getByText('Period must be a whole number of seconds from 1 to 86400.')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Period (seconds)')).toHaveFocus()
  })

  it('asks for period or counter depending on the type', async () => {
    const { user } = renderForm()
    expect(screen.getByLabelText('Period (seconds)')).toBeInTheDocument()
    expect(screen.queryByLabelText('Counter')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Type'), 'hotp')

    expect(screen.queryByLabelText('Period (seconds)')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Counter')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Type'), 'steam')

    expect(screen.queryByText('Advanced settings')).not.toBeInTheDocument()
    expect(secret()).toHaveAccessibleDescription(/Steam Guard shared secret/)
  })

  it('starts from the given values when editing', async () => {
    const hotp = token({
      type: 'hotp',
      label: 'GitHub',
      issuer: 'github.com',
      secret: RFC_SECRET,
      digits: 8,
      counter: 3,
    })
    const { user, onSave } = renderForm(toTokenInput(hotp))

    expect(account()).toHaveValue('GitHub')
    expect(screen.getByLabelText('Issuer')).toHaveValue('github.com')
    expect(secret()).toHaveValue(RFC_SECRET)
    expect(screen.getByLabelText('Type')).toHaveValue('hotp')
    expect(screen.getByLabelText('Digits')).toHaveValue('8')
    expect(screen.getByLabelText('Counter')).toHaveValue('3')

    await user.click(submit())

    expect(onSave).toHaveBeenCalledExactlyOnceWith(toTokenInput(hotp))
  })

  it('keeps an unusual number of digits that came from an import selectable', () => {
    const nine = token({ type: 'totp', label: 'Nine', secret: RFC_SECRET, digits: 9 })
    renderForm(toTokenInput(nine))

    expect(screen.getByLabelText('Digits')).toHaveValue('9')
    expect(screen.getByRole('option', { name: '9' })).toBeInTheDocument()
  })

  it('leaves without saving on cancel', async () => {
    const { user, onSave, onCancel } = renderForm()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
  })
})
