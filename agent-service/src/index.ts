import express, { Request, Response } from 'express';
import cors from 'cors';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { config } from './config';
import { AgentDependencies, resumeApproval, runAgentLoop } from './agentLoop';
import { initKafkaProducer, publishActionLog, stopKafkaProducer } from './kafka';
import { HttpMcpClient } from './mcpClient';
import {
  checkRateLimit,
  deletePendingApproval,
  getConversationHistory,
  getPendingApproval,
  redis,
  saveConversationHistory,
  savePendingApproval,
} from './redis';

const app = express();
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });
const mcpClient = new HttpMcpClient();

const deps: AgentDependencies = {
  anthropic,
  model: config.anthropicModel,
  mcp: mcpClient,
  store: {
    getHistory: getConversationHistory,
    saveHistory: saveConversationHistory,
    savePendingApproval,
    getPendingApproval,
    deletePendingApproval,
  },
  logAction: publishActionLog,
};

function setupSse(res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  return (event: string, data: unknown) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };
}

const chatSchema = z.object({
  sessionId: z.string().min(1),
  message: z.string().min(1),
});

const approvalSchema = z.object({
  approve: z.boolean(),
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.post('/agent/chat', async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { sessionId, message } = parsed.data;
  const allowed = await checkRateLimit(sessionId);
  if (!allowed) {
    res.status(429).json({ error: 'Rate limit exceeded for this session' });
    return;
  }

  const emit = setupSse(res);

  try {
    await runAgentLoop(deps, sessionId, message, emit);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emit('error', { message: msg });
    emit('done', { steps: 0 });
  } finally {
    res.end();
  }
});

app.post('/agent/approvals/:id', async (req: Request, res: Response) => {
  const parsed = approvalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const approvalId = String(req.params.id);
  const emit = setupSse(res);

  try {
    await resumeApproval(deps, approvalId, parsed.data.approve, emit);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emit('error', { message: msg });
    emit('done', { steps: 0 });
  } finally {
    res.end();
  }
});

async function bootstrap(): Promise<void> {
  await initKafkaProducer();
  app.listen(config.port, () => {
    console.log(`[Agent Service] Listening on port ${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Agent Service] Fatal startup error:', err);
  process.exit(1);
});

async function shutdown(): Promise<void> {
  await stopKafkaProducer();
  await redis.quit();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
