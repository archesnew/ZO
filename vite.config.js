import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { openCityStore } from './server/store.js'

function cityWorld() {
  function mount(server) {
    const city = openCityStore()
    server.middlewares.use(city.middleware)
    server.httpServer?.once('close', city.close)
  }
  return { name: 'city-world', configureServer: mount, configurePreviewServer: mount }
}

// https://vite.dev/config/
export default defineConfig({
  server: { fs: { deny: ['**/.env*', '**/.git/**', '**/*.{crt,pem}', '**/.city-data/**'] } },
  plugins: [
    cityWorld(),
    tailwindcss(),
    react()
  ],
})
