import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : '/signalswitch/',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
}));
