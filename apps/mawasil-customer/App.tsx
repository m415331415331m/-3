import React, { useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  apiRequest,
  getCachedUser,
  getStoredLang,
  getStoredTheme,
  getStoredToken,
  setCachedUser,
  setStoredLang,
  setStoredTheme,
  setStoredToken,
} from './src/api/client';
import { AuthGate } from './src/screens/AuthGate';
import { CustomerWorkspace } from './src/screens/CustomerWorkspace';
import { COLORS, type ThemeMode } from './src/theme';
import type { AuthUser, DeliveryZone } from './src/types';

export default function App() {
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [zones, setZones] = useState<DeliveryZone[]>([]);

  useEffect(() => {
    I18nManager.allowRTL(true);
    let mounted = true;
    (async () => {
      try {
        const [savedLang, savedTheme, token, cached] = await Promise.all([
          getStoredLang(),
          getStoredTheme(),
          getStoredToken(),
          getCachedUser<AuthUser>(),
        ]);
        if (mounted) {
          setLang(savedLang);
          setThemeMode(savedTheme);
        }
        if (cached && cached.roleCode === 'CUSTOMER' && token) {
          if (mounted) setUser(cached);
        }
        if (token) {
          try {
            const session = await apiRequest<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session');
            if (session.authenticated && session.user && session.user.roleCode === 'CUSTOMER') {
              await setCachedUser(JSON.stringify(session.user));
              if (mounted) setUser(session.user);
            } else {
              await setStoredToken(null);
              await setCachedUser(null);
              if (mounted) setUser(null);
            }
          } catch {
            // keep cached user if offline while token present
          }
        }
        const zRes = await apiRequest<{ zones: DeliveryZone[] }>('/api/public/zones').catch(() => ({ zones: [] }));
        if (mounted) setZones(zRes.zones ?? []);
      } finally {
        if (mounted) setBooting(false);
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
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    }
    await setStoredToken(null);
    await setCachedUser(null);
    setUser(null);
    setGuestMode(false);
  };

  return (
    <SafeAreaProvider>
      {booting ? (
        <View style={styles.bootWrap}>
          <ActivityIndicator size="large" color={COLORS.gold} />
          <Text style={styles.bootText}>وِصَال للعملاء | WESAL · جاري التحميل...</Text>
        </View>
      ) : user || guestMode ? (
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

const styles = StyleSheet.create({
  bootWrap: { flex: 1, backgroundColor: COLORS.obsidian, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bootText: { color: COLORS.goldBright, fontSize: 13, fontWeight: '700' },
});
