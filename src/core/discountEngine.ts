export interface OneTimeDiscountRecord {
  id: number;
  code: string;
  storeId: number | null;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number | string;
  maxDiscount: number | string;
  approvedAt: string | Date | null;
  approvedByUserId: number | null;
  consumedOrderId: number | null;
  consumedAt: string | Date | null;
  isLocked: boolean;
  status: 'PENDING' | 'APPROVED' | 'CONSUMED' | 'REJECTED';
}

export interface ApprovalValidationResult {
  allowed: boolean;
  reason?: string;
  reasonAr?: string;
}

export function canApproveOneTimeDiscount(
  record: OneTimeDiscountRecord,
  actorRole: string,
): ApprovalValidationResult {
  if (!['MERCHANT', 'ADMIN', 'SUPER_ADMIN'].includes(actorRole)) {
    return {
      allowed: false,
      reason: 'Only Merchant Owner or System Admin can authorize a one-time discount.',
      reasonAr: 'فقط مالك المتجر أو مدير النظام يمكنه اعتماد الخصم الاستثنائي لمرة واحدة.',
    };
  }
  if (record.status === 'CONSUMED' || record.consumedOrderId !== null) {
    return {
      allowed: false,
      reason: 'This one-time discount was already redeemed and permanently locked.',
      reasonAr: 'تم استخدام هذا الخصم الاستثنائي مسبقاً وأُغلق نهائياً.',
    };
  }
  if (record.status === 'APPROVED' || record.approvedAt !== null || record.isLocked) {
    return {
      allowed: false,
      reason: 'Duplicate authorization blocked: this one-time discount was already approved.',
      reasonAr: 'ممنوع التكرار: تم اعتماد هذا الخصم الاستثنائي لمرة واحدة مسبقاً ولا يمكن اعتماده مرة أخرى.',
    };
  }
  if (record.status === 'REJECTED') {
    return {
      allowed: false,
      reason: 'Rejected one-time discounts cannot be approved.',
      reasonAr: 'لا يمكن اعتماد طلب خصم استثنائي مرفوض.',
    };
  }
  return { allowed: true };
}

export function calculateOneTimeDiscountAmount(
  record: OneTimeDiscountRecord,
  subtotal: number,
  targetStoreId?: number | null,
): { valid: boolean; amount: number; reason?: string; reasonAr?: string } {
  if (record.status === 'CONSUMED' || record.consumedOrderId !== null || record.isLocked) {
    return {
      valid: false,
      amount: 0,
      reason: 'One-time discount code has already been consumed.',
      reasonAr: 'كود الخصم الاستثنائي استُخدم لمرة واحدة من قبل ولا يمكن إعادة استخدامه.',
    };
  }
  if (record.status !== 'APPROVED' || !record.approvedAt) {
    return {
      valid: false,
      amount: 0,
      reason: 'One-time discount is awaiting authorization.',
      reasonAr: 'الخصم الاستثنائي بانتظار الاعتماد من الإدارة أو مالك المتجر.',
    };
  }
  if (record.storeId && targetStoreId && record.storeId !== targetStoreId) {
    return {
      valid: false,
      amount: 0,
      reason: 'One-time discount is restricted to a different store.',
      reasonAr: 'هذا الخصم الاستثنائي مخصص لمتجر آخر فقط.',
    };
  }

  const val = Number(record.discountValue || 0);
  const maxD = Number(record.maxDiscount || 0);
  const rawDiscount = record.discountType === 'PERCENT' ? (subtotal * val) / 100 : val;
  const bounded = maxD > 0 ? Math.min(rawDiscount, maxD, subtotal) : Math.min(rawDiscount, subtotal);
  return {
    valid: true,
    amount: Math.max(0, Math.round(bounded * 100) / 100),
  };
}
