import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'safari16',
    sourcemap: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 5500
  },
  server: {
    host: true,
    port: 5173
  }
});
