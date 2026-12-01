import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], charts: ['recharts'], motion: ['framer-motion'] },
      },
    },
  },
  server: {
    port: 5173,
    host: true, // reachable from your phone on the same Wi-Fi
    proxy: { '/api': { target: process.env.VITE_API_URL || 'http://localhost:5000', changeOrigin: true } },
  },
});
