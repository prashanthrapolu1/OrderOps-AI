import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';

dotenv.config();

const PORT = Number(process.env.PORT || 3002);
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:8080/api';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3001';

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${url}: ${text}`);
  }
  return text ? JSON.parse(text) : {};
}

function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'order-ops-mcp-server',
    version: '1.0.0',
  });

  server.tool(
    'get_order',
    'Fetch full details of a single order by its numeric orderId, including status, totalAmount, and line items.',
    {
      orderId: z.number().int().positive().describe('Numeric ID of the order to retrieve'),
    },
    async ({ orderId }) => {
      const data = await fetchJson(`${ORDER_SERVICE_URL}/orders/${orderId}`);
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    'search_orders',
    'Search orders with optional status, createdBefore ISO timestamp, and limit (max 50).',
    {
      status: z
        .enum(['CREATED', 'CONFIRMED', 'SHIPPED', 'DELIVERED'])
        .optional()
        .describe('Filter by order status'),
      createdBefore: z
        .string()
        .optional()
        .describe('ISO-8601 timestamp; return orders created before this time'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .default(20)
        .describe('Maximum number of orders to return (1-50)'),
    },
    async ({ status, createdBefore, limit }) => {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (createdBefore) params.set('createdBefore', createdBefore);
      params.set('limit', String(Math.min(limit ?? 20, 50)));

      const data = await fetchJson(`${ORDER_SERVICE_URL}/orders/search?${params.toString()}`);
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    'check_stock',
    'Check current stock level and price for a product by its numeric productId.',
    {
      productId: z.number().int().positive().describe('Numeric ID of the product'),
    },
    async ({ productId }) => {
      const products = (await fetchJson(`${ORDER_SERVICE_URL}/products`)) as Array<{
        id: number;
        name: string;
        stock: number;
        price: number;
      }>;
      const product = products.find((p) => p.id === productId);
      if (!product) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: `Product ${productId} not found` }) }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: JSON.stringify(product) }] };
    }
  );

  server.tool(
    'get_recent_notifications',
    'Fetch recent notifications and unread count for a given userId from the Notification Service.',
    {
      userId: z.string().min(1).describe('User ID whose notifications to retrieve'),
    },
    async ({ userId }) => {
      const data = await fetchJson(
        `${NOTIFICATION_SERVICE_URL}/notifications/${encodeURIComponent(userId)}`
      );
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    'update_order_status',
    'Update an order status (CREATED -> CONFIRMED -> SHIPPED -> DELIVERED). [requiresApproval: true]',
    {
      orderId: z.number().int().positive().describe('Numeric ID of the order to update'),
      newStatus: z
        .enum(['CREATED', 'CONFIRMED', 'SHIPPED', 'DELIVERED'])
        .describe('Target order status'),
    },
    {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    async ({ orderId, newStatus }) => {
      const data = await fetchJson(`${ORDER_SERVICE_URL}/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    }
  );

  return server;
}

const app = express();
app.use(cors());

const transports = new Map<string, SSEServerTransport>();

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/sse', async (_req: Request, res: Response) => {
  const transport = new SSEServerTransport('/messages', res);
  transports.set(transport.sessionId, transport);

  res.on('close', () => {
    transports.delete(transport.sessionId);
  });

  const server = createMcpServer();
  await server.connect(transport);
});

app.post('/messages', express.json(), async (req: Request, res: Response) => {
  const sessionId = String(req.query.sessionId || '');
  const transport = transports.get(sessionId);
  if (!transport) {
    res.status(404).json({ error: 'Unknown MCP sessionId' });
    return;
  }
  await transport.handlePostMessage(req, res, req.body);
});

app.listen(PORT, () => {
  console.log(`[MCP Server] Listening on port ${PORT}`);
});
