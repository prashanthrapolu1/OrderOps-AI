import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3003),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
  mcpServerUrl: process.env.MCP_SERVER_URL || 'http://localhost:3002/sse',
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT || 6379),
  },
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    clientId: process.env.KAFKA_CLIENT_ID || 'agent-service',
    actionLogTopic: process.env.KAFKA_ACTION_LOG_TOPIC || 'agent.action.log',
  },
  rateLimit: {
    maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 20),
    windowSeconds: Number(process.env.RATE_LIMIT_WINDOW_SECONDS || 60),
  },
};

