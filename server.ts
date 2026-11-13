/**
 * @fileoverview Application entry point (composition root) for the Ocean Recall server.
 * Bootstraps the Express API, seeds the optional initial admin account, and serves
 * either the Vite dev middleware (development) or the built SPA bundle (production)
 * on the configured port.
 */
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.js';

/**
 * Initializes the backend services, attaches frontend serving middleware,
 * and starts listening on `0.0.0.0:config.port`.
 */
async function startServer() {
  const { app, authService, config } = createApp();

  // Seed initial admin user from environment variables if configured and no admin exists yet.
  await authService.seedAdminIfConfigured();

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = config.isProduction && fs.existsSync(distDir);

  if (isProd) {
    // Production mode: serve compiled static assets and fall back to index.html for client-side routing.
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    // Development mode: mount Vite in middleware mode so frontend and API share a single origin/port.
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.info(`Ocean Recall server listening on http://0.0.0.0:${config.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ocean Recall server:', err);
  process.exit(1);
});
