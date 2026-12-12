import { Kafka, Consumer, Producer, EachMessagePayload } from 'kafkajs';
import { config } from './config';
import { claimEventId, saveNotification } from './redis';
import { emitNotificationToUser } from './socket';
import { NotificationPayload, OrderEvent } from './types';

const MAX_RETRIES = 3;

const kafka = new Kafka({
  clientId: config.kafka.clientId,
  brokers: config.kafka.brokers,
});

const consumer: Consumer = kafka.consumer({ groupId: config.kafka.groupId });
const dlqProducer: Producer = kafka.producer();

function buildNotification(event: OrderEvent): NotificationPayload {
  if (event.eventType === 'ORDER_CREATED') {
    return {
      id: event.eventId,
      orderId: event.orderId,
      userId: event.userId,
      type: 'ORDER_CREATED',
      title: 'Order Placed',
      message: `Order #${event.orderId} has been placed ($${Number(event.totalAmount).toFixed(2)}).`,
      timestamp: event.createdAt || new Date().toISOString(),
    };
  }

  return {
    id: event.eventId,
    orderId: event.orderId,
    userId: event.userId,
    type: 'ORDER_STATUS_UPDATED',
    title: 'Order Status Updated',
    message: `Order #${event.orderId} status changed from ${event.previousStatus} to ${event.newStatus}.`,
    timestamp: event.updatedAt || new Date().toISOString(),
  };
}

async function processEvent(rawValue: string): Promise<void> {
  const event: OrderEvent = JSON.parse(rawValue);

  if (!event.eventId || !event.userId) {
    throw new Error('Invalid event payload: missing eventId or userId');
  }

  // Idempotency check: skip if this eventId was already processed
  const isNew = await claimEventId(event.eventId);
  if (!isNew) {
    console.log(`[Kafka] Skipping duplicate eventId: ${event.eventId}`);
    return;
  }

  const notification = buildNotification(event);
  const unreadCount = await saveNotification(notification);
  emitNotificationToUser(notification.userId, notification, unreadCount);
  console.log(`[Kafka] Processed ${event.eventType} for order #${event.orderId} (user: ${event.userId})`);
}

async function handleMessage({ topic, partition, message }: EachMessagePayload): Promise<void> {
  const rawValue = message.value?.toString();
  if (!rawValue) return;

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await processEvent(rawValue);
      return;
    } catch (err) {
      lastError = err;
      console.warn(
        `[Kafka] Attempt ${attempt}/${MAX_RETRIES} failed for ${topic}[${partition}] offset ${message.offset}:`,
        err
      );
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
      }
    }
  }

  // All retries exhausted: forward to dead-letter queue
  console.error(`[Kafka] Sending failed message to DLQ (${config.kafka.dlqTopic})`);
  await dlqProducer.send({
    topic: config.kafka.dlqTopic,
    messages: [
      {
        key: message.key,
        value: rawValue,
        headers: {
          'x-original-topic': topic,
          'x-error-message': lastError instanceof Error ? lastError.message : String(lastError),
        },
      },
    ],
  });
}

export async function startKafkaConsumer(): Promise<void> {
  await dlqProducer.connect();
  await consumer.connect();
  await consumer.subscribe({ topics: config.kafka.topics, fromBeginning: false });

  await consumer.run({
    eachMessage: handleMessage,
  });

  console.log(
    `[Kafka] Consumer '${config.kafka.groupId}' subscribed to: ${config.kafka.topics.join(', ')}`
  );
}

export async function stopKafkaConsumer(): Promise<void> {
  await consumer.disconnect();
  await dlqProducer.disconnect();
}
