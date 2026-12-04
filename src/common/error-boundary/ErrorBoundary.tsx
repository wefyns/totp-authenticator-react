import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from 'src/common/button/Button'
import { VAULT_KEY } from 'src/lib/vault/storage'
import styles from './styles.module.css'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
  /** True after the first click on the destructive button. */
  resetArmed: boolean
}

/**
 * Keys that belong to this app. Other pages on the same origin (e.g. sibling projects on
 * a shared hosting domain) keep their storage untouched.
 */
function appStorageKeys(): string[] {
  const keys: string[] = []
  for (let index = 0; index < window.localStorage.length; index++) {
    const key = window.localStorage.key(index)
    if (key?.startsWith(VAULT_KEY)) keys.push(key)
  }
  return keys
}

/** Everything this app keeps in browser storage, as text, for the user to take away. */
function collectRawData(): string {
  const lines: string[] = []
  try {
    for (const key of appStorageKeys()) {
      lines.push(`${key}:\n${window.localStorage.getItem(key) ?? ''}`)
    }
  } catch {
    lines.push('Browser storage is not available.')
  }
  return lines.join('\n\n')
}

/**
 * Last line of defence: a rendering error replaces the page with a readable message
 * instead of a blank screen, and offers a way out that needs no developer tools.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetArmed: false }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The app failed to render:', error, info.componentStack)
  }

  private downloadData = (): void => {
    const url = URL.createObjectURL(new Blob([collectRawData()], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'totp-authenticator-data.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  private resetData = (): void => {
    if (!this.state.resetArmed) {
      this.setState({ resetArmed: true })
      return
    }
    try {
      appStorageKeys().forEach(key => window.localStorage.removeItem(key))
    } catch {
      // Reloading below still brings back a working, empty app.
    }
    window.location.reload()
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children

    return (
      <main className={styles.screen}>
        <section className={styles.card} role="alert">
          <h1 className={styles.title}>Something went wrong</h1>
          <p className={styles.text}>
            The app ran into an error and could not draw this screen. Your tokens are still in this
            browser. Download your data before trying anything else.
          </p>
          <pre className={styles.details}>{this.state.error.message}</pre>
          <div className={styles.actions}>
            <Button onClick={this.downloadData}>Download my data</Button>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Reload the app
            </Button>
            <Button variant="danger" onClick={this.resetData}>
              {this.state.resetArmed ? 'Click again to erase everything' : 'Erase data and restart'}
            </Button>
          </div>
        </section>
      </main>
    )
  }
}
