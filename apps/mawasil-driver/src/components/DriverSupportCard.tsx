import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DriverTheme } from '../theme';

interface DriverSupportCardProps {
  lang: 'ar' | 'en';
  theme: DriverTheme;
}

export function DriverSupportCard({ lang, theme }: DriverSupportCardProps) {
  const isAr = lang === 'ar';
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.kicker, { color: theme.gold }]}>
        {isAr ? 'فريق الدعم الفني وتطوير الأنظمة' : 'Technical Support & Engineering Team'}
      </Text>
      <Text style={[styles.title, { color: theme.text }]}>
        {isAr
          ? 'أُنشئ بواسطة شركة معمري تيك البرمجيات للمهندس محمود المعمري'
          : 'Engineered by Maamari Tech Software — Eng. Mahmoud Al-Maamari'}
      </Text>
      <Pressable
        onPress={() => Linking.openURL('tel:+967771540727').catch(() => {})}
        style={[styles.phoneBtn, { backgroundColor: theme.goldSoft, borderColor: theme.gold }]}
      >
        <Text style={[styles.phoneText, { color: theme.mode === 'dark' ? theme.goldBright : '#141519' }]}>
          📞 {isAr ? 'اتصال مباشر:' : 'Direct Phone:'} +967 771 540 727
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  phoneBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  phoneText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
