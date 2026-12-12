import { randomUUID } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import {
  isValidStatusTransition,
  OrderStatus,
  truncateToolResult,
  validateToolInput,
} from './guardrails';
import { ActionLogEntry } from './kafka';
import { McpToolDefinition, McpToolExecutor } from './mcpClient';
import { PendingApproval } from './redis';

export const MAX_STEPS = 8;

export const SYSTEM_PROMPT = `You are an Order Operations Assistant for the Real-Time Order & Notification Platform.
Rules:
1. Always use the provided tools to look up orders, stock, and notifications instead of guessing.
2. Never invent or fabricate order IDs, statuses, prices, or user data.
3. Explain clearly what tools you called and what you observed.
4. When updating an order status, only request valid forward transitions: CREATED -> CONFIRMED -> SHIPPED -> DELIVERED.`;

export interface AgentStore {
  getHistory(sessionId: string): Promise<unknown[]>;
  saveHistory(sessionId: string, messages: unknown[]): Promise<void>;
  savePendingApproval(approval: PendingApproval): Promise<void>;
  getPendingApproval(approvalId: string): Promise<PendingApproval | null>;
  deletePendingApproval(approvalId: string): Promise<void>;
}

export type SseEmitter = (event: string, data: unknown) => void;

export interface AgentDependencies {
  anthropic: Pick<Anthropic, 'messages'>;
  model: string;
  mcp: McpToolExecutor;
  store: AgentStore;
  logAction: (entry: ActionLogEntry) => Promise<void>;
}

export async function runAgentLoop(
  deps: AgentDependencies,
  sessionId: string,
  userMessage: string | null,
  emit: SseEmitter
): Promise<{ pausedForApproval: boolean; approvalId?: string }> {
  const history = (await deps.store.getHistory(sessionId)) as Anthropic.MessageParam[];
  if (userMessage !== null) {
    history.push({ role: 'user', content: userMessage });
  }

  const tools: McpToolDefinition[] = await deps.mcp.listTools();

  for (let step = 1; step <= MAX_STEPS; step++) {
    const response = await deps.anthropic.messages.create({
      model: deps.model,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: tools as unknown as Anthropic.Tool[],
      messages: history,
    });

    const textBlocks = response.content.filter(
      (b): b is Anthropic.TextBlock => b.type === 'text'
    );
    for (const block of textBlocks) {
      emit('token', { text: block.text });
    }

    const toolUseBlocks = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use'
    );

    if (toolUseBlocks.length === 0 || response.stop_reason === 'end_turn') {
      history.push({ role: 'assistant', content: response.content });
      await deps.store.saveHistory(sessionId, history);
      emit('done', { steps: step });
      return { pausedForApproval: false };
    }

    // Append assistant's tool_use turn before executing tools
    history.push({ role: 'assistant', content: response.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const toolUse of toolUseBlocks) {
      const toolName = toolUse.name;
      const rawInput = (toolUse.input || {}) as Record<string, unknown>;

      emit('tool_call', { toolName, input: rawInput });

      // Human-in-the-loop gate for update_order_status
      if (toolName === 'update_order_status') {
        try {
          const validated = validateToolInput(toolName, rawInput) as {
            orderId: number;
            newStatus: OrderStatus;
          };

          // Check current order status to enforce valid transition guardrail
          const orderJson = await deps.mcp.callTool('get_order', { orderId: validated.orderId });
          const order = JSON.parse(orderJson) as { status: OrderStatus };
          if (!isValidStatusTransition(order.status, validated.newStatus)) {
            const errMsg = `Invalid status transition from ${order.status} to ${validated.newStatus}`;
            emit('tool_result', { toolName, output: errMsg, isError: true });
            await deps.logAction({
              sessionId,
              toolName,
              input: validated,
              output: errMsg,
              status: 'ERROR',
              timestamp: new Date().toISOString(),
            });
            toolResults.push({
              type: 'tool_result',
              tool_use_id: toolUse.id,
              content: errMsg,
              is_error: true,
            });
            continue;
          }

          const approvalId = randomUUID();
          await deps.store.savePendingApproval({
            approvalId,
            sessionId,
            toolUseId: toolUse.id,
            toolName,
            input: validated,
            assistantContent: response.content,
          });
          await deps.store.saveHistory(sessionId, history);

          await deps.logAction({
            sessionId,
            toolName,
            input: validated,
            status: 'PENDING_APPROVAL',
            timestamp: new Date().toISOString(),
          });

          emit('approval_required', {
            approvalId,
            toolName,
            input: validated,
            currentStatus: order.status,
          });

          return { pausedForApproval: true, approvalId };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          emit('tool_result', { toolName, output: msg, isError: true });
          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: msg,
            is_error: true,
          });
          continue;
        }
      }

      // Standard tool execution
      try {
        const validated = validateToolInput(toolName, rawInput) as Record<string, unknown>;
        const rawOutput = await deps.mcp.callTool(toolName, validated);
        const output = truncateToolResult(rawOutput);

        emit('tool_result', { toolName, output, isError: false });
        await deps.logAction({
          sessionId,
          toolName,
          input: validated,
          output,
          status: 'EXECUTED',
          timestamp: new Date().toISOString(),
        });

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: output,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        emit('tool_result', { toolName, output: msg, isError: true });
        await deps.logAction({
          sessionId,
          toolName,
          input: rawInput,
          output: msg,
          status: 'ERROR',
          timestamp: new Date().toISOString(),
        });

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: msg,
          is_error: true,
        });
      }
    }

    history.push({ role: 'user', content: toolResults });
  }

  await deps.store.saveHistory(sessionId, history);
  emit('error', { message: `Reached maximum reasoning steps (${MAX_STEPS}).` });
  emit('done', { steps: MAX_STEPS });
  return { pausedForApproval: false };
}

export async function resumeApproval(
  deps: AgentDependencies,
  approvalId: string,
  approve: boolean,
  emit: SseEmitter
): Promise<{ pausedForApproval: boolean; approvalId?: string }> {
  const pending = await deps.store.getPendingApproval(approvalId);
  if (!pending) {
    throw new Error('Approval request not found or expired');
  }

  await deps.store.deletePendingApproval(approvalId);
  const history = (await deps.store.getHistory(pending.sessionId)) as Anthropic.MessageParam[];

  let toolResultContent: string;
  let isError = false;

  if (approve) {
    const rawOutput = await deps.mcp.callTool(pending.toolName, pending.input);
    toolResultContent = truncateToolResult(rawOutput);
    emit('tool_result', { toolName: pending.toolName, output: toolResultContent, isError: false });
    await deps.logAction({
      sessionId: pending.sessionId,
      toolName: pending.toolName,
      input: pending.input,
      output: toolResultContent,
      status: 'APPROVED',
      timestamp: new Date().toISOString(),
    });
  } else {
    toolResultContent = 'Action declined by human operator.';
    isError = true;
    emit('tool_result', { toolName: pending.toolName, output: toolResultContent, isError: true });
    await deps.logAction({
      sessionId: pending.sessionId,
      toolName: pending.toolName,
      input: pending.input,
      output: toolResultContent,
      status: 'REJECTED',
      timestamp: new Date().toISOString(),
    });
  }

  history.push({
    role: 'user',
    content: [
      {
        type: 'tool_result',
        tool_use_id: pending.toolUseId,
        content: toolResultContent,
        is_error: isError,
      },
    ],
  });

  await deps.store.saveHistory(pending.sessionId, history);
  return runAgentLoop(deps, pending.sessionId, null, emit);
}
