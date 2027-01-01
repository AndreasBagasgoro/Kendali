import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Di produksi, Vercel yang meneruskan /api; lihat vercel.json.
const api = process.env.API_ORIGIN ?? 'http://localhost:3000'

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Paket di dalam repo ini berbentuk CommonJS, jadi perlu diubah dulu untuk browser.
  optimizeDeps: { include: ['@kendali/shared-schema'] },
  server: { proxy: { '/api': api } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.tsx'],
    setupFiles: ['./test/setup.ts'],
    server: { deps: { external: [/packages\/shared-schema\//] } },
  },
})
