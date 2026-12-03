import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.FRONTEND_PORT ?? 3000);

const proxy = {
  '/api': {
    target: process.env.API_PROXY_TARGET ?? `http://127.0.0.1:${process.env.PORT ?? 3001}`,
  },
};

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': root } },
  server: {
    host: '0.0.0.0', port, strictPort: true, proxy,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
  preview: { host: '0.0.0.0', port, strictPort: true, proxy },
});
