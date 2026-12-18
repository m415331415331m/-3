import type { ImageSourcePropType } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export const COLORS = {
  obsidian: '#0D0E11',
  charcoal: '#191B20',
  surfaceLight: '#FAF9F7',
  white: '#FFFFFF',
  borderLight: '#E7E5E4',
  borderMuted: '#D6D3D1',
  gold: '#C59B27',
  goldBright: '#D4AF37',
  goldSoft: '#FEF3C7',
  ink: '#141519',
  muted: '#57534E',
  success: '#15803D',
  successBg: '#DCFCE7',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
};

export interface CustomerTheme {
  mode: ThemeMode;
  headerBg: string;
  headerBorder: string;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  inputBg: string;
  inputBorder: string;
  text: string;
  muted: string;
  gold: string;
  goldBright: string;
  goldSoft: string;
  tabBg: string;
  tabActiveBg: string;
  tabActiveText: string;
  success: string;
  successBg: string;
  danger: string;
  dangerBg: string;
  warning: string;
  warningBg: string;
}

export function getCustomerTheme(mode: ThemeMode): CustomerTheme {
  if (mode === 'dark') {
    return {
      mode: 'dark',
      headerBg: '#0D0E11',
      headerBorder: '#272A34',
      bg: '#111318',
      card: '#191C24',
      cardAlt: '#212530',
      border: '#2D3140',
      inputBg: '#111318',
      inputBorder: '#353A4A',
      text: '#F5F5F4',
      muted: '#A8A29E',
      gold: '#C59B27',
      goldBright: '#EAB308',
      goldSoft: 'rgba(197,155,39,0.18)',
      tabBg: '#0D0E11',
      tabActiveBg: '#C59B27',
      tabActiveText: '#0D0E11',
      success: '#4ADE80',
      successBg: 'rgba(34,197,94,0.16)',
      danger: '#F87171',
      dangerBg: 'rgba(239,68,68,0.16)',
      warning: '#FBBF24',
      warningBg: 'rgba(251,191,36,0.16)',
    };
  }
  return {
    mode: 'light',
    headerBg: '#0D0E11',
    headerBorder: '#23262F',
    bg: '#FAF9F7',
    card: '#FFFFFF',
    cardAlt: '#F5F5F4',
    border: '#E7E5E4',
    inputBg: '#FFFFFF',
    inputBorder: '#D6D3D1',
    text: '#141519',
    muted: '#57534E',
    gold: '#C59B27',
    goldBright: '#D4AF37',
    goldSoft: '#FEF3C7',
    tabBg: '#FFFFFF',
    tabActiveBg: '#0D0E11',
    tabActiveText: '#D4AF37',
    success: '#15803D',
    successBg: '#DCFCE7',
    danger: '#B91C1C',
    dangerBg: '#FEE2E2',
    warning: '#B45309',
    warningBg: '#FEF3C7',
  };
}

export const UI_IMAGES = {
  hero: require('../assets/ui/customer-hero.jpg'),
  restaurant: require('../assets/ui/yemeni-cuisine.jpg'),
  grocery: require('../assets/ui/grocery-market.jpg'),
  pharmacy: require('../assets/ui/pharmacy-care.jpg'),
  retail: require('../assets/ui/coffee-retail.jpg'),
};

export function resolveCatalogImage(
  imageUrl?: string | null,
  fallbackType: 'restaurant' | 'grocery' | 'pharmacy' | 'retail' | string = 'restaurant',
): ImageSourcePropType {
  const url = String(imageUrl || '').trim();
  if (url.includes('yemeni-cuisine')) return UI_IMAGES.restaurant;
  if (url.includes('grocery-market')) return UI_IMAGES.grocery;
  if (url.includes('pharmacy-care')) return UI_IMAGES.pharmacy;
  if (url.includes('coffee-retail')) return UI_IMAGES.retail;
  if (url.includes('customer-hero')) return UI_IMAGES.hero;
  if (url.startsWith('https://') || url.startsWith('http://')) {
    return { uri: url };
  }
  switch (fallbackType) {
    case 'grocery':
      return UI_IMAGES.grocery;
    case 'pharmacy':
      return UI_IMAGES.pharmacy;
    case 'retail':
      return UI_IMAGES.retail;
    default:
      return UI_IMAGES.restaurant;
  }
}

export function formatYER(value: string | number | undefined | null, lang: 'ar' | 'en' = 'ar'): string {
  const num = Math.round(Number(value ?? 0));
  const safeNum = Number.isFinite(num) ? num : 0;
  try {
    return `${safeNum.toLocaleString('en-US')} ${lang === 'ar' ? 'ر.ي' : 'YER'}`;
  } catch {
    return `${safeNum} ${lang === 'ar' ? 'ر.ي' : 'YER'}`;
  }
}
