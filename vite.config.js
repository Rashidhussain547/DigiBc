import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' => GitHub Pages / Netlify / Vercel, har jagah chalega
export default defineConfig({
  base: './',
  plugins: [react()],
})
