import Redis from 'ioredis';
import { config } from './config';
import { NotificationPayload } from './types';

export const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  maxRetriesPerRequest: 3,
});

const notificationsKey = (userId: string) => `notifications:${userId}`;
const unreadKey = (userId: string) => `notifications:unread:${userId}`;
const idempotencyKey = (eventId: string) => `processed:event:${eventId}`;

/**
 * Attempts to claim an eventId atomically using Redis SET NX EX.
 * Returns true if this event has NOT been processed before, false if duplicate.
 */
export async function claimEventId(eventId: string): Promise<boolean> {
  const result = await redis.set(
    idempotencyKey(eventId),
    '1',
    'EX',
    config.idempotencyTtlSeconds,
    'NX'
  );
  return result === 'OK';
}

/**
 * Stores a notification in the user's Redis list (newest first, capped at 50)
 * and increments their unread counter.
 */
export async function saveNotification(notification: NotificationPayload): Promise<number> {
  const listKey = notificationsKey(notification.userId);
  const countKey = unreadKey(notification.userId);

  const pipeline = redis.pipeline();
  pipeline.lpush(listKey, JSON.stringify(notification));
  pipeline.ltrim(listKey, 0, 49);
  pipeline.incr(countKey);

  const results = await pipeline.exec();
  const unreadCount = Number(results?.[2]?.[1] ?? 0);
  return unreadCount;
}

/**
 * Fetches stored notifications and current unread count for a user.
 */
export async function getUserNotifications(userId: string): Promise<{
  notifications: NotificationPayload[];
  unreadCount: number;
}> {
  const [rawList, rawUnread] = await Promise.all([
    redis.lrange(notificationsKey(userId), 0, 49),
    redis.get(unreadKey(userId)),
  ]);

  const notifications: NotificationPayload[] = rawList.map((item) => JSON.parse(item));
  const unreadCount = Number(rawUnread || 0);

  return { notifications, unreadCount };
}

/**
 * Resets the user's unread notification counter to zero.
 */
export async function markNotificationsAsRead(userId: string): Promise<void> {
  await redis.set(unreadKey(userId), '0');
}
