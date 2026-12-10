import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@supabase')) {
            return 'vendor-supabase';
          }
          if (id.includes('node_modules/lucide')) {
            return 'vendor-icons';
          }
          if (id.includes('/src/data/ktp-database')) {
            return 'data-ktp';
          }
        },
      },
    },
  },
});
