import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 9000, outDir: 'dist-map', rollupOptions: { input: 'map.html', output: { codeSplitting: false } } } });
