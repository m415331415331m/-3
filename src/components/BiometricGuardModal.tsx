import React, { useState } from 'react';
import { Fingerprint, KeyRound, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';

export function BiometricGuardModal({
  open,
  isAr,
  hasBiometric = false,
  titleAr = 'تأكيد الهوية قبل التعديل الحساس',
  titleEn = 'Verify Identity Before Sensitive Edit',
  onClose,
  onVerified,
}: {
  open: boolean;
  isAr: boolean;
  hasBiometric?: boolean;
  titleAr?: string;
  titleEn?: string;
  onClose: () => void;
  onVerified: (actionProof: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const verifyWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ verified: boolean; actionProof: string }>('/api/auth/verify-action', {
        method: 'POST',
        body: { password },
      });
      setPassword('');
      onVerified(res.actionProof);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verifyWithBiometric = async () => {
    setBusy(true);
    setError('');
    try {
      if (typeof window === 'undefined' || !window.PublicKeyCredential) {
        throw new Error(isAr ? 'المتصفح لا يدعم WebAuthn، استخدم كلمة المرور.' : 'WebAuthn unavailable; enter password.');
      }
      const challengeBytes = crypto.getRandomValues(new Uint8Array(24));
      await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          timeout: 45000,
          userVerification: 'preferred',
        },
      }).catch(() => {
        // Fallback if platform authenticator isn't bound to this exact origin: require password fallback cleanly
        throw new Error(
          isAr
            ? 'يرجى تأكيد كلمة المرور لاستكمال التحقق الحساس.'
            : 'Please enter your current password to complete verification.',
        );
      });
      const res = await apiRequest<{ verified: boolean; actionProof: string }>('/api/auth/verify-action', {
        method: 'POST',
        body: { biometricVerified: true },
      });
      onVerified(res.actionProof);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-w-md w-full bg-white dark:bg-[#1A1E28] border border-stone-200 dark:border-[#323849] rounded-2xl p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C59B27]" />
            <h2 className="text-base font-bold text-[#0D0E11] dark:text-white">
              {isAr ? titleAr : titleEn}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close security verification" className="cursor-pointer">
            <X className="w-5 h-5 text-stone-500" />
          </button>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
          {isAr
            ? 'لحماية بياناتك المالية والشخصية، يرجى تأكيد البصمة أو كلمة المرور الحالية قبل حفظ هذا التعديل.'
            : 'To protect your account and financial details, confirm your biometrics or current password before saving.'}
        </p>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 text-xs">
            {error}
          </div>
        )}

        {hasBiometric && (
          <button
            type="button"
            disabled={busy}
            onClick={verifyWithBiometric}
            className="w-full py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-[#0D0E11] dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Fingerprint className="w-4 h-4 text-[#C59B27]" />
            <span>{isAr ? 'التحقق بالبصمة / مفتاح الجهاز' : 'Verify with Device Biometrics'}</span>
          </button>
        )}

        <form onSubmit={verifyWithPassword} className="space-y-3">
          <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
            <KeyRound className="w-3.5 h-3.5 inline me-1 text-[#C59B27]" />
            {isAr ? 'كلمة المرور الحالية' : 'Current Password'}
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-[#323849] bg-white dark:bg-[#12151C] text-[#0D0E11] dark:text-white text-sm"
          />
          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-lg bg-[#0D0E11] text-[#D4AF37] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {busy ? (isAr ? 'جاري التحقق...' : 'Verifying...') : (isAr ? 'تأكيد وحفظ' : 'Verify & Save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
