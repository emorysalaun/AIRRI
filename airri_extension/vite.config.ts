
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/content.ts',
      name: 'AIRRI',
      formats: ['iife'],
      fileName: () => 'content.js'
    },
    outDir: 'dist',
    emptyOutDir: true,
    minify: false
  }
});
