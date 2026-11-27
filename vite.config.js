import { defineConfig } from 'vite';

export default defineConfig({
  // 相對路徑：建置後的 dist 可放在任何子目錄（例如 GitHub Pages）都能載入素材。
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
});
