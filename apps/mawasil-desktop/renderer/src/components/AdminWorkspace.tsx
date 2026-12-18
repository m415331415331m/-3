import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Eye,
  FileText,
  LayoutDashboard,
  Lock,
  MapPin,
  Menu,
  MessageSquare,
  Settings,
  TicketPercent,
  Users,
  X,
} from 'lucide-react';
import {
  ApiCallFn,
  DesktopTheme,
  exportDesktopCsv,
  formatMoneyDesktop,
  Lang,
  OneTimeDiscountDto,
  SiteConfigDto,
} from '../types';

type AdminTab =
  | 'overview'
  | 'live-ops'
  | 'orders'
  | 'approvals'
  | 'customers'
  | 'coupons'
  | 'tickets'
  | 'finance'
  | 'zones'
  | 'settings'
  | 'audit';

interface AdminWorkspaceProps {
  lang: Lang;
  theme: DesktopTheme;
  siteConfig: SiteConfigDto | null;
  apiCall: ApiCallFn;
  serverUrl: string;
  token: string;
  wsTick: number;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminWorkspace({
  lang,
  theme,
  siteConfig,
  apiCall,
  serverUrl,
  token,
  wsTick,
  onStatus,
  onError,
}: AdminWorkspaceProps) {
  const isAr = lang === 'ar';
  const t = useCallback((ar: string, en: string) => (isAr ? ar : en), [isAr]);
  const currency = siteConfig?.deliveryDefaults.currencyCode || 'YER';
  const defaultCity = siteConfig?.deliveryDefaults.defaultCity || 'صنعاء';
  const defaultLat = siteConfig?.deliveryDefaults.defaultLat ?? 15.3694;
  const defaultLng = siteConfig?.deliveryDefaults.defaultLng ?? 44.191;

  const PREFS_KEY = 'wesal_desktop_admin_prefs_v1';
  const loadSavedPrefs = () => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  };
  const savedPrefs = loadSavedPrefs();

