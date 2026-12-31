import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const buildStamp = Date.now().toString(36)

export default defineConfig({
  root: fileURLToPath(new URL('./src', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  define: {
    'import.meta.env.IDIOM_ART_TERMS': JSON.stringify(
      readdirSync(new URL('./public/idiom-art/', import.meta.url))
        .filter(name => name.endsWith('.webp')).map(name => name.slice(0, -5)).sort()
    ),
  },
  plugins: [react(), tailwindcss()],
  base: '/chinese/',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-[hash]-${buildStamp}.js`,
        chunkFileNames: `assets/[name]-[hash]-${buildStamp}.js`,
        assetFileNames: `assets/[name]-[hash]-${buildStamp}[extname]`,
      },
    },
  },
})
