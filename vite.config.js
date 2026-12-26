import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  optimizeDeps: {
    entries: ['index.html']
  },
  server: {
    port: 5173,
    open: false,
    watch: {
      ignored: ['**/assests/**']
    },
    fs: {
      allow: ['.']
    }
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0
  }
});