  const [tab, setTab] = useState<AdminTab>((savedPrefs.tab as AdminTab) || 'overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState(savedPrefs.orderStatusFilter || 'ALL');
  const [orderSearch, setOrderSearch] = useState(savedPrefs.orderSearch || '');
  const [orderSort, setOrderSort] = useState<'newest' | 'highestTotal' | 'lowestTotal'>(
    (savedPrefs.orderSort as 'newest' | 'highestTotal' | 'lowestTotal') || 'newest',
  );
  const [dashboard, setDashboard] = useState<Record<string, any> | null>(null);
  const [liveOps, setLiveOps] = useState<{
    activeOrders: Array<{ id: number; orderNumber: string; status: string; deliveryAddressText: string }>;
    onlineDrivers: Array<{ id: number; fullName: string; plateNumber: string; currentLat: number | null; currentLng: number | null }>;
  } | null>(null);
  const [documents, setDocuments] = useState<Array<Record<string, any>>>([]);
  const [docStatusFilter, setDocStatusFilter] = useState<'ALL' | 'PENDING' | 'NEEDS_RESIGN'>(
    (savedPrefs.docStatusFilter as 'ALL' | 'PENDING' | 'NEEDS_RESIGN') || 'PENDING',
  );
  const [inspectDoc, setInspectDoc] = useState<Record<string, any> | null>(null);
  const [docReviewNote, setDocReviewNote] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ tab, orderStatusFilter, docStatusFilter, orderSearch, orderSort }),
      );
    } catch {
      // ignore
    }
  }, [tab, orderStatusFilter, docStatusFilter, orderSearch, orderSort]);

  const [customers, setCustomers] = useState<Array<Record<string, any>>>([]);
  const [usersList, setUsersList] = useState<Array<Record<string, any>>>([]);
  const [coupons, setCoupons] = useState<Array<Record<string, any>>>([]);
  const [oneTimeDiscounts, setOneTimeDiscounts] = useState<OneTimeDiscountDto[]>([]);
  const [oneTimeForm, setOneTimeForm] = useState({
    code: '',
    discountType: 'PERCENT' as 'PERCENT' | 'FIXED',
    discountValue: '20',
    maxDiscount: '5000',
    reason: '',
    approveImmediately: false,
  });

  const [tickets, setTickets] = useState<Array<Record<string, any>>>([]);
  const [finance, setFinance] = useState<{
    payments: Array<Record<string, any>>;
    settlements: Array<Record<string, any>>;
    refunds: Array<Record<string, any>>;
  } | null>(null);

  const [walletAdjust, setWalletAdjust] = useState({ userId: '', amount: '', note: '' });
  const [ticketReplyMap, setTicketReplyMap] = useState<Record<number, string>>({});
  const [zoneForm, setZoneForm] = useState({ nameAr: '', nameEn: '', city: defaultCity, baseFee: '1000', perKmFee: '300', radiusKm: '18' });
  const [couponForm, setCouponForm] = useState({ code: '', discountType: 'PERCENT', discountValue: '15', minOrderAmount: '2000', maxDiscount: '5000' });
  const [settlementForm, setSettlementForm] = useState({ entityType: 'MERCHANT', entityId: '', grossAmount: '', commissionAmount: '0', netPayout: '' });
  const [refundForm, setRefundForm] = useState({ orderId: '', amount: '', reason: '' });
  const [settingsForm, setSettingsForm] = useState({
    defaultCity,
    currencyCode: currency,
    baseDeliveryFee: String(siteConfig?.deliveryDefaults.baseDeliveryFee ?? 1000),
    extraPerKmFee: String(siteConfig?.deliveryDefaults.extraPerKmFee ?? 300),
    defaultCommissionBps: String(siteConfig?.deliveryDefaults.defaultCommissionBps ?? 1500),
    officialEmail: siteConfig?.companyProfile?.officialEmail || '',
    officialPhone: siteConfig?.companyProfile?.officialPhone || '',
    hqAddressAr: siteConfig?.companyProfile?.hqAddressAr || '',
  });

  const loadAdmin = useCallback(async () => {
    try {
      const [dash, live, docs, cust, usrs, cpns, otds, tks, fin] = await Promise.all([
        apiCall<Record<string, any>>('/api/admin/dashboard'),
        apiCall<NonNullable<typeof liveOps>>('/api/admin/live-ops').catch(() => null),
        apiCall<{ documents: typeof documents }>('/api/admin/documents').catch(() => ({ documents: [] })),
        apiCall<{ customers: typeof customers }>('/api/admin/customers').catch(() => ({ customers: [] })),
        apiCall<{ users: typeof usersList }>('/api/admin/users').catch(() => ({ users: [] })),
        apiCall<{ coupons: typeof coupons }>('/api/admin/coupons').catch(() => ({ coupons: [] })),
        apiCall<{ discounts: OneTimeDiscountDto[] }>('/api/admin/one-time-discounts').catch(() => ({ discounts: [] })),
        apiCall<{ tickets: typeof tickets }>('/api/admin/tickets').catch(() => ({ tickets: [] })),
        apiCall<NonNullable<typeof finance>>('/api/admin/finance').catch(() => null),
      ]);
      setDashboard(dash);
      if (live) setLiveOps(live);
      setDocuments(docs.documents ?? []);
      setCustomers(cust.customers ?? []);
      setUsersList(usrs.users ?? []);
      setCoupons(cpns.coupons ?? []);
      setOneTimeDiscounts(otds.discounts ?? []);
      setTickets(tks.tickets ?? []);
      if (fin) setFinance(fin);
    } catch (err) {
      onError((err as Error).message);
    }
  }, [apiCall, onError]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin, wsTick]);

  const handleExportCsv = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/admin/reports/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const saved = await exportDesktopCsv('wesal-operations-report.csv', text);
      if (saved.saved) onStatus(t('تم تصدير تقرير العمليات بنجاح', 'Operations CSV exported'));
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const handleDocReview = async (docId: number, status: 'APPROVED' | 'NEEDS_RESIGN' | 'REJECTED') => {
    try {
      await apiCall(`/api/admin/documents/${docId}/review`, 'POST', {
        status,
        reviewNote: docReviewNote.trim(),
        resignReason: status === 'NEEDS_RESIGN' ? docReviewNote.trim() || t('يرجى إعادة التوقيع بوضوح', 'Please re-sign clearly') : undefined,
      });
      setInspectDoc(null);
      setDocReviewNote('');
      await loadAdmin();
      onStatus(
        status === 'APPROVED'
          ? t('تم اعتماد الوثيقة وتفعيل الحساب المرتبط فوراً', 'Document approved & account activated immediately')
          : status === 'NEEDS_RESIGN'
            ? t('تم إرسال طلب إعادة التوقيع بنجاح', 'Re-signature request dispatched')
            : t('تم رفض الوثيقة', 'Document rejected'),
      );
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const cardStyle: React.CSSProperties = {
    background: theme.surface,
    border: `1px solid ${theme.border}`,
    borderRadius: 10,
    padding: 16,
  };
  const inputStyle: React.CSSProperties = {
    padding: '8px 10px',
    borderRadius: 6,
    background: theme.inputBg,
    color: theme.text,
    border: `1px solid ${theme.inputBorder}`,
    fontSize: 12,
  };

  const navItems: Array<{ id: AdminTab; ar: string; en: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', ar: 'نظرة عامة', en: 'Overview', Icon: LayoutDashboard },
    { id: 'live-ops', ar: 'العمليات الحية والخريطة', en: 'Live Ops & Map', Icon: Activity },
    { id: 'orders', ar: 'الطلبات والتوجيه', en: 'Orders & Dispatch', Icon: ClipboardList },
    { id: 'approvals', ar: 'الاعتمادات ووثائق KYC', en: 'Approvals & KYC', Icon: CheckCircle2 },
    { id: 'customers', ar: 'العملاء والمحافظ والحسابات', en: 'Users & Wallets', Icon: Users },
    { id: 'coupons', ar: 'كوبونات المنصة والخصم الاستثنائي', en: 'Coupons & 1x Discount', Icon: TicketPercent },
    { id: 'tickets', ar: 'تذاكر الدعم', en: 'Support Tickets', Icon: MessageSquare },
    { id: 'finance', ar: 'المالية والتسويات', en: 'Finance & Payouts', Icon: DollarSign },
    { id: 'zones', ar: 'مناطق التغطية', en: 'Delivery Zones', Icon: MapPin },
    { id: 'settings', ar: 'إعدادات المنصة والعملة', en: 'Platform Settings', Icon: Settings },
    { id: 'audit', ar: 'سجل التدقيق', en: 'Audit Logs', Icon: FileText },
  ];

  const pendingDocsCount = documents.filter((d) => d.status === 'PENDING' || d.status === 'NEEDS_RESIGN').length;
  const visibleDocs = documents.filter((d) => (docStatusFilter === 'ALL' ? true : d.status === docStatusFilter));

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
      {!sidebarCollapsed && (
        <aside style={{ width: 255, borderInlineEnd: `1px solid ${theme.border}`, background: theme.surface, padding: 16, display: 'grid', gap: 6, alignContent: 'start', overflowY: 'auto' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: theme.gold, padding: '4px 8px', textTransform: 'uppercase' }}>
            {t('إدارة العمليات المركزية', 'Operations Admin')}
          </div>
          {navItems.map((it) => {
            const IconComp = it.Icon;
            const active = tab === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setTab(it.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  textAlign: 'start',
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  background: active ? theme.accent : 'transparent',
                  color: active ? theme.accentText : theme.text,
                  fontWeight: active ? 700 : 500,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <IconComp size={15} />
                  <span>{isAr ? it.ar : it.en}</span>
                </span>
                {it.id === 'approvals' && pendingDocsCount > 0 && (
                  <span style={{ padding: '2px 6px', borderRadius: 99, background: theme.warnBg, color: theme.warnText, fontSize: 10, fontWeight: 700 }}>
                    {pendingDocsCount}
                  </span>
                )}
              </button>
            );
          })}
        </aside>
      )}

      <main style={{ flex: 1, padding: 24, overflowY: 'auto', display: 'grid', gap: 16, alignContent: 'start' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              style={{ padding: '6px 10px', background: theme.surfaceAlt, color: theme.gold, border: `1px solid ${theme.border}`, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}
            >
              <Menu size={14} />
              <span>{sidebarCollapsed ? t('إظهار القائمة', 'Show Menu') : t('طي القائمة', 'Collapse')}</span>
            </button>
            <div style={{ fontSize: 12, color: theme.textMuted }}>{defaultCity} · {currency}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={handleExportCsv} style={{ padding: '7px 12px', background: theme.surfaceAlt, color: theme.gold, border: `1px solid ${theme.border}`, borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
              {t('تصدير CSV', 'Export CSV')}
            </button>
            <button type="button" onClick={() => (window.mawasilDesktop?.print ? window.mawasilDesktop.print() : window.print())} style={{ padding: '7px 12px', background: theme.surfaceAlt, color: theme.text, border: `1px solid ${theme.border}`, borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
              {t('طباعة', 'Print')}
            </button>
            <button type="button" onClick={() => loadAdmin()} style={{ padding: '7px 12px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
              {t('تحديث', 'Refresh')}
            </button>
          </div>
        </div>

        {dashboard && tab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
            <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('إجمالي الطلبات', 'Total Orders')}</div><div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{dashboard.kpis.totalOrders}</div></div>
            <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('طلبات نشطة الآن', 'Active Orders')}</div><div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{dashboard.kpis.activeOrders}</div></div>
            <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('الإيرادات المحققة', 'Delivered Revenue')}</div><div style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: theme.gold }}>{formatMoneyDesktop(dashboard.kpis.totalRevenue, lang, currency)}</div></div>
            <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('المندوبون المتصلون', 'Online Drivers')}</div><div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{dashboard.kpis.onlineDrivers} / {dashboard.kpis.totalDrivers}</div></div>
          </div>
        )}

        {tab === 'live-ops' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>{t('الطلبات النشطة حالياً', 'Active Orders Monitor')} ({liveOps?.activeOrders.length ?? 0})</h3>
              {liveOps?.activeOrders.length ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {liveOps.activeOrders.map((o) => (
                    <div key={o.id} style={{ padding: 10, borderRadius: 8, background: theme.surfaceAlt, border: `1px solid ${theme.border}`, fontSize: 12 }}>
                      <strong>{o.orderNumber}</strong> · {o.status} · {o.deliveryAddressText}
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: theme.textMuted }}>{t('لا توجد طلبات نشطة حالياً.', 'No active orders right now.')}</p>
              )}
            </div>

            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>{t('إحداثيات المندوبين الحقيقية (GPS)', 'Live Driver Telemetry (Real GPS)')} ({liveOps?.onlineDrivers.length ?? 0})</h3>
              {liveOps?.onlineDrivers.length ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {liveOps.onlineDrivers.map((d) => (
                    <div key={d.id} style={{ padding: 10, borderRadius: 8, background: theme.surfaceAlt, border: `1px solid ${theme.border}`, fontSize: 12 }}>
                      <strong>{d.fullName}</strong> ({d.plateNumber}) —{' '}
                      {d.currentLat !== null && d.currentLng !== null
                        ? `Lat: ${d.currentLat.toFixed(5)}, Lng: ${d.currentLng.toFixed(5)}`
                        : t('بانتظار إرسال GPS الفعلي', 'Waiting for real GPS ping')}
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: theme.textMuted }}>{t('لا يوجد مندوبون متصلون الآن.', 'No drivers online right now.')}</p>
              )}
            </div>
          </div>
        )}

        {dashboard && tab === 'orders' && (() => {
          const q = orderSearch.trim().toLowerCase();
          const filteredOrders = [...(dashboard.orders || [])]
            .filter((o: Record<string, any>) => orderStatusFilter === 'ALL' || o.status === orderStatusFilter)
            .filter((o: Record<string, any>) =>
              !q || `${o.orderNumber || ''} ${o.deliveryAddressText || ''} ${o.status || ''}`.toLowerCase().includes(q),
            )
            .sort((a: Record<string, any>, b: Record<string, any>) => {
              if (orderSort === 'highestTotal') return Number(b.totalAmount || 0) - Number(a.totalAmount || 0);
              if (orderSort === 'lowestTotal') return Number(a.totalAmount || 0) - Number(b.totalAmount || 0);
              return Number(b.id || 0) - Number(a.id || 0);
            });
          return (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={t('بحث برقم الطلب أو العنوان...', 'Search order # or address...')}
                  style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                />
                <select
                  value={orderSort}
                  onChange={(e) => setOrderSort(e.target.value as 'newest' | 'highestTotal' | 'lowestTotal')}
                  style={inputStyle}
                >
                  <option value="newest">{t('الأحدث أولاً', 'Newest First')}</option>
                  <option value="highestTotal">{t('الأعلى قيمة', 'Highest Amount')}</option>
                  <option value="lowestTotal">{t('الأقل قيمة', 'Lowest Amount')}</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['ALL', 'PENDING', 'PREPARING', 'READY_FOR_PICKUP', 'COURIER_ASSIGNED', 'ON_THE_WAY', 'DELIVERED', 'CANCELLED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      border: `1px solid ${theme.border}`,
                      background: orderStatusFilter === st ? theme.accent : theme.surface,
                      color: orderStatusFilter === st ? theme.accentText : theme.text,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
              {filteredOrders.length === 0 ? (
                <div style={cardStyle}>{t('لا توجد طلبات مسجلة في هذا التصنيف.', 'No orders recorded in this filter.')}</div>
              ) : (
                filteredOrders.map((ord: Record<string, any>) => (
                  <div key={ord.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{ord.orderNumber} · {ord.status}</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>{ord.deliveryAddressText} · {formatMoneyDesktop(ord.totalAmount, lang, ord.currencyCode || currency)}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiCall(`/api/admin/orders/${ord.id}/reassign`, 'POST', {});
                          onStatus(t(`تم تشغيل إعادة التوجيه للطلب ${ord.orderNumber}`, `Re-dispatched ${ord.orderNumber}`));
                          await loadAdmin();
                        }}
                        style={{ padding: '7px 12px', background: theme.accent, color: theme.accentText, border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}
                      >
                        {t('توجيه', 'Dispatch')}
                      </button>
                      {!['DELIVERED', 'CANCELLED'].includes(ord.status) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiCall(`/api/admin/orders/${ord.id}/override-status`, 'POST', {
                              status: 'CANCELLED',
                              reason: 'Cancelled via WESAL Desktop Operations Console',
                            });
                            onStatus(t(`تم إلغاء الطلب ${ord.orderNumber}`, `Cancelled ${ord.orderNumber}`));
                            await loadAdmin();
                          }}
                          style={{ padding: '7px 12px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 12 }}
                        >
                          {t('إلغاء إداري', 'Override Cancel')}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          );
        })()}

        {dashboard && tab === 'approvals' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <h3 style={{ margin: 0 }}>{t('اعتماد المتاجر', 'Merchant Approvals')}</h3>
            {dashboard.merchants.map((m: Record<string, any>) => (
              <div key={m.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{isAr ? m.nameAr : m.nameEn} ({m.verificationStatus})</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/merchants/${m.id}/verify`, 'POST', { status: 'APPROVED' }); await loadAdmin(); onStatus(t('تم اعتماد المتجر وتفعيله فوراً', 'Merchant approved & activated')); }} style={{ padding: '6px 12px', background: '#15803D', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('اعتماد', 'Approve')}</button>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/merchants/${m.id}/verify`, 'POST', { status: 'REJECTED' }); await loadAdmin(); }} style={{ padding: '6px 12px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('رفض', 'Reject')}</button>
                </div>
              </div>
            ))}

            <h3 style={{ margin: 0 }}>{t('اعتماد المندوبين', 'Driver Approvals')}</h3>
            {dashboard.drivers.map((d: Record<string, any>) => (
              <div key={d.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>{d.fullName} — {d.plateNumber} ({d.verificationStatus})</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/drivers/${d.id}/verify`, 'POST', { status: 'APPROVED' }); await loadAdmin(); onStatus(t('تم اعتماد المندوب', 'Driver approved')); }} style={{ padding: '6px 12px', background: '#15803D', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('اعتماد', 'Approve')}</button>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/drivers/${d.id}/verify`, 'POST', { status: 'NEEDS_MORE_INFO' }); await loadAdmin(); }} style={{ padding: '6px 12px', background: '#B45309', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('استكمال وثائق', 'Request Info')}</button>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/drivers/${d.id}/verify`, 'POST', { status: 'SUSPENDED' }); await loadAdmin(); }} style={{ padding: '6px 12px', background: '#4B5563', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('تعليق', 'Suspend')}</button>
                  <button type="button" onClick={async () => { await apiCall(`/api/admin/drivers/${d.id}/verify`, 'POST', { status: 'REJECTED' }); await loadAdmin(); }} style={{ padding: '6px 12px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('رفض', 'Reject')}</button>
                </div>
              </div>
            ))}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>{t('طابور مراجعة ومعاينة وثائق التوثيق (KYC)', 'KYC Document Inspector & Queue')}</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['PENDING', 'NEEDS_RESIGN', 'ALL'] as const).map((flt) => (
                  <button
                    key={flt}
                    type="button"
                    onClick={() => setDocStatusFilter(flt)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: `1px solid ${theme.border}`,
                      background: docStatusFilter === flt ? theme.accent : theme.surface,
                      color: docStatusFilter === flt ? theme.accentText : theme.text,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {flt}
                  </button>
                ))}
              </div>
            </div>

            {visibleDocs.length === 0 ? (
              <div style={cardStyle}>{t('لا توجد وثائق في هذا التصنيف — الطابور فارغ.', 'No documents in this filter — queue clear.')}</div>
            ) : (
              visibleDocs.map((doc) => (
                <div key={doc.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ fontSize: 12 }}>
                    <strong>{doc.entityType} #{doc.entityId}</strong> · {doc.docType} · {doc.ownerName} ({doc.status})
                    {doc.resignReason && <div style={{ fontSize: 11, color: '#F59E0B' }}>{doc.resignReason}</div>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectDoc(doc);
                        setDocReviewNote(doc.resignReason || doc.reviewNote || '');
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', background: theme.surfaceAlt, color: theme.gold, border: `1px solid ${theme.border}`, borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
                    >
                      <Eye size={13} />
                      <span>{t('معاينة المستند', 'Inspect')}</span>
                    </button>
                    <button type="button" onClick={() => handleDocReview(doc.id, 'APPROVED')} style={{ padding: '5px 10px', background: '#15803D', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{t('قبول', 'Approve')}</button>
                    <button type="button" onClick={() => handleDocReview(doc.id, 'NEEDS_RESIGN')} style={{ padding: '5px 10px', background: '#B45309', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{t('إعادة توقيع', 'Re-Sign')}</button>
                    <button type="button" onClick={() => handleDocReview(doc.id, 'REJECTED')} style={{ padding: '5px 10px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{t('رفض', 'Reject')}</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'customers' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>{t('تعديل رصيد محفظة مستخدم', 'Adjust User Wallet Balance')}</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiCall('/api/admin/wallets/credit', 'POST', {
                    userId: Number(walletAdjust.userId),
                    amount: Number(walletAdjust.amount),
                    note: walletAdjust.note,
                  });
                  setWalletAdjust({ userId: '', amount: '', note: '' });
                  onStatus(t('تم تحديث رصيد المحفظة', 'Wallet updated'));
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <input required type="number" placeholder="User ID" value={walletAdjust.userId} onChange={(e) => setWalletAdjust({ ...walletAdjust, userId: e.target.value })} style={{ ...inputStyle, width: 120 }} />
                <input required type="number" placeholder={t(`المبلغ (${currency})`, `Amount (${currency})`)} value={walletAdjust.amount} onChange={(e) => setWalletAdjust({ ...walletAdjust, amount: e.target.value })} style={{ ...inputStyle, width: 150 }} />
                <input required placeholder={t('السبب / الملاحظة', 'Note')} value={walletAdjust.note} onChange={(e) => setWalletAdjust({ ...walletAdjust, note: e.target.value })} style={{ ...inputStyle, flex: 1 }} />
                <button type="submit" style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer' }}>{t('تطبيق', 'Apply')}</button>
              </form>
            </div>

            <h3 style={{ margin: 0 }}>{t('العملاء المسجلون', 'Customers')} ({customers.length})</h3>
            {customers.map((c) => (
              <div key={c.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <div><strong>#{c.userId} {c.fullName}</strong> · {c.email} · {c.phone}</div>
                <div>{t('الطلبات:', 'Orders:')} {c.ordersCount} · {formatMoneyDesktop(c.totalSpent, lang, currency)} · Pts {c.loyaltyPoints}</div>
              </div>
            ))}

            <h3 style={{ margin: 0 }}>{t('حسابات المستخدمين والأدوار', 'Platform User Accounts')} ({usersList.length})</h3>
            {usersList.map((u) => (
              <div key={u.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span><strong>#{u.id} {u.fullName}</strong> ({u.email}) · {u.roleCode} · {u.isActive ? t('نشط', 'Active') : t('معطل', 'Suspended')}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiCall(`/api/admin/users/${u.id}`, 'PATCH', { isActive: !u.isActive });
                    await loadAdmin();
                  }}
                  style={{ padding: '5px 10px', background: u.isActive ? '#7F1D1D' : '#15803D', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}
                >
                  {u.isActive ? t('تعطيل', 'Suspend') : t('تفعيل', 'Activate')}
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'coupons' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>{t('كوبونات المنصة العامة', 'General Platform Coupons')}</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiCall('/api/admin/coupons', 'POST', {
                    code: couponForm.code,
                    discountType: couponForm.discountType,
                    discountValue: Number(couponForm.discountValue),
                    minOrderAmount: Number(couponForm.minOrderAmount),
                    maxDiscount: Number(couponForm.maxDiscount),
                  });
                  setCouponForm({ code: '', discountType: 'PERCENT', discountValue: '15', minOrderAmount: '2000', maxDiscount: '5000' });
                  await loadAdmin();
                  onStatus(t('تم إنشاء كوبون المنصة', 'Platform coupon created'));
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
              >
                <input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} placeholder="WESAL2026" style={inputStyle} />
                <select value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })} style={inputStyle}>
                  <option value="PERCENT">PERCENT (%)</option>
                  <option value="FIXED">FIXED ({currency})</option>
                </select>
                <input required type="number" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} placeholder="Value" style={{ ...inputStyle, width: 90 }} />
                <input type="number" value={couponForm.minOrderAmount} onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: e.target.value })} placeholder="Min Order" style={{ ...inputStyle, width: 110 }} />
                <input type="number" value={couponForm.maxDiscount} onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: e.target.value })} placeholder="Max Discount" style={{ ...inputStyle, width: 110 }} />
                <button type="submit" style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
                  {t('إضافة كوبون عام', 'Create Platform Coupon')}
                </button>
              </form>
              <div style={{ display: 'grid', gap: 6 }}>
                {coupons.map((cp) => (
                  <div key={cp.id} style={{ padding: 10, borderRadius: 8, background: theme.surfaceAlt, fontSize: 12 }}>
                    <strong>{cp.code}</strong> · {cp.discountType} ({cp.discountValue}) · Max {formatMoneyDesktop(cp.maxDiscount, lang, currency)} · Used {cp.usedCount}
                  </div>
                ))}
              </div>
            </div>

            {/* Admin One-Time Exceptional Discounts Queue */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Lock size={16} color={theme.gold} />
                <h3 style={{ margin: 0 }}>{t('اعتماد الخصومات الاستثنائية لمرة واحدة (قفل عدم التكرار)', 'One-Time Exceptional Discounts (Single-Approval Desk)')}</h3>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiCall('/api/admin/one-time-discounts', 'POST', {
                      code: oneTimeForm.code || undefined,
                      discountType: oneTimeForm.discountType,
                      discountValue: Number(oneTimeForm.discountValue),
                      maxDiscount: Number(oneTimeForm.maxDiscount),
                      reason: oneTimeForm.reason || t('تعويض / خصم إداري لمرة واحدة', 'Admin one-time compensation discount'),
                      approveImmediately: oneTimeForm.approveImmediately,
                    });
                    setOneTimeForm({ code: '', discountType: 'PERCENT', discountValue: '20', maxDiscount: '5000', reason: '', approveImmediately: false });
                    await loadAdmin();
                    onStatus(t('تم تسجيل الخصم الاستثنائي', 'One-time discount saved'));
                  } catch (err) {
                    onError((err as Error).message);
                  }
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}
              >
                <input value={oneTimeForm.code} onChange={(e) => setOneTimeForm({ ...oneTimeForm, code: e.target.value.toUpperCase() })} placeholder={t('الكود (تلقائي عند الترك فارغاً)', 'Code (auto if empty)')} style={inputStyle} />
                <select value={oneTimeForm.discountType} onChange={(e) => setOneTimeForm({ ...oneTimeForm, discountType: e.target.value as 'PERCENT' | 'FIXED' })} style={inputStyle}>
                  <option value="PERCENT">PERCENT (%)</option>
                  <option value="FIXED">FIXED ({currency})</option>
                </select>
                <input required type="number" value={oneTimeForm.discountValue} onChange={(e) => setOneTimeForm({ ...oneTimeForm, discountValue: e.target.value })} style={{ ...inputStyle, width: 90 }} />
                <input type="number" value={oneTimeForm.maxDiscount} onChange={(e) => setOneTimeForm({ ...oneTimeForm, maxDiscount: e.target.value })} style={{ ...inputStyle, width: 100 }} />
                <input value={oneTimeForm.reason} onChange={(e) => setOneTimeForm({ ...oneTimeForm, reason: e.target.value })} placeholder={t('سبب الإصدار', 'Reason')} style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input type="checkbox" checked={oneTimeForm.approveImmediately} onChange={(e) => setOneTimeForm({ ...oneTimeForm, approveImmediately: e.target.checked })} />
                  <span>{t('اعتماد فوري', 'Auto-Approve')}</span>
                </label>
                <button type="submit" style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
                  {t('إصدار خصم إداري 1x', 'Issue 1x Discount')}
                </button>
              </form>

              <div style={{ display: 'grid', gap: 8 }}>
                {oneTimeDiscounts.map((otd) => {
                  const locked = otd.isLocked || otd.status !== 'PENDING';
                  return (
                    <div key={otd.id} style={{ padding: 10, borderRadius: 8, background: theme.surfaceAlt, border: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 12 }}>
                      <div>
                        <strong style={{ color: theme.gold }}>{otd.code}</strong> · {otd.discountType} ({otd.discountValue}) · Store #{otd.storeId ?? 'ALL'} ·{' '}
                        <span style={{ fontWeight: 700 }}>{otd.status}</span>
                        {otd.isLocked && <span style={{ marginInlineStart: 6, color: theme.textMuted }}>🔒 {t('مقفل', 'Locked')}</span>}
                        <div style={{ fontSize: 11, color: theme.textMuted }}>{otd.reason}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={async () => {
                            try {
                              await apiCall(`/api/one-time-discounts/${otd.id}/approve`, 'POST', {});
                              await loadAdmin();
                              onStatus(t(`تم اعتماد ${otd.code} لمرة واحدة`, `Approved ${otd.code}`));
                            } catch (err) {
                              onError((err as Error).message);
                            }
                          }}
                          style={{ padding: '5px 10px', background: locked ? theme.surface : '#15803D', color: locked ? theme.textMuted : '#fff', border: `1px solid ${theme.border}`, borderRadius: 6, cursor: locked ? 'not-allowed' : 'pointer', fontSize: 11 }}
                        >
                          {locked ? t('تم الاعتماد/مقفل', 'Locked') : t('اعتماد وحيد', 'Approve Once')}
                        </button>
                        {!locked && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiCall(`/api/one-time-discounts/${otd.id}/reject`, 'POST', {});
                                await loadAdmin();
                              } catch (err) {
                                onError((err as Error).message);
                              }
                            }}
                            style={{ padding: '5px 10px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}
                          >
                            {t('رفض', 'Reject')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'tickets' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {tickets.map((tk) => (
              <div key={tk.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}>
                  <span>#{tk.id} {tk.subject}</span>
                  <span>{tk.status}</span>
                </div>
                <div style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>{tk.contactName} ({tk.contactEmail})</div>
                <p style={{ fontSize: 12, marginTop: 8 }}>{tk.message}</p>
                {tk.adminReply && <div style={{ fontSize: 12, color: theme.gold, marginBottom: 8 }}>{t('الرد:', 'Reply:')} {tk.adminReply}</div>}
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input value={ticketReplyMap[tk.id] ?? ''} onChange={(e) => setTicketReplyMap({ ...ticketReplyMap, [tk.id]: e.target.value })} placeholder={t('اكتب رد الإدارة...', 'Write reply...')} style={{ ...inputStyle, flex: 1 }} />
                  <button
                    type="button"
                    onClick={async () => {
                      const reply = ticketReplyMap[tk.id]?.trim();
                      if (!reply) return;
                      await apiCall(`/api/admin/tickets/${tk.id}/reply`, 'POST', { reply, status: 'RESOLVED' });
                      setTicketReplyMap({ ...ticketReplyMap, [tk.id]: '' });
                      await loadAdmin();
                    }}
                    style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}
                  >
                    {t('إرسال الرد', 'Send Reply')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'finance' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
              <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('المدفوعات', 'Payments')}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{finance?.payments.length ?? 0}</div></div>
              <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('التسويات المالية', 'Settlements')}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{finance?.settlements.length ?? 0}</div></div>
              <div style={cardStyle}><div style={{ fontSize: 12, color: theme.textMuted }}>{t('المرتجعات', 'Refunds')}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{finance?.refunds.length ?? 0}</div></div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiCall('/api/admin/finance/settlements', 'POST', {
                  entityType: settlementForm.entityType,
                  entityId: Number(settlementForm.entityId),
                  grossAmount: Number(settlementForm.grossAmount),
                  commissionAmount: Number(settlementForm.commissionAmount),
                  netPayout: Number(settlementForm.netPayout),
                });
                setSettlementForm({ entityType: 'MERCHANT', entityId: '', grossAmount: '', commissionAmount: '0', netPayout: '' });
                await loadAdmin();
                onStatus(t('تم تسجيل التسوية المالية', 'Settlement recorded'));
              }}
              style={{ ...cardStyle, display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <select value={settlementForm.entityType} onChange={(e) => setSettlementForm({ ...settlementForm, entityType: e.target.value })} style={inputStyle}>
                <option value="MERCHANT">MERCHANT</option>
                <option value="DRIVER">DRIVER</option>
              </select>
              <input required type="number" placeholder="Entity ID" value={settlementForm.entityId} onChange={(e) => setSettlementForm({ ...settlementForm, entityId: e.target.value })} style={{ ...inputStyle, width: 100 }} />
              <input required type="number" placeholder="Gross" value={settlementForm.grossAmount} onChange={(e) => setSettlementForm({ ...settlementForm, grossAmount: e.target.value })} style={{ ...inputStyle, width: 110 }} />
              <input required type="number" placeholder="Net Payout" value={settlementForm.netPayout} onChange={(e) => setSettlementForm({ ...settlementForm, netPayout: e.target.value })} style={{ ...inputStyle, width: 110 }} />
              <button type="submit" style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
                {t('تسجيل تسوية', 'Create Settlement')}
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiCall('/api/admin/finance/refunds', 'POST', {
                  orderId: Number(refundForm.orderId),
                  amount: Number(refundForm.amount),
                  reason: refundForm.reason,
                });
                setRefundForm({ orderId: '', amount: '', reason: '' });
                await loadAdmin();
                onStatus(t('تم تنفيذ الاسترداد المالي', 'Refund processed'));
              }}
              style={{ ...cardStyle, display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <input required type="number" placeholder="Order ID" value={refundForm.orderId} onChange={(e) => setRefundForm({ ...refundForm, orderId: e.target.value })} style={{ ...inputStyle, width: 100 }} />
              <input required type="number" placeholder="Amount" value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} style={{ ...inputStyle, width: 110 }} />
              <input required placeholder={t('سبب الاسترداد', 'Refund Reason')} value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} style={{ ...inputStyle, flex: 1 }} />
              <button type="submit" style={{ padding: '8px 14px', background: '#991B1B', color: '#fff', fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
                {t('إصدار استرداد', 'Issue Refund')}
              </button>
            </form>
          </div>
        )}

        {dashboard && tab === 'zones' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiCall('/api/admin/zones', 'POST', {
                  ...zoneForm,
                  currencyCode: currency,
                  centerLat: defaultLat,
                  centerLng: defaultLng,
                  baseFee: Number(zoneForm.baseFee),
                  perKmFee: Number(zoneForm.perKmFee),
                  radiusKm: Number(zoneForm.radiusKm),
                });
                setZoneForm({ nameAr: '', nameEn: '', city: defaultCity, baseFee: '1000', perKmFee: '300', radiusKm: '18' });
                await loadAdmin();
              }}
              style={{ ...cardStyle, display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <input required placeholder={t('اسم النطاق (عربي)', 'Zone AR')} value={zoneForm.nameAr} onChange={(e) => setZoneForm({ ...zoneForm, nameAr: e.target.value })} style={inputStyle} />
              <input required placeholder={t('الاسم (إنجليزي)', 'Zone EN')} value={zoneForm.nameEn} onChange={(e) => setZoneForm({ ...zoneForm, nameEn: e.target.value })} style={inputStyle} />
              <input required placeholder={t('المدينة', 'City')} value={zoneForm.city} onChange={(e) => setZoneForm({ ...zoneForm, city: e.target.value })} style={{ ...inputStyle, width: 120 }} />
              <input required type="number" placeholder={t('الرسوم الأساسية', 'Base Fee')} value={zoneForm.baseFee} onChange={(e) => setZoneForm({ ...zoneForm, baseFee: e.target.value })} style={{ ...inputStyle, width: 110 }} />
              <button type="submit" style={{ padding: '8px 14px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{t('إضافة نطاق', 'Add Zone')}</button>
            </form>

            {dashboard.zones.map((z: Record<string, any>) => (
              <div key={z.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div><strong>{isAr ? z.nameAr : z.nameEn}</strong> — {z.city} · {z.radiusKm} km · {formatMoneyDesktop(z.baseFee, lang, z.currencyCode || currency)}</div>
                <button type="button" onClick={async () => { await apiCall(`/api/admin/zones/${z.id}`, 'DELETE'); await loadAdmin(); }} style={{ padding: '5px 10px', background: '#7F1D1D', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{t('حذف', 'Delete')}</button>
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiCall('/api/admin/settings', 'PUT', {
                deliveryDefaults: {
                  defaultCity: settingsForm.defaultCity,
                  currencyCode: settingsForm.currencyCode,
                  baseDeliveryFee: Number(settingsForm.baseDeliveryFee),
                  extraPerKmFee: Number(settingsForm.extraPerKmFee),
                  defaultCommissionBps: Number(settingsForm.defaultCommissionBps),
                },
                companyProfile: {
                  officialEmail: settingsForm.officialEmail,
                  officialPhone: settingsForm.officialPhone,
                  hqAddressAr: settingsForm.hqAddressAr,
                },
              });
              onStatus(t('تم حفظ إعدادات المنصة المركزية', 'Platform settings updated'));
            }}
            style={{ ...cardStyle, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
          >
            <h3 style={{ gridColumn: 'span 2', margin: 0 }}>{t('إعدادات المنصة والعملة والمقر', 'Regional, Currency & Company Settings')}</h3>
            <input value={settingsForm.defaultCity} onChange={(e) => setSettingsForm({ ...settingsForm, defaultCity: e.target.value })} placeholder={t('المدينة الافتراضية', 'Default City')} style={inputStyle} />
            <input value={settingsForm.currencyCode} onChange={(e) => setSettingsForm({ ...settingsForm, currencyCode: e.target.value.toUpperCase() })} placeholder="YER" style={inputStyle} />
            <input type="number" value={settingsForm.baseDeliveryFee} onChange={(e) => setSettingsForm({ ...settingsForm, baseDeliveryFee: e.target.value })} placeholder="Base Fee" style={inputStyle} />
            <input type="number" value={settingsForm.extraPerKmFee} onChange={(e) => setSettingsForm({ ...settingsForm, extraPerKmFee: e.target.value })} placeholder="Per KM Fee" style={inputStyle} />
            <input type="number" value={settingsForm.defaultCommissionBps} onChange={(e) => setSettingsForm({ ...settingsForm, defaultCommissionBps: e.target.value })} placeholder="Commission BPS" style={inputStyle} />
            <input value={settingsForm.officialEmail} onChange={(e) => setSettingsForm({ ...settingsForm, officialEmail: e.target.value })} placeholder={t('البريد الرسمي', 'Official Email')} style={inputStyle} />
            <input value={settingsForm.officialPhone} onChange={(e) => setSettingsForm({ ...settingsForm, officialPhone: e.target.value })} placeholder={t('الهاتف الرسمي', 'Official Phone')} style={inputStyle} />
            <input value={settingsForm.hqAddressAr} onChange={(e) => setSettingsForm({ ...settingsForm, hqAddressAr: e.target.value })} placeholder={t('عنوان المقر الرئيسي', 'HQ Address')} style={inputStyle} />
            <button type="submit" style={{ gridColumn: 'span 2', padding: '10px 16px', background: theme.accent, color: theme.accentText, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer' }}>
              {t('حفظ الإعدادات', 'Save Platform Settings')}
            </button>
          </form>
        )}

        {dashboard && tab === 'audit' && (
          <div style={{ display: 'grid', gap: 8 }}>
            {dashboard.auditLogs.map((l: Record<string, any>) => (
              <div key={l.id} style={{ ...cardStyle, fontSize: 12 }}>
                <strong>{l.action}</strong> · {l.entityType} #{l.entityId} · {new Date(l.createdAt).toLocaleString()}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* KYC Document Preview Inspector Modal */}
      {inspectDoc && (
        <div
          onClick={() => setInspectDoc(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 55 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 14, padding: 20, display: 'grid', gap: 12 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: 15 }}>{inspectDoc.docType} — {inspectDoc.entityType} #{inspectDoc.entityId}</strong>
                <div style={{ fontSize: 12, color: theme.textMuted }}>{inspectDoc.ownerName} ({inspectDoc.ownerEmail}) · {inspectDoc.status}</div>
              </div>
              <button type="button" onClick={() => setInspectDoc(null)} style={{ background: 'transparent', border: 'none', color: theme.textMuted, cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            {(() => {
              const rawUrl = String(inspectDoc.fileUrl || '');
              const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${serverUrl}${rawUrl}`;
              const isPdf = rawUrl.toLowerCase().endsWith('.pdf');
              if (!rawUrl) {
                return <div style={{ padding: 20, textAlign: 'center', color: theme.textMuted }}>{t('لا يوجد ملف مرفق للمعاينة', 'No file attached')}</div>;
              }
              if (isPdf) {
                return (
                  <iframe
                    src={fullUrl}
                    title="KYC PDF Preview"
                    style={{ width: '100%', height: 380, borderRadius: 10, border: `1px solid ${theme.border}`, background: '#fff' }}
                  />
                );
              }
              return (
                <div style={{ background: theme.surfaceAlt, borderRadius: 10, padding: 8, textAlign: 'center' }}>
                  <img
                    src={fullUrl}
                    alt={inspectDoc.docType}
                    style={{ maxWidth: '100%', maxHeight: 380, objectFit: 'contain', borderRadius: 8 }}
                  />
                </div>
              );
            })()}

            <input
              value={docReviewNote}
              onChange={(e) => setDocReviewNote(e.target.value)}
              placeholder={t('ملاحظة المراجعة أو سبب طلب إعادة التوقيع...', 'Review note or re-signature reason...')}
              style={inputStyle}
            />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => handleDocReview(inspectDoc.id, 'APPROVED')} style={{ padding: '8px 14px', background: '#15803D', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>
                {t('اعتماد وتفعيل فوري', 'Approve & Activate')}
              </button>
              <button type="button" onClick={() => handleDocReview(inspectDoc.id, 'NEEDS_RESIGN')} style={{ padding: '8px 14px', background: '#B45309', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>
                {t('طلب إعادة توقيع (NEEDS_RESIGN)', 'Request Re-Signature')}
              </button>
              <button type="button" onClick={() => handleDocReview(inspectDoc.id, 'REJECTED')} style={{ padding: '8px 14px', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>
                {t('رفض المستند', 'Reject Document')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
