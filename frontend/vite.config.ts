import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [solid({ start: true, diagnostics: true, ssr: false }), tailwindcss(),
  ],
  server: {
    port: 3000,
    proxy: {
      "/api": { target: "http://127.0.0.1:8000",  },
      "/ws": { target: "ws://127.0.0.1:8000", ws: true,  },
    },
  },
  build: {
    target: 'esnext',
    assetsInlineLimit: 0,
  },
});
