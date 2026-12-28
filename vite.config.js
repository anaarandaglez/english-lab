import { defineConfig } from 'vite';

// base './' so the build works on GitHub Pages under /<repo>/ and in any preview.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
