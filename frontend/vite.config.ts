import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // send /api requests to the backend. the browser sees one address, so the login cookie just works
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
