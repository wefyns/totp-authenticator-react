import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { LIMITS } from 'src/lib/totp/constants'
import type { Token } from 'src/lib/totp/types'
import { RFC_SECRET, token } from 'src/test/tokens'
import { TotpList } from './TotpList'

/**
 * The drag-and-drop library needs layout and pointer capture, which jsdom has neither of.
 * These stand-ins render the same children the real ones do and hand out the drag-end
 * callback, so the list's own handling of a finished drag can be exercised.
 */
const dragEnd = vi.hoisted(() => ({ handler: null as null | ((result: unknown) => void) }))

type RenderChildren = (
  provided: Record<string, unknown>,
  snapshot: { isDragging: boolean }
) => ReactNode

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({
    onDragEnd,
    children,
  }: {
    onDragEnd: (result: unknown) => void
    children: ReactNode
  }): ReactNode => {
    dragEnd.handler = onDragEnd
    return children
  },
  Droppable: ({ children }: { children: RenderChildren }): ReactNode =>
    children({ innerRef: () => {}, droppableProps: {}, placeholder: null }, { isDragging: false }),
  Draggable: ({ children }: { children: RenderChildren }): ReactNode =>
    children(
      { innerRef: () => {}, draggableProps: {}, dragHandleProps: { 'data-drag-handle': '' } },
      { isDragging: false }
    ),
}))

const github = token({ type: 'totp', label: 'GitHub', issuer: 'github.com', secret: RFC_SECRET })
const gitlab = token({ type: 'totp', label: 'GitLab', secret: 'JBSWY3DPEHPK3PXP' })
const bitbucket = token({ type: 'hotp', label: 'Bitbucket', secret: RFC_SECRET })
const steam = token({ type: 'steam', label: 'bob', secret: 'aGVsbG8gd29ybGQsIGhlbGxvIHdvcmxkIQ==' })

/** One second before the end of a 30-second step: the moment of the RFC 6238 test vectors. */
const NOW = 59_000

function renderList(tokens: Token[]) {
  const callbacks = {
    onMove: vi.fn(),
    onCopy: vi.fn(),
    onEdit: vi.fn(),
    onNextCode: vi.fn(),
    onRemoveRequest: vi.fn(),
  }
  render(<TotpList tokens={tokens} now={NOW} {...callbacks} />)
  return callbacks
}

/** The large clickable part of a row, which copies the code. The issuer may follow the name. */
const copyButton = (label: string): HTMLElement =>
  screen.getByRole('button', { name: new RegExp(`^Copy code for ${label}(\\s|$)`) })
const row = (label: string): HTMLElement => {
  const element = copyButton(label).closest('li')
  if (!element) throw new Error(`No row for ${label}`)
  return element
}
const inRow = (label: string, name: string): HTMLElement =>
  within(row(label)).getByRole('button', { name })
/** The last line of a row is the code. */
const codeShown = (label: string): string | null | undefined =>
  copyButton(label).lastElementChild?.textContent
const drop = (from: number, to: number | null): void =>
  act(() => {
    dragEnd.handler?.({
      source: { index: from },
      destination: to === null ? undefined : { index: to },
    })
  })

describe('TotpList', () => {
  it('shows every token with the code that is valid right now', () => {
    renderList([github, bitbucket, steam])

    // RFC 6238 (T = 59), RFC 4226 (counter 0) and the Steam reference code for the same second.
    expect(codeShown('GitHub')).toBe('287 082')
    expect(codeShown('Bitbucket')).toBe('755 224')
    expect(codeShown('bob')).toBe('YWW HH')
  })

  it('names each row and its controls for assistive technology', () => {
    renderList([github])

    expect(copyButton('GitHub')).toHaveAccessibleName('Copy code for GitHub (github.com)')
    expect(inRow('GitHub', 'Reorder GitHub')).toBeInTheDocument()
    expect(inRow('GitHub', 'Actions for GitHub')).toBeInTheDocument()
  })

  it('counts down to the end of the step for time-based codes', () => {
    renderList([github, bitbucket])

    expect(within(row('GitHub')).getByRole('timer')).toHaveAccessibleName('1 second left')
    expect(within(row('Bitbucket')).queryByRole('timer')).not.toBeInTheDocument()
  })

  it('marks Steam codes as such', () => {
    renderList([steam])

    expect(within(row('bob')).getByText('Steam')).toBeInTheDocument()
  })

  it('copies the code that is on screen', () => {
    const { onCopy } = renderList([github])

    fireEvent.click(copyButton('GitHub'))

    expect(onCopy).toHaveBeenCalledExactlyOnceWith(github, '287082')
  })

  it('offers copy and edit in the row menu, plus "next code" for counter-based tokens', () => {
    const { onEdit, onNextCode } = renderList([github, bitbucket])

    fireEvent.click(inRow('GitHub', 'Actions for GitHub'))
    expect(screen.getByRole('menuitem', { name: 'Copy code' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toBeInTheDocument()
    // A time-based token has no counter to move on.
    expect(screen.queryByRole('menuitem', { name: 'Next code' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(github)

    fireEvent.click(inRow('Bitbucket', 'Actions for Bitbucket'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Next code' }))
    expect(onNextCode).toHaveBeenCalledExactlyOnceWith(bitbucket)
  })

  it('moves a counter-based token on with the button next to its code', () => {
    const { onNextCode } = renderList([bitbucket])

    fireEvent.click(inRow('Bitbucket', 'Next code'))

    expect(onNextCode).toHaveBeenCalledExactlyOnceWith(bitbucket)
  })

  it('asks before a token is removed', () => {
    const { onRemoveRequest } = renderList([github])

    fireEvent.click(inRow('GitHub', 'Actions for GitHub'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }))

    expect(onRemoveRequest).toHaveBeenCalledExactlyOnceWith(github)
  })

  it('stops at the top of the counter range', () => {
    const exhausted = token({
      type: 'hotp',
      label: 'Old',
      secret: RFC_SECRET,
      counter: LIMITS.maxCounter,
    })
    renderList([exhausted])

    expect(inRow('Old', 'Next code')).toBeDisabled()
    fireEvent.click(inRow('Old', 'Actions for Old'))
    expect(screen.getByRole('menuitem', { name: 'Next code' })).toBeDisabled()
  })

  it('reports where a dragged token was dropped', () => {
    const { onMove } = renderList([github, gitlab, bitbucket])

    drop(0, 2)

    expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 2)
  })

  it('ignores a drop on the same spot or outside the list', () => {
    const { onMove } = renderList([github, gitlab])

    drop(1, 1)
    drop(1, null)

    expect(onMove).not.toHaveBeenCalled()
  })
})
