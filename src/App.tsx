import { lazy, Suspense } from 'react';
import { Monitor, Smartphone, Store, ArrowLeft, ArrowRight } from 'lucide-react';
import { CustomerWebsiteApp } from './portals/CustomerWebsiteApp';

const CorporateWebsiteApp = lazy(() =>
  import('./portals/CorporateWebsiteApp').then((m) => ({ default: m.CorporateWebsiteApp })),
);

const CORPORATE_ROUTES = [
  '/company',
  '/about',
  '/vision',
  '/services',
  '/how-it-works',
  '/partner',
  '/drive',
  '/driver',
  '/driver/register',
  '/register-driver',
  '/drivers',
  '/careers',
  '/help-center',
];

function DesktopRequiredNotice() {
  const isAr =
    typeof window !== 'undefined' &&
    (window.localStorage.getItem('wesal_lang') || window.localStorage.getItem('mawasil_lang') || 'ar') !== 'en';

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#FAF9F7] dark:bg-[#12151C] text-[#0D0E11] dark:text-[#F3F4F6] flex items-center justify-center p-6"
    >
      <div className="max-w-lg w-full bg-white dark:bg-[#1A1E28] rounded-2xl border border-stone-200 dark:border-[#323849] p-8 space-y-5 text-center shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-[#0D0E11] text-[#D4AF37] flex items-center justify-center mx-auto">
          <Monitor className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-[#0D0E11] dark:text-white">
          {isAr
            ? 'بوابات الإدارة والتجار متاحة عبر برنامج وِصَال Desktop'
            : 'Partner & Operations Portals Run on WESAL Desktop'}
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
          {isAr
            ? 'وفقاً لهندسة منظومة وِصَال المعزولة، يعمل المتجر العام على الويب للعملاء والزوار فقط، بينما تُدار عمليات التجار وشاشات المطبخ وإدارة العمليات وإدارة النظام حصرياً عبر تطبيق سطح المكتب لنظام Windows.'
            : 'Under WESAL’s isolated multi-application architecture, the public website serves Customers and Corporate visitors only. Merchant Operations, KDS, Operations Admin, and System Admin run exclusively in the Windows Desktop Console.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <a
            href="/downloads"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D0E11] text-[#D4AF37] text-xs font-bold hover:bg-[#1E2027]"
          >
            <Smartphone className="w-4 h-4" />
            <span>
              {isAr ? 'تنزيل التطبيقات والبرنامج' : 'Download Desktop & Mobile Apps'}
            </span>
          </a>
          <a
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            <Store className="w-4 h-4" />
            <span>{isAr ? 'العودة إلى متجر وِصَال' : 'Return to WESAL Storefront'}</span>
            {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
          </a>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';

  if (
    pathname === '/sysadmin' ||
    pathname.startsWith('/sysadmin/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/merchant' ||
    pathname.startsWith('/merchant/')
  ) {
    return <DesktopRequiredNotice />;
  }

  if (
    CORPORATE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
  ) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FAF9F7] dark:bg-[#12151C] flex items-center justify-center text-sm text-stone-500 dark:text-stone-400">
            وِصَال | WESAL ...
          </div>
        }
      >
        <CorporateWebsiteApp />
      </Suspense>
    );
  }

  return <CustomerWebsiteApp />;
}
