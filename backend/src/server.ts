import { buildApp } from './app';
import { env } from './config/env';

async function start() {
  const app = buildApp();
  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`Time Tracker API listening on http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
