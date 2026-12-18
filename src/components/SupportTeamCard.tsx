import { Phone, Headset, Ticket } from 'lucide-react';

export function SupportTeamCard({
  isAr,
  variant = 'card',
  onOpenTicket,
}: {
  isAr: boolean;
  variant?: 'card' | 'footer';
  onOpenTicket?: () => void;
}) {
  const credit = isAr
    ? 'أُنشئ بواسطة شركة معمري تيك البرمجيات للمهندس محمود المعمري'
    : 'Engineered by Maamari Tech Software — Eng. Mahmoud Al-Maamari';
  const phoneDisplay = '+967 771 540 727';

  if (variant === 'footer') {
    return (
      <div className="space-y-2 text-xs">
        <div className="font-semibold text-stone-200 flex items-center gap-1.5">
          <Headset className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>{isAr ? 'فريق الدعم الفني' : 'Technical Support Team'}</span>
        </div>
        <p className="text-stone-400 leading-relaxed">{credit}</p>
        <a
          href="tel:+967771540727"
          dir="ltr"
          className="inline-flex items-center gap-1.5 text-[#D4AF37] font-mono font-semibold hover:underline"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>{phoneDisplay}</span>
        </a>
      </div>
    );
  }

  return (
    <div className="p-5 rounded-2xl bg-amber-50/70 dark:bg-[#1A1D24] border border-amber-200 dark:border-stone-800 space-y-3">
      <div className="flex items-center gap-2 text-[#C59B27] font-bold text-xs">
        <Headset className="w-4 h-4" />
        <span>{isAr ? 'فريق الدعم الفني المباشر — وِصَال | WESAL' : 'Direct Technical Support Team — WESAL'}</span>
      </div>
      <p className="text-sm font-semibold text-[#0D0E11] dark:text-white leading-relaxed">{credit}</p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <a
          href="tel:+967771540727"
          dir="ltr"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D0E11] text-[#D4AF37] text-xs font-mono font-bold hover:bg-[#1C1F26]"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>{phoneDisplay}</span>
        </a>
        {onOpenTicket && (
          <button
            type="button"
            onClick={onOpenTicket}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold hover:bg-white dark:hover:bg-stone-800 cursor-pointer"
          >
            <Ticket className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>{isAr ? 'فتح تذكرة دعم' : 'Open Support Ticket'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
