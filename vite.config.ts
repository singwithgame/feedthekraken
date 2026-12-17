import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // GitHub Pages 하위 경로(https://singwithgame.github.io/feedthekraken/)에 맞춘 기준 경로
  base: '/feedthekraken/',
  plugins: [react(), tailwindcss()],
});
