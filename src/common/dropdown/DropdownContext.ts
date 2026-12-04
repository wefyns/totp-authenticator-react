import { createContext, useContext } from 'react'

export interface DropdownApi {
  /** Closes the menu and moves focus back to its trigger. */
  close: () => void
  /**
   * Opens the file picker. The menu closes right away and `onFile` is called once a
   * file is chosen; nothing happens when the picker is dismissed.
   */
  pickFile: (accept: string, onFile: (file: File) => void) => void
}

export const DropdownContext = createContext<DropdownApi | null>(null)

export function useDropdown(): DropdownApi {
  const api = useContext(DropdownContext)
  if (!api) throw new Error('Dropdown items must be rendered inside a <Dropdown>.')
  return api
}
