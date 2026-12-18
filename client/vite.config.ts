import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,
    headers: {
      'Cache-Control': 'no-store',
    },
    proxy: {
      '/socket.io': {
        target: 'http://127.0.0.1:5000',
        ws: true,
      },
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            // Gracefully handle backend startup delays without dumping stack traces
            if (res && 'writeHead' in res && !(res as any).headersSent) {
              try {
                (res as any).writeHead(503, {
                  'Content-Type': 'application/json',
                  'Retry-After': '1',
                });
                (res as any).end(
                  JSON.stringify({
                    success: false,
                    status: 'BACKEND_INITIALIZING',
                    message: 'Gateway server on port 5000 is still initializing. Retrying...',
                  })
                );
              } catch (_) {
                // Ignore socket closed
              }
            }
          });
        },
      },
    },
  },
});
