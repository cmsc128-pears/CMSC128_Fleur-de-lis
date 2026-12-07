// Shared helpers so Preview and DownloadTemplate always agree on the numbers.

const KEYS = ["flowers", "fillers", "wrapper", "addOns"];

export const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

// Supports both `{ flowers: [...] }` and `{ items: { flowers: [...] } }` shapes
export const itemsOf = (bouquet, key) => {
  const source = bouquet?.items ?? bouquet;
  const value = source?.[key];
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

// Computes an item's line total (handles unit price * quantity, precomputed subtotal, or AI summary match)
export const lineTotalOf = (item, bouquet = null) => {
  if (item?.subtotal != null) return Number(item.subtotal) || 0;
  if (item?.price != null || item?.unitPrice != null) {
    const unit = Number(item.unitPrice ?? item.price) || 0;
    return unit * (Number(item.quantity) || 1);
  }
  // Fallback: match item name inside AI summary.items for already-saved Gallery bouquets
  const summaryItems = bouquet?.summary?.items;
  if (Array.isArray(summaryItems) && item?.name) {
    const target = item.name.toLowerCase();
    const match = summaryItems.find((s) => String(s.name || "").toLowerCase().includes(target));
    if (match?.price != null) return Number(match.price) || 0;
  }
  return null;
};

// true once at least one item carries a price (or an AI summary total exists)
export const hasPrices = (bouquet) =>
  KEYS.some((key) => itemsOf(bouquet, key).some((item) => lineTotalOf(item, bouquet) != null)) ||
  bouquet?.summary?.total != null;

// sum of every item's line-total price (falls back to AI summary total if items lack unit prices)
export const totalOf = (bouquet) => {
  const itemSum = KEYS.reduce(
    (sum, key) =>
      sum + itemsOf(bouquet, key).reduce((s, item) => s + (lineTotalOf(item, bouquet) ?? 0), 0),
    0
  );
  if (itemSum > 0) return itemSum;
  return Number(bouquet?.summary?.total) || 0;
};
