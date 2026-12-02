import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // DEV_API_TARGET has no VITE_ prefix on purpose: it is used here only and never reaches the bundle.
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const apiTarget = fileEnv.DEV_API_TARGET || 'http://localhost:8000'

  return {
    plugins: [react()],
    server: {
      port: 3000,
      // Same-origin /api in dev: VITE_API_URL=http://localhost:3000 and Vite forwards /api to the configured backend.
      proxy: { '/api': { target: apiTarget, changeOrigin: true, secure: true } },
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run)\//.test(id)) return 'vendor-react'
            if (id.includes('@tanstack')) return 'vendor-query'
            if (id.includes('lucide-react')) return 'vendor-icons'
            return undefined
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      css: false,
      setupFiles: ['./src/test/setup.js'],
      include: ['src/**/*.{test,spec}.{js,jsx}'],
      // Only the three public variables exist in tests too. VITE_API_URL is the origin only (no /api/v1).
      env: { VITE_API_URL: 'http://localhost:5173', VITE_GOOGLE_CLIENT_ID: '', VITE_APP_ENV: 'test' },
    },
  }
})
