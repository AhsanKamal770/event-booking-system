import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

function sharedCjsDevPlugin() {
  return {
    name: 'shared-cjs-dev',
    apply: 'serve',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').includes('/src/shared/')) return null;
      let transformed = code.replace(
        /const\s*\{([^}]+)\}\s*=\s*require\((['"][^'"]+['"])\);/g,
        'import {$1} from $2;'
      );
      transformed = transformed.replace(
        /module\.exports\s*=\s*\{([\s\S]*?)\};?/,
        'export {$1};'
      );
      return { code: transformed, map: null };
    },
  };
}

export default defineConfig({
  plugins: [react(), sharedCjsDevPlugin()],
  base: './',
  root: '.',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@renderer': path.resolve(__dirname, 'src/renderer'),
      '@database': path.resolve(__dirname, 'src/database'),
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    commonjsOptions: {
      include: [/src[\\/]shared/, /node_modules/],
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
