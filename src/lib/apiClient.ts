import {
  dequeueOfflineMutation,
  enqueueOfflineMutation,
  loadOfflineQueue,
  saveOfflineQueue,
  type QueuedOfflineMutation,
} from '../core/offlineQueue';

let inMemoryBearerToken: string | null = null;
const OFFLINE_QUEUE_STORAGE_KEY = 'wesal_offline_queue_v1';

export type ConnectionState = {
  online: boolean;
  pendingCount: number;
  syncing: boolean;
};

const inFlightGetRequests = new Map<string, Promise<unknown>>();
const statusListeners = new Set<(state: ConnectionState) => void>();

let currentSyncing = false;

function readPersistedQueue(): QueuedOfflineMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    return loadOfflineQueue(window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writePersistedQueue(items: QueuedOfflineMutation[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, saveOfflineQueue(items));
  } catch {
    // ignore storage quota failures
  }
}

function notifyConnectionListeners(): void {
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const pendingCount = readPersistedQueue().length;
  const snapshot: ConnectionState = { online, pendingCount, syncing: currentSyncing };
  for (const listener of statusListeners) {
    listener(snapshot);
  }
}

export function getConnectionSnapshot(): ConnectionState {
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  return {
    online,
    pendingCount: readPersistedQueue().length,
    syncing: currentSyncing,
  };
}

export function subscribeConnectionStatus(listener: (state: ConnectionState) => void): () => void {
  statusListeners.add(listener);
  listener(getConnectionSnapshot());
  const onStatusChange = () => {
    notifyConnectionListeners();
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void flushOfflineQueue();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onStatusChange);
    window.addEventListener('offline', onStatusChange);
  }
  return () => {
    statusListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', onStatusChange);
      window.removeEventListener('offline', onStatusChange);
    }
  };
}

export function setInMemoryToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryBearerToken;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    retries?: number;
    queueIfOffline?: boolean;
    idempotencyKey?: string;
  } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const timeoutMs = options.timeoutMs ?? 15000;
  const retries = options.retries ?? (method === 'GET' ? 2 : 0);

  if (method === 'GET' && !inFlightGetRequests.has(path)) {
    const promise = executeRequest<T>(path, method, options.body, timeoutMs, retries).finally(() => {
      inFlightGetRequests.delete(path);
    });
    inFlightGetRequests.set(path, promise);
    return promise;
  }
  if (method === 'GET') {
    return inFlightGetRequests.get(path) as Promise<T>;
  }

  try {
    return await executeRequest<T>(path, method, options.body, timeoutMs, retries);
  } catch (err) {
    const isNetworkError =
      err instanceof TypeError ||
      (err instanceof DOMException && err.name === 'AbortError') ||
      (typeof navigator !== 'undefined' && !navigator.onLine);
    if (options.queueIfOffline && isNetworkError) {
      const updated = enqueueOfflineMutation(readPersistedQueue(), {
        path,
        method: (method === 'PATCH' || method === 'PUT' || method === 'DELETE' ? method : 'POST'),
        body: options.body,
        idempotencyKey: options.idempotencyKey || `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      writePersistedQueue(updated);
      notifyConnectionListeners();
      return { queuedOffline: true } as T;
    }
    throw err;
  }
}

async function executeRequest<T>(
  path: string,
  method: string,
  body: unknown,
  timeoutMs: number,
  retries: number,
): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (inMemoryBearerToken) {
        headers['Authorization'] = `Bearer ${inMemoryBearerToken}`;
      }

      const response = await fetch(path, {
        method,
        headers,
        credentials: 'include',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as T & { error?: string; errorAr?: string };
      if (!response.ok) {
        if (response.status >= 500 && attempt < retries) {
          const jitter = Math.floor(Math.random() * 160);
          await sleep(250 * 2 ** attempt + jitter);
          continue;
        }
        const preferredAr =
          typeof document !== 'undefined' && document.documentElement.lang === 'en'
            ? data.error || data.errorAr
            : data.errorAr || data.error;
        throw new Error(preferredAr || `HTTP ${response.status}`);
      }
      return data;
    } catch (err) {
      lastError = err as Error;
      const transient =
        err instanceof TypeError || (err instanceof DOMException && err.name === 'AbortError');
      if (transient && attempt < retries) {
        const jitter = Math.floor(Math.random() * 180);
        await sleep(300 * 2 ** attempt + jitter);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error('Network request failed');
}

export async function flushOfflineQueue(): Promise<number> {
  if (currentSyncing) return 0;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const queue = readPersistedQueue();
  if (queue.length === 0) return 0;

  currentSyncing = true;
  notifyConnectionListeners();
  let remaining = [...queue];
  let processed = 0;

  try {
    for (const item of queue) {
      try {
        await executeRequest(item.path, item.method, item.body, 15000, 1);
        remaining = dequeueOfflineMutation(remaining, item.id);
        writePersistedQueue(remaining);
        processed++;
      } catch (err) {
        const msg = (err as Error).message || '';
        const isClientRejection = !msg.includes('HTTP 5') && !msg.includes('Failed to fetch') && !msg.includes('aborted');
        if (isClientRejection) {
          remaining = dequeueOfflineMutation(remaining, item.id);
          writePersistedQueue(remaining);
        } else {
          break;
        }
      }
    }
  } finally {
    currentSyncing = false;
    notifyConnectionListeners();
  }
  return processed;
}

export async function uploadFileToApi(file: File, entityType = 'GENERAL'): Promise<{ fileUrl: string }> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المختار'));
    reader.readAsDataURL(file);
  });

  return apiRequest<{ fileUrl: string }>('/api/uploads', {
    method: 'POST',
    body: {
      filename: file.name,
      dataBase64,
      entityType,
    },
    timeoutMs: 30000,
  });
}

export function subscribeRealtimeEvents(onEvent: (eventName: string, payload: Record<string, unknown>) => void): () => void {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const tokenQuery = inMemoryBearerToken ? `?token=${encodeURIComponent(inMemoryBearerToken)}` : '';
  const wsUrl = `${protocol}//${window.location.host}/ws${tokenQuery}`;
  let socket: WebSocket | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = 2500;

  const connect = () => {
    if (closed) return;
    socket = new WebSocket(wsUrl);
    socket.onopen = () => {
      retryDelay = 2500;
      void flushOfflineQueue();
    };
    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data as string) as { event?: string; payload?: Record<string, unknown> };
        if (parsed.event && parsed.event !== 'connected') {
          onEvent(parsed.event, parsed.payload ?? {});
        }
      } catch {
        // Ignore malformed frame
      }
    };
    socket.onclose = () => {
      if (!closed) {
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(20000, retryDelay * 1.5);
      }
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (socket) socket.close();
  };
}
