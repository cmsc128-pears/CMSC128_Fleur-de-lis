// -------------------------------------------------------------------------
//  wrapperCatalog.js
//  Reads wrappers.json for the "Choose your wrappers" step. The work is done in catalog.js.
// -------------------------------------------------------------------------
import wrappersData from "./wrappers.json";
import { buildCatalog, titleCase } from "./Catalog";

// the Filter sections for wrappers (flowers use Occasion / Mood / Color)
const GROUPS = [
    { key: "type",  title: "Type",  values: (w) => (w.type ? [w.type] : []), label: titleCase, ranked: true },
    { key: "color", title: "Color", values: (w) => w.colors ?? [],           label: titleCase },
];

// "Most common first". Edit this list to reorder the cards by type.
const TYPE_ORDER = ["paper", "cloth", "mesh"];

const catalog = buildCatalog(wrappersData.items, {
    sortKey: (w) => w.type,
    order: TYPE_ORDER,
    groups: GROUPS,
    tagGroups: ["type", "color"],      // the tag pills under the search bar
});

export const WRAPPERS = catalog.items;
export const WRAPPER_FILTER_GROUPS = catalog.filterGroups;
export const WRAPPER_QUICK_TAGS = catalog.quickTags;
export const filterWrappers = catalog.filter;
export const WRAPPER_PRICE_RANGE = catalog.priceRange;   // null: wrappers have no prices, so no slider
export const WRAPPER_EMPTY_SEARCH = catalog.emptySearch;