import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build: { manifest: true },
  resolve: { alias: mode === 'test' ? {} : {
    'node:crypto': fileURLToPath(new URL('./src/demo-platform.ts', import.meta.url)),
    'node:util': fileURLToPath(new URL('./src/demo-platform.ts', import.meta.url)),
    'csv-parse/sync': 'csv-parse/browser/esm/sync',
  } },
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4000', '/market-chart': 'http://127.0.0.1:4000' } },
  test: { include: ['tests/**/*.test.ts'], fileParallelism: false },
}) as any);
