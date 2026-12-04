import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dropdown } from './Dropdown'
import { DropdownCheckboxItem, DropdownFileItem, DropdownItem } from './DropdownItems'

interface SubjectProps {
  onSelect: () => void
  onFile: (file: File) => void
  onToggle: () => void
}

function Subject({ onSelect, onFile, onToggle }: SubjectProps) {
  return (
    <div>
      <button>Before</button>
      <Dropdown label="Actions" icon={<span aria-hidden="true">☰</span>}>
        <DropdownItem onSelect={onSelect}>Edit</DropdownItem>
        <DropdownFileItem accept=".json,application/json" onFile={onFile}>
          Import
        </DropdownFileItem>
        <DropdownCheckboxItem checked onToggle={onToggle}>
          Dark theme
        </DropdownCheckboxItem>
      </Dropdown>
      <button>After</button>
    </div>
  )
}

function renderSubject(overrides: Partial<SubjectProps> = {}): SubjectProps {
  const props: SubjectProps = {
    onSelect: vi.fn(),
    onFile: vi.fn(),
    onToggle: vi.fn(),
    ...overrides,
  }
  render(<Subject {...props} />)
  return props
}

const trigger = (): HTMLElement => screen.getByRole('button', { name: 'Actions' })
const checkbox = (): HTMLElement => screen.getByRole('menuitemcheckbox', { name: 'Dark theme' })
const after = (): HTMLElement => screen.getByRole('button', { name: 'After' })

/** The menu's own file input, which sits next to the trigger rather than inside the menu. */
function fileInput(): HTMLInputElement {
  const input = trigger().parentElement?.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('The menu has no file input')
  return input
}

/** Keeps the native file picker from being opened; jsdom has none. */
function silenceFilePicker(): void {
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
}

describe('Dropdown', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stays closed until the trigger is used', async () => {
    renderSubject()
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await userEvent.click(trigger())
    expect(screen.getByRole('menu', { name: 'Actions' })).toBeInTheDocument()
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
  })

  it('closes after an item was chosen, runs it once and returns focus to the trigger', async () => {
    const { onSelect } = renderSubject()

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))

    expect(onSelect).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('closes with a click outside', async () => {
    renderSubject()
    await userEvent.click(trigger())
    await userEvent.click(after())

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes with Escape from the trigger as well as from the menu', async () => {
    // Clicking the trigger leaves focus on it, so Escape has to work from there too.
    const user = userEvent.setup()
    renderSubject()

    await user.click(trigger())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()

    trigger().focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('opens with the arrow keys and goes straight to the first or last item', async () => {
    const user = userEvent.setup()
    renderSubject()

    trigger().focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus()

    await user.keyboard('{Escape}')
    await user.keyboard('{ArrowUp}')
    expect(checkbox()).toHaveFocus()
  })

  it('moves through the items with the arrow keys, wrapping around', async () => {
    const user = userEvent.setup()
    renderSubject()
    const item = (name: string): HTMLElement => screen.getByRole('menuitem', { name })
    trigger().focus()
    await user.keyboard('{ArrowDown}')

    await user.keyboard('{ArrowDown}')
    expect(item('Import')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(checkbox()).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(item('Edit')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(checkbox()).toHaveFocus()
    await user.keyboard('{Home}')
    expect(item('Edit')).toHaveFocus()
    await user.keyboard('{End}')
    expect(checkbox()).toHaveFocus()
  })

  it('closes when focus leaves it, but not while focus moves inside', async () => {
    renderSubject()
    await userEvent.click(trigger())
    const item = (name: string): HTMLElement => screen.getByRole('menuitem', { name })

    fireEvent.focusOut(item('Edit'), { relatedTarget: item('Import') })
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.focusOut(item('Import'), { relatedTarget: after() })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('reports the state of a checkbox item and toggles it', async () => {
    const { onToggle } = renderSubject()

    await userEvent.click(trigger())
    expect(checkbox()).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(checkbox())

    expect(onToggle).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('opens the file picker with the accepted file types', async () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    renderSubject()

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: 'Import' }))

    expect(clickSpy).toHaveBeenCalledOnce()
    expect(clickSpy.mock.instances[0]).toBe(fileInput())
    expect(fileInput()).toHaveAttribute('accept', '.json,application/json')
    // The picker is used instead of the menu, never on top of it.
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('passes the chosen file on and accepts the same file again later', async () => {
    silenceFilePicker()
    const { onFile } = renderSubject()
    const file = new File(['{}'], 'backup.json', { type: 'application/json' })

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: 'Import' }))
    fireEvent.change(fileInput(), { target: { files: [file] } })
    expect(onFile).toHaveBeenCalledExactlyOnceWith(file)
    // The input is cleared, or a browser would ignore the very same file next time.
    expect(fileInput()).toHaveValue('')

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: 'Import' }))
    fireEvent.change(fileInput(), { target: { files: [file] } })
    expect(onFile).toHaveBeenCalledTimes(2)
  })

  it('does nothing when the picker is dismissed', async () => {
    silenceFilePicker()
    const { onFile } = renderSubject()

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: 'Import' }))
    fireEvent.change(fileInput(), { target: { files: [] } })

    expect(onFile).not.toHaveBeenCalled()
  })
})
