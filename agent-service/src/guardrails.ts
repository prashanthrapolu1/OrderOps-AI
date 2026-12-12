import { z } from 'zod';

export const ORDER_STATUSES = ['CREATED', 'CONFIRMED', 'SHIPPED', 'DELIVERED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ['CONFIRMED'],
  CONFIRMED: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
};

/**
 * Enforces valid forward-only order status transitions.
 */
export function isValidStatusTransition(current: OrderStatus, next: OrderStatus): boolean {
  return ALLOWED_TRANSITIONS[current]?.includes(next) ?? false;
}

const toolSchemas: Record<string, z.ZodTypeAny> = {
  get_order: z.object({
    orderId: z.number().int().positive(),
  }),
  search_orders: z.object({
    status: z.enum(ORDER_STATUSES).optional(),
    createdBefore: z.string().optional(),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  check_stock: z.object({
    productId: z.number().int().positive(),
  }),
  get_recent_notifications: z.object({
    userId: z.string().min(1),
  }),
  update_order_status: z.object({
    orderId: z.number().int().positive(),
    newStatus: z.enum(ORDER_STATUSES),
  }),
};

/**
 * Validates tool inputs using Zod before execution.
 */
export function validateToolInput(toolName: string, input: unknown): unknown {
  const schema = toolSchemas[toolName];
  if (!schema) {
    throw new Error(`Unknown tool: ${toolName}`);
  }
  return schema.parse(input);
}

/**
 * Truncates large tool outputs so they do not overwhelm the LLM context window.
 */
export function truncateToolResult(text: string, maxChars = 4000): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n... [truncated ${text.length - maxChars} chars]`;
}
