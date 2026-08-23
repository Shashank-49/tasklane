import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools({
      // Console piping mirrors every browser console message into the terminal
      // (and server logs back into the browser). Left on, it echoes itself and
      // grows the dev-server log without bound — it reached 1.5GB in minutes.
      consolePiping: { enabled: false },
      enhancedLogs: { enabled: false },
    }),
    tailwindcss(),
    // SPA mode: the JWT lives in localStorage and every byte of data comes from
    // the FastAPI backend, so there is nothing for SSR to do here.
    tanstackStart({ spa: { enabled: true } }),
    viteReact(),
  ],
})

export default config
