import Redis from 'ioredis';
import { config } from './config';

export const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  maxRetriesPerRequest: 3,
});

const HISTORY_TTL_SECONDS = 3600; // 1 hour
const APPROVAL_TTL_SECONDS = 600; // 10 minutes
const MAX_HISTORY_MESSAGES = 20;

export interface PendingApproval {
  approvalId: string;
  sessionId: string;
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
  assistantContent: unknown[];
}

export async function getConversationHistory(sessionId: string): Promise<unknown[]> {
  const raw = await redis.get(`agent:history:${sessionId}`);
  if (!raw) return [];
  return JSON.parse(raw);
}

export async function saveConversationHistory(sessionId: string, messages: unknown[]): Promise<void> {
  const trimmed = messages.slice(-MAX_HISTORY_MESSAGES);
  await redis.set(
    `agent:history:${sessionId}`,
    JSON.stringify(trimmed),
    'EX',
    HISTORY_TTL_SECONDS
  );
}

export async function savePendingApproval(approval: PendingApproval): Promise<void> {
  await redis.set(
    `agent:approval:${approval.approvalId}`,
    JSON.stringify(approval),
    'EX',
    APPROVAL_TTL_SECONDS
  );
}

export async function getPendingApproval(approvalId: string): Promise<PendingApproval | null> {
  const raw = await redis.get(`agent:approval:${approvalId}`);
  if (!raw) return null;
  return JSON.parse(raw) as PendingApproval;
}

export async function deletePendingApproval(approvalId: string): Promise<void> {
  await redis.del(`agent:approval:${approvalId}`);
}

export async function checkRateLimit(sessionId: string): Promise<boolean> {
  const key = `agent:ratelimit:${sessionId}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, config.rateLimit.windowSeconds);
  }
  return count <= config.rateLimit.maxRequests;
}
