import { buildApp } from './app.js';

async function main() {
  const { app, env, dbCtx } = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, closing Kairo server...`);
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(`Kairo server listening on http://${env.HOST}:${env.PORT} (db: ${dbCtx.driver})`);
}

main().catch((err) => {
  console.error('Failed to start Kairo server:', err);
  process.exit(1);
});
