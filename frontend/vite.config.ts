import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const target =
    process.env.VITE_DEV_API ?? loadEnv(mode, import.meta.dirname).VITE_DEV_API ?? 'http://localhost:4000';
  const proxy = { '/api': { target, ws: true } };
  return {
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
    build: { chunkSizeWarningLimit: 700 },
  };
});
