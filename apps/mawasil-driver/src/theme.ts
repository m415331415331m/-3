export type ThemeMode = 'light' | 'dark';

export const COLORS = {
  obsidian: '#0D0E11',
  charcoal: '#16181D',
  panel: '#1D2028',
  borderDark: '#2E323D',
  surfaceLight: '#FAF9F7',
  white: '#FFFFFF',
  gold: '#C59B27',
  goldBright: '#D4AF37',
  ink: '#FAF9F7',
  muted: '#A8A29E',
  success: '#22C55E',
  successBg: 'rgba(34,197,94,0.14)',
  danger: '#F87171',
  dangerBg: 'rgba(239,68,68,0.14)',
  warning: '#FBBF24',
  warningBg: 'rgba(251,191,36,0.15)',
};

export interface DriverTheme {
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

export function getDriverTheme(mode: ThemeMode): DriverTheme {
  if (mode === 'light') {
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
  return {
    mode: 'dark',
    headerBg: '#151821',
    headerBorder: '#2E3444',
    bg: '#12151C',
    card: '#1A1E28',
    cardAlt: '#232836',
    border: '#323849',
    inputBg: '#151821',
    inputBorder: '#3C4457',
    text: '#FAF9F7',
    muted: '#B4B9C6',
    gold: '#D4AF37',
    goldBright: '#EAB308',
    goldSoft: 'rgba(212,175,55,0.18)',
    tabBg: '#151821',
    tabActiveBg: '#C59B27',
    tabActiveText: '#0D0E11',
    success: '#22C55E',
    successBg: 'rgba(34,197,94,0.16)',
    danger: '#F87171',
    dangerBg: 'rgba(239,68,68,0.16)',
    warning: '#FBBF24',
    warningBg: 'rgba(251,191,36,0.16)',
  };
}

export const UI_IMAGES = {
  cockpit: require('../assets/ui/courier-cockpit.jpg'),
};

export function formatYER(value: string | number | undefined | null, lang: 'ar' | 'en' = 'ar'): string {
  const num = Math.round(Number(value ?? 0));
  const safeNum = Number.isFinite(num) ? num : 0;
  try {
    return `${safeNum.toLocaleString('en-US')} ${lang === 'ar' ? 'ر.ي' : 'YER'}`;
  } catch {
    return `${safeNum} ${lang === 'ar' ? 'ر.ي' : 'YER'}`;
  }
}
