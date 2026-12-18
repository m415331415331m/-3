import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const PRODUCTION_API_URL = 'https://mawasil-ultimate-enterprise-ecosystem.ai.studio';

const TOKEN_KEY = 'mawasil_driver_session_token';
const USER_CACHE_KEY = 'mawasil_driver_user_cache';
const GPS_QUEUE_KEY = 'mawasil_driver_offline_gps_v1';
const THEME_KEY = 'wesal_driver_theme_v1';
const LANG_KEY = 'wesal_driver_lang_v1';
const OFFLINE_QUEUE_KEY = 'wesal_driver_offline_q_v1';

let memoryToken: string | null = null;
let SecureStoreModule: typeof import('expo-secure-store') | null = null;

async function getSecureStore() {
  if (Platform.OS === 'web') return null;
  if (!SecureStoreModule) {
    try {
      SecureStoreModule = await import('expo-secure-store');
    } catch {
      return null;
    }
  }
  return SecureStoreModule;
}

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl && envUrl.startsWith('http')) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    if (window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')) {
      return 'http://localhost:3000';
    }
    if (window.location.origin.includes('run.app') || window.location.origin.includes('.ai.studio')) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }
  const configUrl = String((Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl || '').trim();
  if (configUrl && configUrl.startsWith('http')) {
    return configUrl.replace(/\/+$/, '');
  }
  return PRODUCTION_API_URL;
}

export async function getStoredTheme(): Promise<'light' | 'dark'> {
  try {
    const val = await AsyncStorage.getItem(THEME_KEY);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export async function setStoredTheme(mode: 'light' | 'dark'): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore
  }
}

export async function getStoredLang(): Promise<'ar' | 'en'> {
  try {
    const val = await AsyncStorage.getItem(LANG_KEY);
    return val === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export async function setStoredLang(lang: 'ar' | 'en'): Promise<void> {
  try {
    await AsyncStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export async function getStoredToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  try {
    const store = await getSecureStore();
    if (store) {
      const secured = await store.getItemAsync(TOKEN_KEY);
      if (secured) {
        memoryToken = secured;
        return secured;
      }
    }
  } catch {
    // ignore
  }
  try {
    const saved = await AsyncStorage.getItem(TOKEN_KEY);
    memoryToken = saved;
    return saved;
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    const store = await getSecureStore();
    if (store) {
      if (token) await store.setItemAsync(TOKEN_KEY, token);
      else await store.deleteItemAsync(TOKEN_KEY);
    }
  } catch {
    // ignore
  }
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function setCachedUser(userJson: string | null): Promise<void> {
  try {
    if (userJson) await AsyncStorage.setItem(USER_CACHE_KEY, userJson);
    else await AsyncStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function getCachedUser<T>(): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setCachedJson(key: string, value: unknown): Promise<void> {
  try {
    if (value === null || value === undefined) {
      await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore storage errors
  }
}

export interface GpsBreadcrumb {
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  orderId?: number;
  recordedAt: string;
}

export async function queueGpsPoint(point: GpsBreadcrumb): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    const list: GpsBreadcrumb[] = raw ? JSON.parse(raw) : [];
    list.push(point);
    await AsyncStorage.setItem(GPS_QUEUE_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    // ignore
  }
}

export async function flushGpsQueue(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    const list: GpsBreadcrumb[] = raw ? JSON.parse(raw) : [];
    if (list.length === 0) return 0;
    await apiRequest('/api/driver/location/batch', { method: 'POST', body: { points: list } });
    await AsyncStorage.removeItem(GPS_QUEUE_KEY);
    return list.length;
  } catch {
    return 0;
  }
}

export interface DriverQueuedMutation {
  id: string;
  path: string;
  method: 'POST' | 'PATCH';
  body?: unknown;
  createdAt: string;
}

export async function queueDriverMutation(mutation: Omit<DriverQueuedMutation, 'id' | 'createdAt'>): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    const list: DriverQueuedMutation[] = raw ? JSON.parse(raw) : [];
    list.push({
      ...mutation,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    });
    await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list.slice(-30)));
  } catch {
    // ignore
  }
}

export async function flushDriverQueue(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    const list: DriverQueuedMutation[] = raw ? JSON.parse(raw) : [];
    if (list.length === 0) return 0;
    const remaining: DriverQueuedMutation[] = [];
    let synced = 0;
    for (const item of list) {
      try {
        await apiRequest(item.path, { method: item.method, body: item.body });
        synced += 1;
      } catch (err) {
        const msg = (err as Error).message || '';
        if (msg.includes('مهلة') || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('fetch')) {
          remaining.push(item);
        }
      }
    }
    if (remaining.length === 0) {
      await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    }
    return synced;
  } catch {
    return 0;
  }
}

export async function verifySensitiveAction(payload: {
  currentPassword?: string;
  deviceId?: string;
  deviceSecret?: string;
}): Promise<{ actionProof: string; expiresAt: string }> {
  return apiRequest<{ actionProof: string; expiresAt: string }>('/api/auth/verify-action', {
    method: 'POST',
    body: payload,
  });
}

export async function patchSensitiveProfile<T>(payload: {
  actionProof: string;
  email?: string;
  phone?: string;
  newPassword?: string;
  payoutBankName?: string;
  payoutAccountNumber?: string;
  payoutHolderName?: string;
}): Promise<{ ok: boolean; user: T }> {
  return apiRequest<{ ok: boolean; user: T }>('/api/auth/sensitive-profile', {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const token = await getStoredToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let data: Record<string, any> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, any>) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/biometric/login') {
        await setStoredToken(null);
        await setCachedUser(null);
      }
      const msg = String(data.errorAr || data.error || `تعذر إتمام الطلب (${res.status})`);
      throw new Error(msg);
    }

    return data as T;
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new Error('انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
