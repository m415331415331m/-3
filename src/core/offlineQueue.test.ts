import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBackoffDelayMs, createIdempotencyKey, enqueueMutationDeduped } from './offlineQueue';

test('dedupes queued mutations by idempotencyKey and preserves latest payload', () => {
  const key = createIdempotencyKey('order');
  let q = enqueueMutationDeduped([], {
    path: '/api/customer/orders',
    method: 'POST',
    body: { step: 1 },
    idempotencyKey: key,
  });
  q = enqueueMutationDeduped(q, {
    path: '/api/customer/orders',
    method: 'POST',
    body: { step: 2 },
    idempotencyKey: key,
  });

  assert.equal(q.length, 1);
  assert.deepEqual(q[0].body, { step: 2 });
});

test('backoff stays within safe bounded ceiling', () => {
  const d0 = computeBackoffDelayMs(0, 500, 5000, 0);
  const d4 = computeBackoffDelayMs(4, 500, 5000, 0);
  assert.equal(d0, 500);
  assert.equal(d4, 5000);
});
