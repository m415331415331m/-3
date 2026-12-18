export interface HistoricalOrderItem {
  productId: number;
  productNameAr: string;
  productNameEn: string;
  quantity: number;
  unitPrice: number | string;
  customizationsJson?: Array<{ id: string; nameAr: string; nameEn: string; priceDelta: number }> | null;
}

export interface LiveCatalogProduct {
  id: number;
  nameAr: string;
  nameEn: string;
  price: number | string;
  stockQty: number;
  isAvailable: boolean;
  optionsJson?: Array<{ id: string; nameAr: string; nameEn: string; priceDelta: number }> | null;
}

export interface ReorderPriceChange {
  productId: number;
  nameAr: string;
  nameEn: string;
  oldUnitPrice: number;
  newUnitPrice: number;
}

export interface ReorderUnavailableItem {
  productId: number;
  nameAr: string;
  nameEn: string;
  reason: 'NOT_FOUND' | 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'PARTIAL_STOCK';
  requestedQty: number;
  availableQty: number;
}

export interface ReorderCartCandidate {
  productId: number;
  quantity: number;
  selectedOptionIds: string[];
  unitPrice: number;
}

export interface ReorderDiffResult {
  cartItems: ReorderCartCandidate[];
  priceChanges: ReorderPriceChange[];
  unavailableItems: ReorderUnavailableItem[];
  hasChanges: boolean;
}

export function computeReorderDiff(
  previousItems: HistoricalOrderItem[],
  liveProducts: LiveCatalogProduct[],
): ReorderDiffResult {
  const byId = new Map(liveProducts.map((p) => [p.id, p]));
  const cartItems: ReorderCartCandidate[] = [];
  const priceChanges: ReorderPriceChange[] = [];
  const unavailableItems: ReorderUnavailableItem[] = [];

  for (const prev of previousItems) {
    const live = byId.get(prev.productId);
    if (!live) {
      unavailableItems.push({
        productId: prev.productId,
        nameAr: prev.productNameAr,
        nameEn: prev.productNameEn,
        reason: 'NOT_FOUND',
        requestedQty: prev.quantity,
        availableQty: 0,
      });
      continue;
    }

    if (!live.isAvailable || live.stockQty <= 0) {
      unavailableItems.push({
        productId: live.id,
        nameAr: live.nameAr,
        nameEn: live.nameEn,
        reason: live.stockQty <= 0 ? 'OUT_OF_STOCK' : 'UNAVAILABLE',
        requestedQty: prev.quantity,
        availableQty: Math.max(0, live.stockQty),
      });
      continue;
    }

    const validQty = Math.min(prev.quantity, live.stockQty);
    if (validQty < prev.quantity) {
      unavailableItems.push({
        productId: live.id,
        nameAr: live.nameAr,
        nameEn: live.nameEn,
        reason: 'PARTIAL_STOCK',
        requestedQty: prev.quantity,
        availableQty: live.stockQty,
      });
    }

    const selectedIds = (prev.customizationsJson ?? []).map((o) => o.id);
    const liveOptMap = new Map((live.optionsJson ?? []).map((o) => [o.id, o]));
    const activeOptionIds = selectedIds.filter((id) => liveOptMap.has(id));
    const optionsDelta = activeOptionIds.reduce((sum, id) => sum + Number(liveOptMap.get(id)?.priceDelta ?? 0), 0);

    const oldUnit = Number(prev.unitPrice);
    const newUnit = Math.round((Number(live.price) + optionsDelta) * 100) / 100;
    if (Math.abs(oldUnit - newUnit) >= 0.01) {
      priceChanges.push({
        productId: live.id,
        nameAr: live.nameAr,
        nameEn: live.nameEn,
        oldUnitPrice: oldUnit,
        newUnitPrice: newUnit,
      });
    }

    cartItems.push({
      productId: live.id,
      quantity: validQty,
      selectedOptionIds: activeOptionIds,
      unitPrice: newUnit,
    });
  }

  return {
    cartItems,
    priceChanges,
    unavailableItems,
    hasChanges: priceChanges.length > 0 || unavailableItems.length > 0,
  };
}
