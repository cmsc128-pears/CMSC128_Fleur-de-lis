// -------------------------------------------------------------------------
//  addOnCatalog.js
//  Reads addons.json for the "Select your add-ons" step. The work is done in catalog.js.
// -------------------------------------------------------------------------
import addOnsData from "./addons.json";
import { buildCatalog, titleCase } from "./Catalog";

// the Filter sections for add-ons. size and brand are shown exactly as written in the JSON
const GROUPS = [
    { key: "type",  title: "Type",  values: (a) => (a.type ? [a.type] : []),   label: titleCase, ranked: true },
    { key: "size",  title: "Size",  values: (a) => (a.size ? [a.size] : []),   label: (v) => v },
    { key: "brand", title: "Brand", values: (a) => (a.brand ? [a.brand] : []), label: (v) => v },
];

// "Most common first". Edit this list to reorder the cards by type.
const TYPE_ORDER = ["stuffed toy", "chocolate"];

const catalog = buildCatalog(addOnsData.items, {
    sortKey: (a) => a.type,
    order: TYPE_ORDER,
    groups: GROUPS,
    tagGroups: ["type", "size"],       // the tag pills under the search bar
});

export const ADDONS = catalog.items;
export const ADDON_FILTER_GROUPS = catalog.filterGroups;
export const ADDON_QUICK_TAGS = catalog.quickTags;
export const filterAddOns = catalog.filter;
export const ADDON_PRICE_RANGE = catalog.priceRange;
export const ADDON_EMPTY_SEARCH = catalog.emptySearch;