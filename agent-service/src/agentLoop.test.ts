import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AgentDependencies, AgentStore, resumeApproval, runAgentLoop } from './agentLoop';
import { PendingApproval } from './redis';

function createMemoryStore(): AgentStore {
  const histories = new Map<string, unknown[]>();
  const approvals = new Map<string, PendingApproval>();

  return {
    async getHistory(sessionId) {
      return histories.get(sessionId) ?? [];
    },
    async saveHistory(sessionId, messages) {
      histories.set(sessionId, messages);
    },
    async savePendingApproval(approval) {
      approvals.set(approval.approvalId, approval);
    },
    async getPendingApproval(approvalId) {
      return approvals.get(approvalId) ?? null;
    },
    async deletePendingApproval(approvalId) {
      approvals.delete(approvalId);
    },
  };
}

describe('agentLoop', () => {
  it('executes tool-use loop with mocked Anthropic client and returns final answer', async () => {
    let callCount = 0;
    const emitted: Array<{ event: string; data: unknown }> = [];

    const deps: AgentDependencies = {
      model: 'claude-sonnet-4-20250514',
      anthropic: {
        messages: {
          create: async () => {
            callCount++;
            if (callCount === 1) {
              return {
                stop_reason: 'tool_use',
                content: [
                  { type: 'tool_use', id: 'tu_1', name: 'get_order', input: { orderId: 10 } },
                ],
              } as never;
            }
            return {
              stop_reason: 'end_turn',
              content: [{ type: 'text', text: 'Order #10 is CREATED.' }],
            } as never;
          },
        } as never,
      },
      mcp: {
        listTools: async () => [
          { name: 'get_order', description: 'Get order', input_schema: { type: 'object' } },
        ],
        callTool: async () => JSON.stringify({ id: 10, status: 'CREATED' }),
      },
      store: createMemoryStore(),
      logAction: async () => {},
    };

    const result = await runAgentLoop(deps, 'sess-1', 'Check order 10', (event, data) => {
      emitted.push({ event, data });
    });

    assert.equal(result.pausedForApproval, false);
    assert.equal(callCount, 2);
    assert.ok(emitted.some((e) => e.event === 'tool_call'));
    assert.ok(emitted.some((e) => e.event === 'tool_result'));
    assert.ok(emitted.some((e) => e.event === 'token'));
    assert.ok(emitted.some((e) => e.event === 'done'));
  });

  it('pauses for human approval on update_order_status and resumes on approve/reject', async () => {
    let callCount = 0;
    const emitted: Array<{ event: string; data: unknown }> = [];
    const store = createMemoryStore();
    let executedUpdate = false;

    const deps: AgentDependencies = {
      model: 'claude-sonnet-4-20250514',
      anthropic: {
        messages: {
          create: async () => {
            callCount++;
            if (callCount === 1) {
              return {
                stop_reason: 'tool_use',
                content: [
                  {
                    type: 'tool_use',
                    id: 'tu_upd',
                    name: 'update_order_status',
                    input: { orderId: 10, newStatus: 'CONFIRMED' },
                  },
                ],
              } as never;
            }
            return {
              stop_reason: 'end_turn',
              content: [{ type: 'text', text: 'Action declined by operator.' }],
            } as never;
          },
        } as never,
      },
      mcp: {
        listTools: async () => [
          {
            name: 'update_order_status',
            description: 'Update status',
            input_schema: { type: 'object' },
          },
        ],
        callTool: async (name) => {
          if (name === 'get_order') {
            return JSON.stringify({ id: 10, status: 'CREATED' });
          }
          if (name === 'update_order_status') {
            executedUpdate = true;
            return JSON.stringify({ id: 10, status: 'CONFIRMED' });
          }
          return '{}';
        },
      },
      store,
      logAction: async () => {},
    };

    const first = await runAgentLoop(deps, 'sess-2', 'Confirm order 10', (event, data) => {
      emitted.push({ event, data });
    });

    assert.equal(first.pausedForApproval, true);
    assert.ok(first.approvalId);
    assert.equal(executedUpdate, false);
    assert.ok(emitted.some((e) => e.event === 'approval_required'));

    const resumed = await resumeApproval(deps, first.approvalId!, false, (event, data) => {
      emitted.push({ event, data });
    });

    assert.equal(resumed.pausedForApproval, false);
    assert.equal(executedUpdate, false);
    assert.ok(emitted.some((e) => e.event === 'done'));
  });
});
