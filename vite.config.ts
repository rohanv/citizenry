import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { anamSessionPlugin } from './vite.anam.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '')
  const anamKey = process.env.ANAM_API_KEY || env.ANAM_API_KEY
  return {
  plugins: [anamSessionPlugin(anamKey), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 4721,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4721,
  },
  }
})
