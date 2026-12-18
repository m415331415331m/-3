import React, { useEffect, useState } from 'react';
import { I18nManager } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  apiRequest,
  getCachedJson,
  getCachedUser,
  getStoredLang,
  getStoredTheme,
  getStoredToken,
  setCachedJson,
  setCachedUser,
  setStoredLang,
  setStoredTheme,
  setStoredToken,
} from './src/api/client';
import { AuthGate } from './src/screens/AuthGate';
import { CustomerWorkspace } from './src/screens/CustomerWorkspace';
import { type ThemeMode } from './src/theme';
import type { AuthUser, DeliveryZone } from './src/types';

const ZONES_CACHE_KEY = 'wesal_customer_zones_cache_v1';

export default function App() {
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [storageReady, setStorageReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [zones, setZones] = useState<DeliveryZone[]>([]);

  useEffect(() => {
    I18nManager.allowRTL(true);
    let mounted = true;
    (async () => {
      try {
        const [savedLang, savedTheme, token, cached, cachedZones] = await Promise.all([
          getStoredLang(),
          getStoredTheme(),
          getStoredToken(),
          getCachedUser<AuthUser>(),
          getCachedJson<DeliveryZone[]>(ZONES_CACHE_KEY),
        ]);
        if (!mounted) return;
        setLang(savedLang);
        setThemeMode(savedTheme);
        if (Array.isArray(cachedZones)) setZones(cachedZones);
        if (cached && cached.roleCode === 'CUSTOMER' && token) {
          setUser(cached);
        }
        // Render UI immediately without blocking on HTTP requests
        setStorageReady(true);

        // Background silent session verification & zones sync
        if (token) {
          apiRequest<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session', { timeoutMs: 5000 })
            .then(async (session) => {
              if (!mounted) return;
              if (session.authenticated && session.user && session.user.roleCode === 'CUSTOMER') {
                await setCachedUser(JSON.stringify(session.user));
                if (mounted) setUser(session.user);
              } else {
                await setStoredToken(null);
                await setCachedUser(null);
                if (mounted) setUser(null);
              }
            })
            .catch(() => {
              // Keep cached user seamlessly on transient network latency
            });
        }

        apiRequest<{ zones: DeliveryZone[] }>('/api/public/zones', { timeoutMs: 5000 })
          .then((zRes) => {
            if (!mounted) return;
            const list = zRes.zones ?? [];
            setZones(list);
            void setCachedJson(ZONES_CACHE_KEY, list);
          })
          .catch(() => {});
      } finally {
        if (mounted) setStorageReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'ar' ? 'en' : 'ar';
      setStoredLang(next).catch(() => {});
      return next;
    });
  };

  const toggleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      setStoredTheme(next).catch(() => {});
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', timeoutMs: 4000 });
    } catch {
      // ignore offline logout
    }
    await setStoredToken(null);
    await setCachedUser(null);
    setUser(null);
    setGuestMode(false);
  };

  if (!storageReady) {
    return (
      <SafeAreaProvider>
        <CustomerWorkspace
          user={null}
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={(u) => {
            setUser(u);
            setGuestMode(false);
          }}
          onLogout={handleLogout}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {user || guestMode ? (
        <CustomerWorkspace
          user={user}
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={(u) => {
            setUser(u);
            setGuestMode(false);
          }}
          onLogout={handleLogout}
        />
      ) : (
        <AuthGate
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={(u) => setUser(u)}
          zones={zones}
          onGuestBrowse={() => setGuestMode(true)}
        />
      )}
    </SafeAreaProvider>
  );
}
