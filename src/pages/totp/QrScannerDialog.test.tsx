import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createToken, type TokenValidation } from 'src/lib/totp/token'
import { RFC_SECRET, token } from 'src/test/tokens'
import { QrScannerDialog } from './QrScannerDialog'

const KEY_URI = 'otpauth://totp/GitHub:alice?secret=JBSWY3DPEHPK3PXP&issuer=GitHub'
const DROPZONE_NAME = 'Choose an image with a QR code'
const sample = token({ type: 'totp', label: 'Sample', secret: RFC_SECRET })

const linkField = (): HTMLElement => screen.getByLabelText('Or paste an otpauth:// link')

function renderScanner() {
  const user = userEvent.setup()
  const onSave = vi.fn(createToken)
  const onClose = vi.fn()
  const view = render(<QrScannerDialog open onClose={onClose} onSave={onSave} />)
  return { user, onSave, onClose, view }
}

describe('QrScannerDialog', () => {
  it('reads a pasted otpauth link and offers the token for a check before saving', async () => {
    const { user, onSave } = renderScanner()

    await user.type(linkField(), KEY_URI)
    await user.click(screen.getByRole('button', { name: 'Read' }))

    expect(
      screen.getByText('QR code recognized. Check the details, then save.')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Issuer')).toHaveValue('GitHub')
    expect(screen.getByLabelText('Account')).toHaveValue('alice')
    expect(screen.getByLabelText('Secret key')).toHaveValue('JBSWY3DPEHPK3PXP')

    await user.click(screen.getByRole('button', { name: 'Add token' }))

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      type: 'totp',
      label: 'alice',
      issuer: 'GitHub',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    })
  })

  it('explains that something is not an account key, and quotes what it was', async () => {
    const { user, onSave } = renderScanner()

    await user.type(linkField(), 'https://example.com/login')
    await user.click(screen.getByRole('button', { name: 'Read' }))

    const message = screen.getByRole('alert')
    expect(message).toHaveTextContent('This QR code does not contain an account key.')
    expect(message).toHaveTextContent('https://example.com/login')
    // There is nothing to check, let alone to save.
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('explains a link whose key is missing or unreadable', async () => {
    const { user } = renderScanner()

    await user.type(linkField(), 'otpauth://totp/GitHub:alice')
    await user.click(screen.getByRole('button', { name: 'Read' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The link has no secret key.')

    await user.clear(linkField())
    await user.type(linkField(), 'otpauth://totp/GitHub:alice?secret=%%%')
    await user.click(screen.getByRole('button', { name: 'Read' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The secret key in the link cannot be read.'
    )
  })

  it('has nothing to read until a link is entered', () => {
    renderScanner()

    expect(screen.getByRole('button', { name: 'Read' })).toBeDisabled()
    expect(screen.getByRole('button', { name: DROPZONE_NAME })).toBeInTheDocument()
  })

  it('returns to the scanner when the check is cancelled', async () => {
    const { user, onSave } = renderScanner()
    await user.type(linkField(), KEY_URI)
    await user.click(screen.getByRole('button', { name: 'Read' }))

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: DROPZONE_NAME })).toBeInTheDocument()
  })

  it('starts over when it is closed and opened again', async () => {
    const { user, view } = renderScanner()
    await user.type(linkField(), KEY_URI)
    const accept = (): TokenValidation => ({ ok: true, token: sample })

    view.rerender(<QrScannerDialog open={false} onClose={() => {}} onSave={accept} />)
    view.rerender(<QrScannerDialog open onClose={() => {}} onSave={accept} />)

    expect(linkField()).toHaveValue('')
  })
})
