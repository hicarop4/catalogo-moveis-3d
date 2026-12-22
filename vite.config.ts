import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base relativa: a pasta dist funciona em qualquer subcaminho.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // O 3D fica num arquivo separado, baixado só ao abrir um móvel.
  build: { chunkSizeWarningLimit: 1300 },
})
