import http from 'http';
import express from 'express';
import cors from 'cors';
import { config } from './config';
import { initSocketIO } from './socket';
import { startKafkaConsumer, stopKafkaConsumer } from './kafka';
import { redis } from './redis';
import notificationsRouter from './routes/notifications';

const app = express();
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/notifications', notificationsRouter);

const httpServer = http.createServer(app);
initSocketIO(httpServer);

async function bootstrap(): Promise<void> {
  await startKafkaConsumer();
  httpServer.listen(config.port, () => {
    console.log(`[Server] Notification Service listening on port ${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});

async function shutdown(): Promise<void> {
  console.log('[Server] Shutting down...');
  await stopKafkaConsumer();
  await redis.quit();
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
