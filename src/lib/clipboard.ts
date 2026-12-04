/**
 * Copies text to the clipboard. Returns whether it worked.
 *
 * Uses the async Clipboard API on secure origins and falls back to `execCommand` elsewhere
 * (e.g. when the app is served over plain HTTP in a local network).
 */
export async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to the legacy path, e.g. when the page is not focused.
    }
  }
  return copyTextLegacy(text)
}

function copyTextLegacy(text: string): boolean {
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.top = '0'
  field.style.opacity = '0'

  const selection = document.getSelection()
  const previousRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null

  document.body.appendChild(field)
  field.select()
  field.setSelectionRange(0, text.length)

  let copied: boolean
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }

  field.remove()
  if (previousRange) {
    selection?.removeAllRanges()
    selection?.addRange(previousRange)
  }
  return copied
}
