import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'
import { RFC_SECRET, token } from 'src/test/tokens'
import { ErrorBoundary } from './ErrorBoundary'

const github = token({ type: 'totp', label: 'GitHub', secret: RFC_SECRET })

function Bomb({ explode }: { explode: boolean }): ReactElement {
  if (explode) throw new Error('boom')
  return <p>Content</p>
}

function renderBoundary(explode: boolean): void {
  render(
    <ErrorBoundary>
      <Bomb explode={explode} />
    </ErrorBoundary>
  )
}

describe('ErrorBoundary', () => {
  let reload: ReturnType<typeof vi.fn>
  let downloads: Blob[]
  let anchorClick: MockInstance<HTMLAnchorElement['click']>

  beforeEach(() => {
    window.localStorage.clear()
    // jsdom cannot reload a page; the call is all that matters here.
    reload = vi.fn()
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload },
      configurable: true,
    })
    downloads = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation(data => {
      if (data instanceof Blob) downloads.push(data)
      return 'blob:download'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    // React reports every caught rendering error on the console; that noise is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('leaves healthy children alone', () => {
    renderBoundary(false)
    expect(screen.getByText('Content')).toBeInTheDocument()
  })

  it('replaces a crash with a readable screen that keeps the error', () => {
    // Before, any rendering error left nothing but a blank page.
    renderBoundary(true)

    const alertBox = screen.getByRole('alert')
    expect(alertBox).toHaveTextContent('Something went wrong')
    expect(alertBox).toHaveTextContent('boom')
    expect(screen.queryByText('Content')).not.toBeInTheDocument()
  })

  it('lets the user take their tokens along as a text file', async () => {
    renderBoundary(true)
    window.localStorage.setItem('totps', JSON.stringify({ version: 2, tokens: [github] }))
    window.localStorage.setItem('totps.rejected.2026-01-01', '[{"broken":true}]')
    window.localStorage.setItem('someone-elses-app', 'keep out')

    fireEvent.click(screen.getByRole('button', { name: 'Download my data' }))

    expect(downloads).toHaveLength(1)
    const text = await downloads[0]?.text()
    expect(text).toContain(JSON.stringify({ version: 2, tokens: [github] }))
    expect(text).toContain('[{"broken":true}]')
    expect(text).not.toContain('keep out')

    expect(anchorClick).toHaveBeenCalledOnce()
    const link = anchorClick.mock.instances[0]
    expect(link).toHaveAttribute('download', 'totp-authenticator-data.txt')
    expect(link).toHaveAttribute('href', 'blob:download')
  })

  it('reloads the app on request', () => {
    renderBoundary(true)
    fireEvent.click(screen.getByRole('button', { name: 'Reload the app' }))

    expect(reload).toHaveBeenCalledOnce()
  })

  it('erases only this app, and only after a second click', () => {
    window.localStorage.setItem('totps', '[]')
    window.localStorage.setItem('totps.theme', 'dark')
    window.localStorage.setItem('someone-elses-app', 'keep')
    renderBoundary(true)

    // The first click only arms the button.
    fireEvent.click(screen.getByRole('button', { name: 'Erase data and restart' }))
    expect(window.localStorage.getItem('totps')).toBe('[]')
    expect(reload).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Click again to erase everything' }))
    expect(window.localStorage.getItem('totps')).toBeNull()
    expect(window.localStorage.getItem('totps.theme')).toBeNull()
    // Storage belongs to the whole origin, which other pages may share.
    expect(window.localStorage.getItem('someone-elses-app')).toBe('keep')
    expect(reload).toHaveBeenCalledOnce()
  })
})
