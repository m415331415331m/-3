export type Lang = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';

export interface DesktopTheme {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  gold: string;
  inputBg: string;
  inputBorder: string;
  dangerBg: string;
  dangerText: string;
  successBg: string;
  successText: string;
  warnBg: string;
  warnText: string;
}

export function getDesktopTheme(mode: ThemeMode): DesktopTheme {
  if (mode === 'light') {
    return {
      mode: 'light',
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F5F9',
      border: '#E2E8F0',
      text: '#0F172A',
      textMuted: '#64748B',
      accent: '#C59B27',
      accentText: '#FFFFFF',
      gold: '#926F0F',
      inputBg: '#FFFFFF',
      inputBorder: '#CBD5E1',
      dangerBg: '#FEE2E2',
      dangerText: '#991B1B',
      successBg: '#DCFCE7',
      successText: '#166534',
      warnBg: '#FEF3C7',
      warnText: '#92400E',
    };
  }
  return {
    mode: 'dark',
    bg: '#12151C',
    surface: '#1A1E28',
    surfaceAlt: '#232836',
    border: '#323849',
    text: '#F8FAFC',
    textMuted: '#B4B9C6',
    accent: '#C59B27',
    accentText: '#12151C',
    gold: '#E2C044',
    inputBg: '#12151C',
    inputBorder: '#3B4254',
    dangerBg: '#7F1D1D',
    dangerText: '#FEF2F2',
    successBg: '#064E3B',
    successText: '#ECFDF5',
    warnBg: '#242014',
    warnText: '#E2C044',
  };
}

export interface DesktopAuthUser {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  roleCode: 'MERCHANT' | 'MERCHANT_STAFF' | 'ADMIN' | 'SUPER_ADMIN' | string;
  preferredLang?: Lang;
  payoutBankName?: string;
  payoutAccountNumber?: string;
  payoutHolderName?: string;
}

export interface OneTimeDiscountDto {
  id: number;
  code: string;
  storeId: number | null;
  discountType: 'PERCENT' | 'FIXED' | string;
  discountValue: string;
  maxDiscount: string;
  reason: string;
  issuedByRole: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CONSUMED' | string;
  isLocked: boolean;
  approvedAt?: string | null;
  consumedAt?: string | null;
  createdAt: string;
}

export interface SiteConfigDto {
  deliveryDefaults: {
    countryCode: string;
    countryNameAr: string;
    countryNameEn: string;
    defaultCity: string;
    defaultLat: number;
    defaultLng: number;
    currencyCode: string;
    currencySymbolAr: string;
    currencySymbolEn: string;
    currencyDecimals: number;
    phonePrefix: string;
    baseDeliveryFee: number;
    extraPerKmFee: number;
    minDriverEarning: number;
    defaultCommissionBps: number;
    driverOfferTimeoutSec: number;
    deliveryOtpRequired?: boolean;
  };
  companyProfile?: Record<string, string>;
  supportTeam?: {
    nameAr: string;
    nameEn: string;
    phone: string;
  };
  maintenanceMode?: { enabled?: boolean; messageAr?: string; messageEn?: string };
}

export function formatMoneyDesktop(
  amount: number | string | null | undefined,
  lang: Lang,
  currencyCode = 'YER',
): string {
  const n = Number(amount ?? 0);
  const code = (currencyCode || 'YER').toUpperCase();
  const dec = code === 'YER' ? 0 : 2;
  const lbl = code === 'YER' ? (lang === 'ar' ? 'ر.ي' : 'YER') : code;
  return `${(Number.isFinite(n) ? n : 0).toFixed(dec)} ${lbl}`;
}

export async function exportDesktopCsv(filename: string, csvText: string): Promise<{ saved: boolean; filePath?: string }> {
  if (window.mawasilDesktop?.saveExport) {
    return window.mawasilDesktop.saveExport(filename, csvText);
  }
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { saved: true, filePath: filename };
}

export type ApiCallFn = <T>(path: string, method?: string, body?: unknown) => Promise<T>;

declare global {
  interface Window {
    mawasilDesktop?: {
      getConfig: () => Promise<{ serverUrl: string }>;
      setServerUrl: (url: string) => Promise<{ serverUrl: string }>;
      saveExport: (filename: string, content: string) => Promise<{ saved: boolean; filePath?: string }>;
      notify: (title: string, body: string) => Promise<{ ok: boolean }>;
      print: () => Promise<{ ok: boolean }>;
    };
  }
}
