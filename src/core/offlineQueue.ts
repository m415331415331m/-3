export interface QueuedMutation {
  id: string;
  path: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey: string;
  attempts: number;
  createdAt: number;
}

export function createIdempotencyKey(prefix = 'wesal'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function computeBackoffDelayMs(attempt: number, baseMs = 450, maxMs = 6000, jitterRatio = 0.2): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = exp * jitterRatio * (Math.random() * 2 - 1);
  return Math.max(100, Math.round(exp + jitter));
}

export function enqueueMutationDeduped(
  queue: QueuedMutation[],
  incoming: Omit<QueuedMutation, 'id' | 'attempts' | 'createdAt'>,
  maxSize = 40,
): QueuedMutation[] {
  const filtered = queue.filter((q) => q.idempotencyKey !== incoming.idempotencyKey);
  const next: QueuedMutation = {
    ...incoming,
    id: `${incoming.idempotencyKey}:${Date.now()}`,
    attempts: 0,
    createdAt: Date.now(),
  };
  return [...filtered, next].slice(-maxSize);
}

export type QueuedOfflineMutation = QueuedMutation;

export function loadOfflineQueue(raw: string | null): QueuedOfflineMutation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedOfflineMutation[]): string {
  return JSON.stringify(queue);
}

export function enqueueOfflineMutation(
  queue: QueuedOfflineMutation[],
  incoming: Omit<QueuedOfflineMutation, 'id' | 'attempts' | 'createdAt'>,
): QueuedOfflineMutation[] {
  return enqueueMutationDeduped(queue, incoming);
}

export function dequeueOfflineMutation(queue: QueuedOfflineMutation[], id: string): QueuedOfflineMutation[] {
  return queue.filter((item) => item.id !== id);
}
