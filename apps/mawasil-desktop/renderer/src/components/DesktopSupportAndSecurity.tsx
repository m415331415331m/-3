import React, { useState } from 'react';
import { PhoneCall, ShieldCheck, X } from 'lucide-react';
import { ApiCallFn, DesktopTheme, Lang } from '../types';

export function DesktopSupportCard({
  lang,
  theme,
  compact = false,
}: {
  lang: Lang;
  theme: DesktopTheme;
  compact?: boolean;
}) {
  const isAr = lang === 'ar';
  return (
    <div
      style={{
        background: theme.surface,
        border: `1px solid ${theme.border}`,
        borderRadius: 10,
        padding: compact ? '10px 14px' : '14px 16px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        fontSize: 12,
      }}
    >
      <div>
        <div style={{ fontWeight: 700, color: theme.gold, marginBottom: 2 }}>
          {isAr ? 'فريق الدعم الفني — وِصَال | WESAL' : 'Technical Support Team — WESAL'}
        </div>
        <div style={{ color: theme.textMuted }}>
          {isAr
            ? 'أُنشئ بواسطة شركة معمري تيك البرمجيات للمهندس محمود المعمري'
            : 'Engineered by Maamari Tech Software — Eng. Mahmoud Al-Maamari'}
        </div>
      </div>
      <a
        href="tel:+967771540727"
        dir="ltr"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '7px 12px',
          borderRadius: 8,
          background: theme.accent,
          color: theme.accentText,
          fontWeight: 700,
          textDecoration: 'none',
          fontSize: 12,
        }}
      >
        <PhoneCall size={14} />
        <span>+967 771 540 727</span>
      </a>
    </div>
  );
}

export function DesktopBiometricModal({
  open,
  lang,
  theme,
  apiCall,
  actionTitle,
  onClose,
  onVerified,
}: {
  open: boolean;
  lang: Lang;
  theme: DesktopTheme;
  apiCall: ApiCallFn;
  actionTitle: string;
  onClose: () => void;
  onVerified: (actionProof: string) => Promise<void>;
}) {
  const isAr = lang === 'ar';
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiCall<{ actionProof: string }>('/api/auth/verify-action', 'POST', {
        currentPassword: password,
      });
      await onVerified(res.actionProof);
      setPassword('');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 60,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 420,
          background: theme.surface,
          border: `1px solid ${theme.border}`,
          borderRadius: 14,
          padding: 20,
          display: 'grid',
          gap: 12,
          color: theme.text,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
            <ShieldCheck size={18} color={theme.gold} />
            <span>{isAr ? 'تحقق أمني لإتمام التعديل الحساس' : 'Security Step-Up Verification'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: theme.textMuted, cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ fontSize: 12, color: theme.textMuted, lineHeight: 1.5 }}>
          {actionTitle}
        </div>

        {error && (
          <div style={{ padding: 8, borderRadius: 8, background: theme.dangerBg, color: theme.dangerText, fontSize: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10 }}>
          <input
            type="password"
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isAr ? 'أدخل كلمة المرور الحالية للتأكيد' : 'Enter current password to confirm'}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              border: `1px solid ${theme.inputBorder}`,
              background: theme.inputBg,
              color: theme.text,
              fontSize: 13,
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                border: `1px solid ${theme.border}`,
                background: 'transparent',
                color: theme.text,
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                border: 'none',
                background: theme.accent,
                color: theme.accentText,
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              {loading ? (isAr ? 'جاري التحقق...' : 'Verifying...') : isAr ? 'تأكيد وحفظ' : 'Verify & Confirm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
