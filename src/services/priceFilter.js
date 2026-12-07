export const PRICE_STEP = 100;

// every known price of a bouquet. tiers may be {pcs, price}, {size, price} or {price}.
// a null price means "not known yet", so it is skipped (see bouquets.json conventions)
const pricesOf = (bouquet) =>
    (bouquet.tiers ?? []).map((t) => t.price).filter((p) => typeof p === "number");

// slider ends: lowest and highest price in the list, rounded out to PRICE_STEP
export function priceBoundsOf(list) {
    const all = list.flatMap(pricesOf);
    if (all.length === 0) return { min: 0, max: 0 };
    return {
        min: Math.floor(Math.min(...all) / PRICE_STEP) * PRICE_STEP,
        max: Math.ceil(Math.max(...all) / PRICE_STEP) * PRICE_STEP,
    };
}

// a bouquet matches if ANY of its tiers fits the range (e.g. a ₱799 3-pc option counts
// even when the 36-pc option is ₱5,499). no prices at all = not filtered out.
export function matchesPrice(bouquet, price) {
    if (!price) return true;
    const prices = pricesOf(bouquet);
    if (prices.length === 0) return true;
    return prices.some((p) => p >= price.min && p <= price.max);
}