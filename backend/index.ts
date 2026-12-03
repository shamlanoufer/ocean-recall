// Generative AI use: AI tools assisted with debugging, code review and
// explanation wording during development. I reviewed and accepted the final
// code. Full record: ATTRIBUTION.md.

import { createApp } from './app.js';

async function startServer() {
  const { app, authService, store, config } = createApp();
  await authService.seedAdminIfConfigured();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.info(`Ocean Recall API listening on http://localhost:${config.port}`);
  });
  const shutdown = () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer().catch((error) => {
  console.error('Failed to start Ocean Recall API:', error);
  process.exit(1);
});
