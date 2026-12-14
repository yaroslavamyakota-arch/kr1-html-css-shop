import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../react-dist',
    emptyOutDir: true,
    rollupOptions: {
      input: 'src/main.jsx',
      output: {
        entryFileNames: 'plantfuel-react.js',
        assetFileNames: 'plantfuel-react.[ext]',
        chunkFileNames: 'chunks/[name].js'
      }
    }
  }
});
