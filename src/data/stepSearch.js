import { EMPTY_SEARCH } from "./Catalog";

// Search + filter for the steps that don't have a catalog file of their own yet
// (wrappers and add-ons). It builds the filter options from the items themselves,
// so whatever is in CATALOG shows up, and nothing is typed in twice.
//
// Works with the same search shape FlowerSearch already uses:
//   { query, filters: { color: [], type: [], ... } }
// color options come from item.colors (or item.color), type options from item.tags.

// same as EMPTY_SEARCH, with the two groups these steps use guaranteed to exist
export const SIMPLE_EMPTY_SEARCH = {
    ...EMPTY_SEARCH,
    filters: { ...EMPTY_SEARCH.filters, color: [], type: [] },
};

// a color or tag can be a string or an object like { name, hex }
const text = (v) => (v == null ? "" : typeof v === "string" ? v : v.name ?? v.label ?? "");
const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).map(text).filter(Boolean);
const unique = (arr) => [...new Set(arr)];
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

// the lowercase values an item has for a filter group
const valuesFor = (item, group) => {
    if (group === "color") return [...list(item.colors), ...list(item.color)].map((v) => v.toLowerCase());
    if (group === "type") return list(item.tags).map((v) => v.toLowerCase());
    return [];
};

// the Filter sections and quick-tag pills for a list of items
export function buildSearchConfig(items) {
    const colors = unique(items.flatMap((it) => valuesFor(it, "color")));
    // tags that are really just a color (e.g. "Brown") stay out of Type so nothing shows twice
    const types = unique(items.flatMap((it) => valuesFor(it, "type"))).filter((v) => !colors.includes(v));

    const option = (value) => ({ value, label: capitalize(value) });
    const groups = [
        colors.length > 1 && { key: "color", title: "Color", options: colors.map(option) },
        types.length > 0 && { key: "type", title: "Type", options: types.map(option) },
    ].filter(Boolean);

    const tags = groups.flatMap((g) => g.options.map((o) => ({ group: g.key, ...o })));
    return { groups, tags };
}

// keeps items matching every typed word, and at least one pick in each filter group that has picks
export function filterItems(items, { query, filters }) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return items.filter((item) => {
        if (words.length) {
            const haystack = [item.name, item.description, ...valuesFor(item, "color"), ...valuesFor(item, "type")]
                .join(" ")
                .toLowerCase();
            if (!words.every((w) => haystack.includes(w))) return false;
        }
        return Object.entries(filters).every(([group, picked]) => {
            if (!picked.length) return true;
            const have = valuesFor(item, group);
            return picked.some((v) => have.includes(v));
        });
    });
}