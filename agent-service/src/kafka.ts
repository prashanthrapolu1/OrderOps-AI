import { Kafka, Producer } from 'kafkajs';
import { config } from './config';

const kafka = new Kafka({
  clientId: config.kafka.clientId,
  brokers: config.kafka.brokers,
});

const producer: Producer = kafka.producer();
let connected = false;

export async function initKafkaProducer(): Promise<void> {
  await producer.connect();
  connected = true;
}

export async function stopKafkaProducer(): Promise<void> {
  if (connected) {
    await producer.disconnect();
    connected = false;
  }
}

export interface ActionLogEntry {
  sessionId: string;
  toolName: string;
  input: unknown;
  output?: unknown;
  status: 'EXECUTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'ERROR';
  timestamp: string;
}

export async function publishActionLog(entry: ActionLogEntry): Promise<void> {
  if (!connected) return;
  await producer.send({
    topic: config.kafka.actionLogTopic,
    messages: [
      {
        key: entry.sessionId,
        value: JSON.stringify(entry),
      },
    ],
  });
}
