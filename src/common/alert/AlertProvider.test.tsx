import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAlert } from './AlertContext'
import { AlertProvider } from './AlertProvider'

function Controls({ undo }: { undo: () => void }) {
  const alert = useAlert()
  return (
    <>
      <button onClick={() => alert.success('Token added.')}>success</button>
      <button onClick={() => alert.error('Copying failed.')}>error</button>
      <button
        onClick={() => alert.info('Token removed.', { action: { label: 'Undo', onClick: undo } })}
      >
        with undo
      </button>
      <button onClick={() => alert.info('Backup exported.', { duration: 1000 })}>short</button>
    </>
  )
}

function renderProvider() {
  const undo = vi.fn()
  render(
    <AlertProvider>
      <Controls undo={undo} />
    </AlertProvider>
  )
  return { undo }
}

const click = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }))
}

describe('AlertProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a toast that disappears by itself after four seconds', () => {
    renderProvider()
    click('success')
    expect(screen.getByText('Token added.')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(3999)
    })
    expect(screen.getByText('Token added.')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Token added.')).not.toBeInTheDocument()
  })

  it('honours a custom duration', () => {
    renderProvider()
    click('short')
    act(() => {
      vi.advanceTimersByTime(999)
    })
    expect(screen.getByText('Backup exported.')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Backup exported.')).not.toBeInTheDocument()
  })

  it('keeps a toast with an action twice as long and runs the action when it is clicked', () => {
    const { undo } = renderProvider()
    click('with undo')

    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByText('Token removed.')).toBeInTheDocument()

    click('Undo')
    expect(undo).toHaveBeenCalledOnce()
    expect(screen.queryByText('Token removed.')).not.toBeInTheDocument()
  })

  it('replaces a repeated message instead of stacking copies', () => {
    renderProvider()
    click('success')
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    click('success')

    expect(screen.getAllByText('Token added.')).toHaveLength(1)
    // The replacement comes with a fresh timer.
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByText('Token added.')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.queryByText('Token added.')).not.toBeInTheDocument()
  })

  it('times each toast separately', () => {
    // One shared timer used to let one toast vanish early, or clear all of them at once.
    renderProvider()
    click('success')
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    click('error')

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.queryByText('Token added.')).not.toBeInTheDocument()
    expect(screen.getByText('Copying failed.')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.queryByText('Copying failed.')).not.toBeInTheDocument()
  })

  it('pauses the countdown while the toast is hovered', () => {
    renderProvider()
    click('success')
    const toast = screen.getByText('Token added.')

    fireEvent.mouseEnter(toast)
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByText('Token added.')).toBeInTheDocument()

    fireEvent.mouseLeave(toast)
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.queryByText('Token added.')).not.toBeInTheDocument()
  })

  it('can be dismissed by hand', () => {
    renderProvider()
    click('error')
    click('Dismiss notification')
    expect(screen.queryByText('Copying failed.')).not.toBeInTheDocument()
  })

  it('announces messages politely, without interrupting', () => {
    renderProvider()
    click('success')
    expect(screen.getByText('Token added.').closest('[aria-live]')).toHaveAttribute(
      'aria-live',
      'polite'
    )
  })
})
