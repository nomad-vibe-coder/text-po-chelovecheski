import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Базовый путь относительный: приложение грузится и из Electron (file://),
// и из Capacitor (https://localhost). Абсолютный base сломал бы обе оболочки.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    css: false,
  },
});