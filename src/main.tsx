import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/open-sans/wght.css'
import { migrateLegacyTheme, readThemePreference } from 'src/lib/theme'
import App from './App'
import './styles/global.css'

migrateLegacyTheme()
document.documentElement.setAttribute('data-theme', readThemePreference() ?? 'dark')

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element to render into.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
