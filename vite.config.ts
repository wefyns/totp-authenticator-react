import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** `vite build --mode extension`: the same app, packed as a Chrome extension. */
const EXTENSION_FILES = ['manifest.json', 'background.js', 'icon-128.png']

function extensionFiles(): Plugin {
  return {
    name: 'extension-files',
    apply: 'build',
    generateBundle() {
      for (const fileName of EXTENSION_FILES) {
        const source = readFileSync(new URL(`./extension/${fileName}`, import.meta.url))
        this.emitFile({ type: 'asset', fileName, source })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'extension' ? [extensionFiles()] : [])],
  build: { outDir: mode === 'extension' ? 'dist-extension' : 'dist' },
  resolve: {
    alias: {
      src: fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 3000,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
}))
