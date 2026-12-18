import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Server, Shield, Sun, Wifi, WifiOff } from 'lucide-react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { AuthPanel } from './components/AuthPanel';
import { DesktopSupportCard } from './components/DesktopSupportAndSecurity';
import { MerchantWorkspace } from './components/MerchantWorkspace';
import { SysAdminWorkspace } from './components/SysAdminWorkspace';
import { DesktopAuthUser, getDesktopTheme, Lang, SiteConfigDto, ThemeMode } from './types';

const SESSION_KEY = 'wesal_desktop_session_v1';
const THEME_KEY = 'wesal_desktop_theme';
const LANG_KEY = 'wesal_lang';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function resolveDefaultServerUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.location.protocol === 'file:') {
      return 'https://mawasil-ultimate-enterprise-ecosystem.ai.studio';
    }
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'http://localhost:3000';
    }
  }
  return 'https://mawasil-ultimate-enterprise-ecosystem.ai.studio';
}

export default function DesktopApp() {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [serverUrl, setServerUrl] = useState<string>(resolveDefaultServerUrl);
  const [token, setToken] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { token?: string; savedAt?: number };
      if (!parsed.token || !parsed.savedAt || Date.now() - parsed.savedAt > THIRTY_DAYS_MS) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed.token;
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<DesktopAuthUser | null>(null);
  const [hydratingSession, setHydratingSession] = useState<boolean>(() => Boolean(token));
  const [siteConfig, setSiteConfig] = useState<SiteConfigDto | null>(null);
  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'sysadmin'>('admin');
  const [wsConnected, setWsConnected] = useState(false);
  const [wsTick, setWsTick] = useState(0);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const isAr = lang === 'ar';
  const t = useCallback((ar: string, en: string) => (isAr ? ar : en), [isAr]);
  const theme = getDesktopTheme(themeMode);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.body.style.background = theme.bg;
    document.body.style.color = theme.text;
    window.mawasilDesktop
      ?.getConfig()
      .then((c) => {
        if (c?.serverUrl) setServerUrl(c.serverUrl);
      })
      .catch(() => {});
  }, [isAr, lang, theme.bg, theme.text]);

  // Rehydrate persisted 30-day session automatically on launch
  useEffect(() => {
    if (!token || user) {
      setHydratingSession(false);
      return;
    }
    let cancelled = false;
    fetch(`${serverUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data: { authenticated?: boolean; user?: DesktopAuthUser }) => {
        if (cancelled) return;
        if (data?.user) {
          setUser(data.user);
        } else {
          setToken(null);
          try {
            localStorage.removeItem(SESSION_KEY);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // keep token for transient network issues; user stays able to retry
      })
      .finally(() => {
        if (!cancelled) setHydratingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serverUrl, token, user]);

  const apiCall = useCallback(
    async <T,>(path: string, method = 'GET', body?: unknown): Promise<T> => {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${serverUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: string; errorAr?: string };
      if (!res.ok) {
        const msg = isAr ? json.errorAr || json.error || `HTTP ${res.status}` : json.error || json.errorAr || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      return json;
    },
    [isAr, serverUrl, token],
  );

  useEffect(() => {
    fetch(`${serverUrl}/api/public/site-config`)
      .then((r) => r.json())
      .then((cfg) => setSiteConfig(cfg))
      .catch(() => {});
  }, [serverUrl]);

  // Real-Time WebSocket connection for instant dispatch, KDS, KYC, and discount alerts
  useEffect(() => {
    if (!token) {
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
      return;
    }

    const wsBase = serverUrl.replace(/^http/i, 'ws');
    const ws = new WebSocket(`${wsBase}/ws?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as { event?: string; payload?: Record<string, unknown> };
        if (msg.event === 'order:created') {
          window.mawasilDesktop?.notify(
            t('طلب جديد في وِصَال | WESAL', 'New WESAL Order'),
            String(msg.payload?.orderNumber || ''),
          );
          setWsTick((n) => n + 1);
        } else if (
          msg.event === 'order:status_changed' ||
          msg.event === 'driver:location_updated' ||
          msg.event === 'order:reassigned' ||
          msg.event === 'order:message_created' ||
          msg.event === 'discount:updated' ||
          msg.event === 'kyc:updated'
        ) {
          setWsTick((n) => n + 1);
        }
      } catch {
        // Ignore malformed WS frame
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [token, serverUrl, t]);

  // Auto-dismiss transient status toast after 4.5s
  useEffect(() => {
    if (!statusMsg) return;
    const timer = setTimeout(() => setStatusMsg(''), 4500);
    return () => clearTimeout(timer);
  }, [statusMsg]);

  const handleSignOut = async () => {
    if (token) {
      await apiCall('/api/auth/logout', 'POST', {}).catch(() => {});
    }
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    setAdminViewMode('admin');
    setStatusMsg('');
    setError('');
  };

  const isMerchantRole = user?.roleCode === 'MERCHANT' || user?.roleCode === 'MERCHANT_STAFF';
  const isSuperAdmin = user?.roleCode === 'SUPER_ADMIN';
  const isOpsAdmin = user?.roleCode === 'ADMIN' || isSuperAdmin;

  return (
    <div style={{ minHeight: '100vh', height: '100vh', display: 'flex', flexDirection: 'column', background: theme.bg, color: theme.text }}>
      <header
        style={{
          padding: '12px 24px',
          borderBottom: `1px solid ${theme.border}`,
          background: theme.surface,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: theme.gold }}>
            وِصَال | WESAL Desktop ·{' '}
            {!user
              ? t('وحدة التحكم والإدارة المكتبية', 'Management Console')
              : isMerchantRole
                ? t('بوابة التاجر والمطبخ (KDS)', 'Merchant & Kitchen Console')
                : adminViewMode === 'sysadmin' && isSuperAdmin
                  ? t('إدارة النظام والبنية التحتية', 'System Administration')
                  : t('إدارة العمليات المركزية', 'Operations Admin Console')}
          </div>

          {user && isSuperAdmin && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => setAdminViewMode('admin')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: `1px solid ${theme.inputBorder}`,
                  background: adminViewMode === 'admin' ? theme.accent : theme.surfaceAlt,
                  color: adminViewMode === 'admin' ? theme.accentText : theme.text,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Shield size={13} />
                <span>{t('إدارة العمليات', 'Operations Admin')}</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminViewMode('sysadmin')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: `1px solid ${theme.inputBorder}`,
                  background: adminViewMode === 'sysadmin' ? theme.accent : theme.surfaceAlt,
                  color: adminViewMode === 'sysadmin' ? theme.accentText : theme.text,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Server size={13} />
                <span>{t('إدارة النظام', 'System Admin')}</span>
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {user && (
            <>
              <span
                title={wsConnected ? t('متصل لحظياً', 'Live Connected') : t('إعادة الاتصال...', 'Reconnecting...')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  color: wsConnected ? '#10B981' : theme.textMuted,
                }}
              >
                {wsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
              </span>
              <span style={{ fontSize: 12, color: theme.textMuted }}>
                {user.fullName} ({user.roleCode})
              </span>
            </>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            title={themeMode === 'dark' ? t('الوضع الفاتح', 'Light Mode') : t('الوضع الداكن', 'Dark Mode')}
            style={{
              padding: '6px 10px',
              background: theme.surfaceAlt,
              border: `1px solid ${theme.border}`,
              color: theme.text,
              borderRadius: 6,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 12,
            }}
          >
            {themeMode === 'dark' ? <Sun size={14} color={theme.gold} /> : <Moon size={14} />}
            <span>{themeMode === 'dark' ? t('فاتح', 'Light') : t('داكن', 'Dark')}</span>
          </button>
          <button
            type="button"
            onClick={() => setLang(isAr ? 'en' : 'ar')}
            style={{
              padding: '6px 12px',
              background: theme.surfaceAlt,
              border: `1px solid ${theme.border}`,
              color: theme.text,
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            {isAr ? 'English' : 'العربية'}
          </button>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                padding: '6px 12px',
                background: theme.dangerBg,
                border: 'none',
                color: theme.dangerText,
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {t('تسجيل الخروج', 'Sign Out')}
            </button>
          )}
        </div>
      </header>

      {(error || statusMsg) && (
        <div
          style={{
            padding: '8px 24px',
            background: error ? theme.dangerBg : theme.successBg,
            color: error ? theme.dangerText : theme.successText,
            fontSize: 12,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{error || statusMsg}</span>
          <button
            type="button"
            onClick={() => {
              setError('');
              setStatusMsg('');
            }}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      )}

      {hydratingSession ? (
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, color: theme.textMuted }}>
          {t('جاري استعادة جلسة وِصَال...', 'Restoring WESAL session...')}
        </main>
      ) : !token || !user ? (
        <AuthPanel
          lang={lang}
          theme={theme}
          apiCall={apiCall}
          onChangeLang={setLang}
          onAuthenticated={(tok, usr) => {
            setError('');
            setToken(tok);
            setUser(usr);
            try {
              localStorage.setItem(SESSION_KEY, JSON.stringify({ token: tok, savedAt: Date.now() }));
            } catch {
              // ignore
            }
            setStatusMsg(t('تم تسجيل الدخول في وِصَال بنجاح', 'Signed in to WESAL successfully'));
          }}
        />
      ) : isMerchantRole ? (
        <MerchantWorkspace
          lang={lang}
          theme={theme}
          user={user}
          onUserUpdated={setUser}
          siteConfig={siteConfig}
          apiCall={apiCall}
          serverUrl={serverUrl}
          token={token}
          wsTick={wsTick}
          onStatus={(m) => {
            setError('');
            setStatusMsg(m);
          }}
          onError={setError}
        />
      ) : isOpsAdmin && adminViewMode === 'sysadmin' && isSuperAdmin ? (
        <SysAdminWorkspace
          lang={lang}
          theme={theme}
          apiCall={apiCall}
          onStatus={(m) => {
            setError('');
            setStatusMsg(m);
          }}
          onError={setError}
        />
      ) : isOpsAdmin ? (
        <AdminWorkspace
          lang={lang}
          theme={theme}
          siteConfig={siteConfig}
          apiCall={apiCall}
          serverUrl={serverUrl}
          token={token}
          wsTick={wsTick}
          onStatus={(m) => {
            setError('');
            setStatusMsg(m);
          }}
          onError={setError}
        />
      ) : (
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ maxWidth: 420, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 16, padding: 24, textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 8px', color: theme.dangerText }}>{t('دور غير مخول لتطبيق سطح المكتب', 'Unauthorized Role')}</h2>
            <p style={{ fontSize: 13, color: theme.textMuted, marginBottom: 16 }}>
              {t('تطبيق وِصَال المكتبي مخصص للتجار وإدارة العمليات وإدارة النظام فقط.', 'WESAL Desktop console is restricted to Merchant and Admin accounts.')}
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: theme.accent, color: theme.accentText, fontWeight: 700, cursor: 'pointer' }}
            >
              {t('تسجيل الخروج', 'Sign Out')}
            </button>
          </div>
        </main>
      )}

      <footer style={{ padding: '8px 24px', borderTop: `1px solid ${theme.border}`, background: theme.bg, flexShrink: 0 }}>
        <DesktopSupportCard lang={lang} theme={theme} compact />
      </footer>
    </div>
  );
}
