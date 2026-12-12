import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidStatusTransition, truncateToolResult, validateToolInput } from './guardrails';

describe('guardrails', () => {
  it('allows valid forward status transitions', () => {
    assert.equal(isValidStatusTransition('CREATED', 'CONFIRMED'), true);
    assert.equal(isValidStatusTransition('CONFIRMED', 'SHIPPED'), true);
    assert.equal(isValidStatusTransition('SHIPPED', 'DELIVERED'), true);
  });

  it('rejects backward or skipped status transitions', () => {
    assert.equal(isValidStatusTransition('CREATED', 'SHIPPED'), false);
    assert.equal(isValidStatusTransition('SHIPPED', 'CONFIRMED'), false);
    assert.equal(isValidStatusTransition('DELIVERED', 'CREATED'), false);
  });

  it('validates tool inputs with zod', () => {
    const valid = validateToolInput('get_order', { orderId: 42 });
    assert.deepEqual(valid, { orderId: 42 });

    assert.throws(() => validateToolInput('get_order', { orderId: -5 }));
    assert.throws(() => validateToolInput('search_orders', { limit: 100 }));
  });

  it('truncates large tool results', () => {
    const longText = 'a'.repeat(5000);
    const truncated = truncateToolResult(longText, 100);
    assert.ok(truncated.length < 200);
    assert.ok(truncated.includes('[truncated 4900 chars]'));
  });
});
