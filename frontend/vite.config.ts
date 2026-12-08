import { heyApiPlugin } from '@hey-api/vite-plugin';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    solid({ start: true, extensions: ['.jsx', '.tsx'], diagnostics: true, ssr: false }),
    tailwindcss(),
    heyApiPlugin({
      config: {
        input: 'http://localhost:8000/openapi.json',
        output: 'src/api',
      },
    }),
  ],
  server: {
    port: 3000,
  },
  build: {
    target: 'esnext',
    assetsInlineLimit: 0,
  },
});
