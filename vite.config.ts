import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
    // Version à partager : un seul fichier de code, plus simple à héberger n'importe où.
    // Pour les essais, la page de l'aventure en plus de celle du premier combat.
    rollupOptions: mode === 'share' ? { output: { codeSplitting: false } } : mode === 'test' ? { input: ['index.html', 'map.html'] } : {},
  },
  test: { include: ['tests/**/*.test.ts'] },
}));
