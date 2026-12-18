import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOneTimeDiscountAmount,
  canApproveOneTimeDiscount,
  OneTimeDiscountRecord,
} from './discountEngine';

const basePending: OneTimeDiscountRecord = {
  id: 1,
  code: 'EXC-9910',
  storeId: 10,
  discountType: 'PERCENT',
  discountValue: 20,
  maxDiscount: 2000,
  approvedAt: null,
  approvedByUserId: null,
  consumedOrderId: null,
  consumedAt: null,
  isLocked: false,
  status: 'PENDING',
};

test('allows merchant or super admin to approve pending one-time discount once', () => {
  assert.equal(canApproveOneTimeDiscount(basePending, 'MERCHANT').allowed, true);
  assert.equal(canApproveOneTimeDiscount(basePending, 'SUPER_ADMIN').allowed, true);
  assert.equal(canApproveOneTimeDiscount(basePending, 'CUSTOMER').allowed, false);
});

test('blocks duplicate approval once approved or locked', () => {
  const approved: OneTimeDiscountRecord = {
    ...basePending,
    status: 'APPROVED',
    approvedAt: new Date().toISOString(),
    approvedByUserId: 1,
    isLocked: true,
  };
  const second = canApproveOneTimeDiscount(approved, 'SUPER_ADMIN');
  assert.equal(second.allowed, false);
  assert.ok(second.reasonAr?.includes('ممنوع'));
});

test('calculates bounded discount when approved and rejects after consumption', () => {
  const approved: OneTimeDiscountRecord = {
    ...basePending,
    status: 'APPROVED',
    approvedAt: new Date().toISOString(),
    approvedByUserId: 1,
    isLocked: false,
  };
  const calc = calculateOneTimeDiscountAmount(approved, 15000, 10);
  assert.equal(calc.valid, true);
  assert.equal(calc.amount, 2000);

  const wrongStore = calculateOneTimeDiscountAmount(approved, 15000, 99);
  assert.equal(wrongStore.valid, false);

  const consumed: OneTimeDiscountRecord = {
    ...approved,
    status: 'CONSUMED',
    consumedOrderId: 55,
    consumedAt: new Date().toISOString(),
    isLocked: true,
  };
  assert.equal(calculateOneTimeDiscountAmount(consumed, 15000, 10).valid, false);
});
