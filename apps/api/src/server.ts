import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { enqueueJob, processDueJobs } from './modules/jobs/jobs.service.js';

const app = createApp();

const server = app.listen(env.API_PORT, () => {
  console.log(`[internio-api] Listening on http://localhost:${env.API_PORT}${env.API_PREFIX}`);
});

const jobTimer =
  env.NODE_ENV !== 'test'
    ? setInterval(() => {
        void (async () => {
          try {
            await enqueueJob({ jobType: 'EMAIL_RETRY' });
            await enqueueJob({ jobType: 'INTERNSHIP_EXPIRY_REMINDER' });
            await enqueueJob({ jobType: 'TRIAL_SUBSCRIPTION_REMINDER' });
            await processDueJobs(25);
          } catch (err) {
            console.error('[internio-jobs] Worker tick failed:', err);
          }
        })();
      }, 60_000)
    : null;

async function shutdown(signal: string): Promise<void> {
  console.log(`[internio-api] Received ${signal}. Shutting down gracefully...`);
  if (jobTimer) {
    clearInterval(jobTimer);
  }
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
