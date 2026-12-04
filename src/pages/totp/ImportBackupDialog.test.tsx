import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RFC_SECRET, token } from 'src/test/tokens'
import { ImportBackupDialog, type PendingImport } from './ImportBackupDialog'

const pending = (count: number, rejected = 0): PendingImport => {
  const tokens = Array.from({ length: count }, (_, index) =>
    token({ type: 'totp', label: `Token ${index}`, secret: RFC_SECRET })
  )
  return { filename: 'backup.json', tokens, rejected }
}

function renderDialog(props: Partial<Parameters<typeof ImportBackupDialog>[0]> = {}) {
  const onAdd = vi.fn()
  const onReplace = vi.fn()
  const onCancel = vi.fn()
  render(
    <ImportBackupDialog
      pending={null}
      existingCount={0}
      onAdd={onAdd}
      onReplace={onReplace}
      onCancel={onCancel}
      {...props}
    />
  )
  return { onAdd, onReplace, onCancel }
}

describe('ImportBackupDialog', () => {
  it('explains both ways of importing and names the count on the button', () => {
    renderDialog({ pending: pending(3), existingCount: 2 })

    const dialog = screen.getByRole('dialog', { name: 'Import backup' })
    expect(dialog).toHaveTextContent('backup.json contains 3 readable tokens.')
    expect(dialog).toHaveTextContent('Add keeps your 2 current tokens')
    expect(dialog).toHaveTextContent('Replace all removes every current token')
    expect(within(dialog).getByRole('button', { name: 'Add 3 tokens' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Replace all' })).toBeInTheDocument()
  })

  it('uses the singular where it belongs and mentions skipped records', () => {
    renderDialog({ pending: pending(1, 2), existingCount: 1 })

    const dialog = screen.getByRole('dialog', { name: 'Import backup' })
    expect(dialog).toHaveTextContent(
      'contains one readable token, plus 2 records that could not be read'
    )
    expect(dialog).toHaveTextContent('Add keeps your current token')
    expect(within(dialog).getByRole('button', { name: 'Add token' })).toBeInTheDocument()
  })

  it('has each button do exactly one thing', () => {
    const { onAdd, onReplace, onCancel } = renderDialog({ pending: pending(2) })
    const dialog = within(screen.getByRole('dialog', { name: 'Import backup' }))

    // Picking the file alone changes nothing; so does cancelling.
    expect(onAdd).not.toHaveBeenCalled()
    expect(onReplace).not.toHaveBeenCalled()

    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onAdd).not.toHaveBeenCalled()

    fireEvent.click(dialog.getByRole('button', { name: 'Replace all' }))
    expect(onReplace).toHaveBeenCalledOnce()
    expect(onAdd).not.toHaveBeenCalled()

    fireEvent.click(dialog.getByRole('button', { name: 'Add 2 tokens' }))
    expect(onAdd).toHaveBeenCalledOnce()
    expect(onReplace).toHaveBeenCalledOnce()
  })

  it('renders nothing while there is nothing to import', () => {
    renderDialog()
    expect(screen.queryByRole('dialog', { name: 'Import backup' })).not.toBeInTheDocument()
  })
})
