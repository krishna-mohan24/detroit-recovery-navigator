import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// fs.allow '..': the mock claim lives in ../tasks/demo_claim.json (the shared contract)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, fs: { allow: ['..'] } },
})
