import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
import { DriverPendingScreen } from './src/screens/DriverPendingScreen';
import { DriverWorkspace } from './src/screens/DriverWorkspace';
import { stopDriverBackgroundLocation } from './src/services/backgroundLocation';
import { COLORS, type ThemeMode } from './src/theme';
import type { AuthUser, DeliveryZone, DriverProfile } from './src/types';

export default function App() {
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);

  const loadDriverProfile = useCallback(async () => {
    try {
      const res = await apiRequest<{ driver: DriverProfile }>('/api/driver/profile');
      setDriver(res.driver);
    } catch {
      setDriver(null);
    }
  }, []);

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
        if (cached && cached.roleCode === 'DRIVER' && token && mounted) {
          setUser(cached);
        }
        if (token) {
          try {
            const session = await apiRequest<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session');
            if (session.authenticated && session.user && session.user.roleCode === 'DRIVER') {
              await setCachedUser(JSON.stringify(session.user));
              if (mounted) setUser(session.user);
              await loadDriverProfile();
            } else {
              await setStoredToken(null);
              await setCachedUser(null);
              if (mounted) setUser(null);
            }
          } catch {
            // keep cached token if offline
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
  }, [loadDriverProfile]);

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'ar' ? 'en' : 'ar';
      setStoredLang(next).catch(() => {});
      return next;
    });
  };

  const toggleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      setStoredTheme(next).catch(() => {});
      return next;
    });
  };

  const handleAuthenticated = async (u: AuthUser, initialDriver?: DriverProfile | null) => {
    setUser(u);
    if (initialDriver) {
      setDriver(initialDriver);
      return;
    }
    await loadDriverProfile();
  };

  const handleLogout = async () => {
    await stopDriverBackgroundLocation();
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    }
    await setStoredToken(null);
    await setCachedUser(null);
    setUser(null);
    setDriver(null);
  };

  return (
    <SafeAreaProvider>
      {booting ? (
        <SafeAreaView style={styles.bootWrap} edges={['top', 'bottom', 'left', 'right']}>
          <ActivityIndicator size="large" color={COLORS.gold} />
          <Text style={styles.bootText}>وِصَال للمندوب | WESAL · جاري التحميل...</Text>
        </SafeAreaView>
      ) : !user ? (
        <AuthGate
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={handleAuthenticated}
          zones={zones}
        />
      ) : !driver ? (
        <SafeAreaView style={styles.bootWrap} edges={['top', 'bottom', 'left', 'right']}>
          <ActivityIndicator size="large" color={COLORS.gold} />
          <Text style={styles.bootText}>جاري تحميل ملف المندوب...</Text>
          <Pressable onPress={() => loadDriverProfile()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>إعادة المحاولة / Retry</Text>
          </Pressable>
          <Pressable onPress={handleLogout} style={styles.logoutLink}>
            <Text style={styles.logoutLinkText}>تسجيل الخروج / Sign Out</Text>
          </Pressable>
        </SafeAreaView>
      ) : driver.verificationStatus !== 'APPROVED' ? (
        <DriverPendingScreen
          user={user}
          driver={driver}
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onRefreshProfile={loadDriverProfile}
          onLogout={handleLogout}
        />
      ) : (
        <DriverWorkspace
          user={user}
          driver={driver}
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onDriverUpdated={setDriver}
          onUserUpdated={setUser}
          onLogout={handleLogout}
        />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootWrap: { flex: 1, backgroundColor: COLORS.obsidian, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  bootText: { color: COLORS.goldBright, fontSize: 13, fontWeight: '700' },
  retryBtn: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.gold },
  retryBtnText: { color: COLORS.obsidian, fontSize: 13, fontWeight: '800' },
  logoutLink: { paddingHorizontal: 16, paddingVertical: 8 },
  logoutLinkText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
});
