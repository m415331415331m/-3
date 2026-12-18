import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { apiRequest } from '../api/client';
import { DriverSupportCard } from '../components/DriverSupportCard';
import { COLORS, getDriverTheme, type ThemeMode } from '../theme';
import type { AuthUser, DriverDocumentItem, DriverProfile } from '../types';

interface DriverPendingScreenProps {
  user: AuthUser;
  driver: DriverProfile;
  lang: 'ar' | 'en';
  themeMode: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onRefreshProfile: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function DriverPendingScreen({
  user,
  driver,
  lang,
  themeMode,
  onToggleLang,
  onToggleTheme,
  onRefreshProfile,
  onLogout,
}: DriverPendingScreenProps) {
  const isAr = lang === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const insets = useSafeAreaInsets();
  const theme = getDriverTheme(themeMode);

  const [docs, setDocs] = useState<DriverDocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadDocs = useCallback(async () => {
    try {
      const res = await apiRequest<{ documents: DriverDocumentItem[] }>('/api/driver/documents');
      setDocs(res.documents ?? []);
    } catch {
      setDocs([]);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const pickAndUpload = async (docType: 'NATIONAL_ID' | 'DRIVER_LICENSE' | 'VEHICLE_REG', existingDoc?: DriverDocumentItem) => {
    setErr('');
    setMsg('');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErr(t('يرجى السماح بالوصول للصور لاختيار الوثيقة.', 'Please grant photo library access to attach documents.'));
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.7,
    });
    if (picked.canceled || !picked.assets?.[0]?.base64) return;

    setUploadingType(docType);
    try {
      const up = await apiRequest<{ fileUrl: string }>('/api/uploads', {
        method: 'POST',
        body: {
          filename: `${docType.toLowerCase()}-${Date.now()}.jpg`,
          dataBase64: picked.assets[0].base64,
          entityType: 'DRIVER',
        },
      });
      if (existingDoc && existingDoc.status === 'NEEDS_RESIGN') {
        await apiRequest(`/api/driver/documents/${existingDoc.id}/resign`, {
          method: 'POST',
          body: {
            fileUrl: up.fileUrl,
            note: t('تمت إعادة رفع الوثيقة الموقّعة', 'Re-signed document uploaded'),
          },
        });
        setMsg(t('تمت إعادة رفع الوثيقة الموقّعة وإرسالها للمراجعة الفورية.', 'Re-signed document submitted for instant admin review.'));
      } else {
        await apiRequest('/api/driver/documents', {
          method: 'POST',
          body: { docType, fileUrl: up.fileUrl },
        });
        setMsg(t('تم رفع الوثيقة بنجاح وهي قيد المراجعة.', 'Document uploaded cleanly for KYC review.'));
      }
      await loadDocs();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploadingType(null);
    }
  };

  const hasResignRequired = docs.some((d) => d.status === 'NEEDS_RESIGN');

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.headerBg }]} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={theme.headerBg} />
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.headerBorder }]}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={onToggleTheme} style={styles.pillBtn}>
            <Text style={styles.pillBtnText}>{themeMode === 'dark' ? '☀️' : '🌙'}</Text>
          </Pressable>
          <Pressable onPress={onToggleLang} style={styles.pillBtn}>
            <Text style={styles.pillBtnText}>{isAr ? 'EN' : 'عربي'}</Text>
          </Pressable>
        </View>
        <View style={{ alignItems: isAr ? 'flex-end' : 'flex-start' }}>
          <Text style={styles.brand}>{t('وِصَال للمندوب | WESAL · KYC', 'WESAL DRIVER · KYC')}</Text>
          <Text style={styles.sub}>{user.fullName}</Text>
        </View>
      </View>

      <ScrollView
        style={[styles.scroll, { backgroundColor: theme.bg }]}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: Math.max(insets.bottom, 24) + 64 }]}
      >
        <View style={[styles.statusCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.statusTag, { color: driver.verificationStatus === 'REJECTED' ? theme.danger : theme.warning }]}>
            {hasResignRequired
              ? t('مطلوب إعادة توقيع ورفع وثيقة محددة من الإدارة', 'Re-Signature Requested by Admin')
              : driver.verificationStatus === 'REJECTED'
                ? t('مرفوض — يرجى إعادة رفع الوثائق', 'KYC Rejected — Please re-upload')
                : t('قيد المراجعة والاعتماد من الإدارة', 'Pending Admin Verification')}
          </Text>
          <Text style={[styles.title, { color: theme.text }]}>{t('توثيق حساب الكابتن الميداني', 'Driver Fleet Onboarding Verification')}</Text>
          <Text style={[styles.desc, { color: theme.muted }]}>
            {t(
              'بعد رفع صور الهوية الوطنية ورخصة القيادة واستمارة المركبة واعتمادها من مركز العمليات، ستفتح لك شاشة استقبال الطلبات مباشرة.',
              'Upload your National ID, Driver License, and Vehicle Registration. Dispatch Radar unlocks immediately once approved by Operations.',
            )}
          </Text>
          <Text style={styles.meta}>
            {driver.vehicleType} · {driver.plateNumber || '—'}
          </Text>
        </View>

        {err ? <Text style={[styles.errText, { backgroundColor: theme.dangerBg, color: theme.danger }]}>{err}</Text> : null}
        {msg ? <Text style={[styles.okText, { backgroundColor: theme.successBg, color: theme.success }]}>{msg}</Text> : null}

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t('وثائق التوثيق المطلوبة (KYC)', 'Required Verification Documents')}</Text>
          {(
            [
              { type: 'NATIONAL_ID', ar: 'صورة الهوية الوطنية', en: 'National ID Photo' },
              { type: 'DRIVER_LICENSE', ar: 'رخصة القيادة السارية', en: 'Valid Driving License' },
              { type: 'VEHICLE_REG', ar: 'استمارة / ملكية المركبة', en: 'Vehicle Registration' },
            ] as const
          ).map((item) => {
            const uploaded = docs.find((d) => d.docType === item.type);
            const needsResign = uploaded?.status === 'NEEDS_RESIGN';
            return (
              <View key={item.type} style={[styles.docRow, { borderTopColor: theme.border }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.docLabel, { color: theme.text }]}>{isAr ? item.ar : item.en}</Text>
                  <Text style={[styles.sub, { color: needsResign ? theme.warning : theme.muted }]}>
                    {uploaded
                      ? needsResign
                        ? t('⚠️ مطلوب إعادة التوقيع والرفع', '⚠️ Re-Signature Requested')
                        : `${t('الحالة:', 'Status:')} ${uploaded.status}`
                      : t('لم يتم الرفع بعد', 'Not uploaded yet')}
                  </Text>
                  {needsResign && uploaded?.resignReason ? (
                    <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '700' }}>
                      {t('السبب:', 'Reason:')} {uploaded.resignReason}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => pickAndUpload(item.type, uploaded)}
                  disabled={uploadingType === item.type}
                  style={[styles.goldBtn, needsResign && { backgroundColor: theme.warning }]}
                >
                  {uploadingType === item.type ? (
                    <ActivityIndicator color={COLORS.obsidian} />
                  ) : (
                    <Text style={styles.goldBtnText}>
                      {needsResign ? t('إعادة التوقيع والرفع', 'Re-Sign & Upload') : uploaded ? t('تحديث', 'Replace') : t('رفع الآن', 'Upload')}
                    </Text>
                  )}
                </Pressable>
              </View>
            );
          })}
          {loadingDocs ? <ActivityIndicator color={COLORS.gold} /> : null}
        </View>

        <Pressable onPress={onRefreshProfile} style={styles.refreshBtn}>
          <Text style={styles.refreshBtnText}>{t('تحديث حالة الاعتماد الآن', 'Check Approval Status Now')}</Text>
        </Pressable>

        <DriverSupportCard lang={lang} theme={theme} />

        <Pressable onPress={onLogout} style={[styles.logoutBtn, { backgroundColor: theme.dangerBg }]}>
          <Text style={[styles.logoutBtnText, { color: theme.danger }]}>{t('تسجيل الخروج', 'Sign Out')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.obsidian },
  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 8 : 4,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDark,
  },
  pillBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.borderDark },
  pillBtnText: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  brand: { color: COLORS.goldBright, fontSize: 15, fontWeight: '800' },
  sub: { color: COLORS.muted, fontSize: 11 },
  scroll: { flex: 1, backgroundColor: COLORS.charcoal },
  scrollPad: { flexGrow: 1, padding: 16, paddingBottom: 72, gap: 14 },
  statusCard: { backgroundColor: COLORS.panel, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: COLORS.gold, gap: 8 },
  statusTag: { color: COLORS.warning, fontSize: 12, fontWeight: '800' },
  title: { color: COLORS.ink, fontSize: 18, fontWeight: '800' },
  desc: { color: '#D6D3D1', fontSize: 13, lineHeight: 20 },
  meta: { color: COLORS.goldBright, fontSize: 12, fontWeight: '700' },
  errText: { color: COLORS.danger, backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 12, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  okText: { color: COLORS.success, backgroundColor: COLORS.successBg, padding: 12, borderRadius: 12, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  card: { backgroundColor: COLORS.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: COLORS.borderDark, gap: 10 },
  cardTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.borderDark },
  docLabel: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  goldBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  goldBtnText: { color: COLORS.obsidian, fontSize: 12, fontWeight: '800' },
  refreshBtn: { backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  refreshBtnText: { color: COLORS.obsidian, fontSize: 14, fontWeight: '800' },
  logoutBtn: { backgroundColor: COLORS.dangerBg, borderRadius: 12, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(248,113,113,0.4)' },
  logoutBtnText: { color: COLORS.danger, fontSize: 13, fontWeight: '800' },
});
