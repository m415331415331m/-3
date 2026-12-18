import React, { useCallback, useEffect, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
import { DriverPendingScreen } from './src/screens/DriverPendingScreen';
import { DriverWorkspace } from './src/screens/DriverWorkspace';
import { stopDriverBackgroundLocation } from './src/services/backgroundLocation';
import { COLORS, getDriverTheme, type ThemeMode } from './src/theme';
import type { AuthUser, DeliveryZone, DriverProfile } from './src/types';

const DRIVER_PROFILE_CACHE_KEY = 'wesal_driver_profile_cache_v1';
const DRIVER_ZONES_CACHE_KEY = 'wesal_driver_zones_cache_v1';

export default function App() {
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [storageReady, setStorageReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [syncingProfile, setSyncingProfile] = useState(false);

  const loadDriverProfile = useCallback(async () => {
    setSyncingProfile(true);
    try {
      const res = await apiRequest<{ driver: DriverProfile }>('/api/driver/profile', { timeoutMs: 6000 });
      setDriver(res.driver);
      void setCachedJson(DRIVER_PROFILE_CACHE_KEY, res.driver);
    } catch {
      // Preserve cached driver on transient network latency
    } finally {
      setSyncingProfile(false);
    }
  }, []);

  useEffect(() => {
    I18nManager.allowRTL(true);
    let mounted = true;
    (async () => {
      try {
        const [savedLang, savedTheme, token, cachedUser, cachedDriver, cachedZones] = await Promise.all([
          getStoredLang(),
          getStoredTheme(),
          getStoredToken(),
          getCachedUser<AuthUser>(),
          getCachedJson<DriverProfile>(DRIVER_PROFILE_CACHE_KEY),
          getCachedJson<DeliveryZone[]>(DRIVER_ZONES_CACHE_KEY),
        ]);
        if (!mounted) return;
        setLang(savedLang);
        setThemeMode(savedTheme);
        if (Array.isArray(cachedZones)) setZones(cachedZones);
        if (cachedUser && cachedUser.roleCode === 'DRIVER' && token) {
          setUser(cachedUser);
          if (cachedDriver) setDriver(cachedDriver);
        }
        // Unblock initial UI immediately in milliseconds
        setStorageReady(true);

        // Silent background session & profile verification
        if (token) {
          apiRequest<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session', { timeoutMs: 5000 })
            .then(async (session) => {
              if (!mounted) return;
              if (session.authenticated && session.user && session.user.roleCode === 'DRIVER') {
                await setCachedUser(JSON.stringify(session.user));
                if (mounted) setUser(session.user);
                void loadDriverProfile();
              } else {
                await setStoredToken(null);
                await setCachedUser(null);
                await setCachedJson(DRIVER_PROFILE_CACHE_KEY, null);
                if (mounted) {
                  setUser(null);
                  setDriver(null);
                }
              }
            })
            .catch(() => {
              // Keep cached token & profile if offline
            });
        }

        apiRequest<{ zones: DeliveryZone[] }>('/api/public/zones', { timeoutMs: 5000 })
          .then((zRes) => {
            if (!mounted) return;
            const list = zRes.zones ?? [];
            setZones(list);
            void setCachedJson(DRIVER_ZONES_CACHE_KEY, list);
          })
          .catch(() => {});
      } finally {
        if (mounted) setStorageReady(true);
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
      void setCachedJson(DRIVER_PROFILE_CACHE_KEY, initialDriver);
      return;
    }
    await loadDriverProfile();
  };

  const handleLogout = async () => {
    await stopDriverBackgroundLocation();
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', timeoutMs: 4000 });
    } catch {
      // ignore offline logout
    }
    await setStoredToken(null);
    await setCachedUser(null);
    await setCachedJson(DRIVER_PROFILE_CACHE_KEY, null);
    setUser(null);
    setDriver(null);
  };

  const theme = getDriverTheme(themeMode);

  if (!storageReady) {
    return (
      <SafeAreaProvider>
        <AuthGate
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={handleAuthenticated}
          zones={zones}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {!user ? (
        <AuthGate
          lang={lang}
          themeMode={themeMode}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={handleAuthenticated}
          zones={zones}
        />
      ) : !driver ? (
        <SafeAreaView style={[styles.fallbackWrap, { backgroundColor: theme.bg }]} edges={['top', 'bottom', 'left', 'right']}>
          <View style={[styles.fallbackCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.fallbackTitle, { color: theme.text }]}>
              {lang === 'ar' ? `مرحباً ${user.fullName}` : `Welcome, ${user.fullName}`}
            </Text>
            <Text style={[styles.fallbackDesc, { color: theme.muted }]}>
              {syncingProfile
                ? lang === 'ar'
                  ? 'يتم مزامنة بيانات مركبتك وحالة الاعتماد بالخلفية...'
                  : 'Syncing your driver vehicle and KYC status...'
                : lang === 'ar'
                  ? 'تعذر استرجاع ملف المندوب حالياً، يمكنك إعادة المحاولة مباشرة.'
                  : 'Could not sync driver profile yet, tap retry.'}
            </Text>
            <Pressable onPress={() => loadDriverProfile()} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>{lang === 'ar' ? 'تحديث بيانات المندوب' : 'Sync Driver Profile'}</Text>
            </Pressable>
            <Pressable onPress={handleLogout} style={styles.logoutLink}>
              <Text style={styles.logoutLinkText}>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</Text>
            </Pressable>
          </View>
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
          onDriverUpdated={(next) => {
            setDriver(next);
            void setCachedJson(DRIVER_PROFILE_CACHE_KEY, next);
          }}
          onUserUpdated={setUser}
          onLogout={handleLogout}
        />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fallbackWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackCard: { width: '100%', maxWidth: 400, borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  fallbackTitle: { fontSize: 18, fontWeight: '800' },
  fallbackDesc: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  retryBtn: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, backgroundColor: COLORS.gold },
  retryBtnText: { color: COLORS.obsidian, fontSize: 13, fontWeight: '800' },
  logoutLink: { paddingHorizontal: 16, paddingVertical: 8 },
  logoutLinkText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
});
