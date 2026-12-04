import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'
import { Dialog } from './Dialog'

function Subject({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title="Add token" onClose={onClose} footer={<button>Footer action</button>}>
      <input aria-label="Name" />
    </Dialog>
  )
}

const element = (): HTMLDialogElement => {
  const dialog = document.querySelector('dialog')
  if (!dialog) throw new Error('No dialog was rendered')
  return dialog
}

describe('Dialog', () => {
  it('renders nothing while closed', () => {
    const onClose = vi.fn()
    const { container } = render(<Subject open={false} onClose={onClose} />)

    expect(container.querySelector('dialog')).not.toHaveAttribute('open')
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
    expect(screen.queryByText('Footer action')).not.toBeInTheDocument()
  })

  it('names itself after its title and mounts its content when open', () => {
    render(<Subject open onClose={() => {}} />)

    expect(screen.getByRole('dialog', { name: 'Add token' })).toBe(element())
    expect(element()).toHaveAttribute('open')
    expect(screen.getByLabelText('Name')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Footer action' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Add token' })).toBeInTheDocument()
  })

  it('unmounts its content when it closes, so forms start fresh next time', () => {
    const { rerender } = render(<Subject open onClose={() => {}} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'typed earlier' } })

    rerender(<Subject open={false} onClose={() => {}} />)
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()

    rerender(<Subject open onClose={() => {}} />)
    expect(screen.getByLabelText('Name')).toHaveValue('')
  })

  it('closes through its close button', () => {
    const onClose = vi.fn()
    render(<Subject open onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes with Escape', () => {
    // The browser turns Escape into a "cancel" event on the dialog.
    const onClose = vi.fn()
    render(<Subject open onClose={onClose} />)

    fireEvent(element(), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes when the backdrop is clicked, but not for clicks inside', () => {
    const onClose = vi.fn()
    render(<Subject open onClose={onClose} />)

    fireEvent.click(screen.getByLabelText('Name'))
    fireEvent.click(screen.getByRole('button', { name: 'Footer action' }))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(element())
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('ConfirmDialog', () => {
  it('offers cancel and confirm as two separate actions', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Remove token?"
        message="You could be locked out."
        confirmLabel="Remove"
        danger
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )

    const dialog = screen.getByRole('dialog', { name: 'Remove token?' })
    expect(dialog).toHaveTextContent('You could be locked out.')
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('runs the confirmation only when it is chosen', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Remove token?"
        message="You could be locked out."
        confirmLabel="Remove"
        danger
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    )

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})
