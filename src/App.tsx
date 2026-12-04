import type { ReactElement } from 'react'
import { AlertProvider, ErrorBoundary } from 'src/common'
import { TotpPage } from 'src/pages/totp/TotpPage'

export default function App(): ReactElement {
  return (
    <ErrorBoundary>
      <AlertProvider>
        <TotpPage />
      </AlertProvider>
    </ErrorBoundary>
  )
}
