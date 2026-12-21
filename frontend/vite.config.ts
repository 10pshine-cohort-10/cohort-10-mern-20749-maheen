import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // send /api requests to the backend. the browser sees one address, so the login cookie just works
    proxy: {
      '/api': 'http://localhost:5000',
      // live updates (socket.io) use a websocket on the same backend
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
