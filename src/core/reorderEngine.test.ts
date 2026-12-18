import test from 'node:test';
import assert from 'node:assert/strict';
import { computeReorderDiff } from './reorderEngine';

test('detects price increase and missing product on reorder', () => {
  const diff = computeReorderDiff(
    [
      {
        productId: 1,
        productNameAr: 'مندي لحم',
        productNameEn: 'Lamb Mandi',
        quantity: 2,
        unitPrice: 6000,
        customizationsJson: [{ id: 'opt1', nameAr: 'سحاوق', nameEn: 'Sahawiq', priceDelta: 200 }],
      },
      {
        productId: 2,
        productNameAr: 'عصير',
        productNameEn: 'Juice',
        quantity: 1,
        unitPrice: 800,
      },
    ],
    [
      {
        id: 1,
        nameAr: 'مندي لحم',
        nameEn: 'Lamb Mandi',
        price: 6500,
        stockQty: 10,
        isAvailable: true,
        optionsJson: [{ id: 'opt1', nameAr: 'سحاوق', nameEn: 'Sahawiq', priceDelta: 300 }],
      },
      {
        id: 2,
        nameAr: 'عصير',
        nameEn: 'Juice',
        price: 800,
        stockQty: 0,
        isAvailable: true,
      },
    ],
  );

  assert.equal(diff.hasChanges, true);
  assert.equal(diff.cartItems.length, 1);
  assert.equal(diff.cartItems[0].unitPrice, 6800);
  assert.equal(diff.priceChanges.length, 1);
  assert.equal(diff.priceChanges[0].oldUnitPrice, 6000);
  assert.equal(diff.priceChanges[0].newUnitPrice, 6800);
  assert.equal(diff.unavailableItems.length, 1);
  assert.equal(diff.unavailableItems[0].reason, 'OUT_OF_STOCK');
});

test('marks hasChanges false when catalog matches history', () => {
  const diff = computeReorderDiff(
    [{ productId: 5, productNameAr: 'شاي', productNameEn: 'Tea', quantity: 2, unitPrice: 600 }],
    [{ id: 5, nameAr: 'شاي', nameEn: 'Tea', price: 600, stockQty: 20, isAvailable: true }],
  );
  assert.equal(diff.hasChanges, false);
  assert.equal(diff.cartItems[0].quantity, 2);
});
