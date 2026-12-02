import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Two entry points (EN + FR) sharing one theme/JS bundle; relative base so dist/ works offline from any folder.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        fr: resolve(import.meta.dirname, 'fr.html'),
      },
    },
  },
})
