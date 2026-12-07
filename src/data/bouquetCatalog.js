// Bouquet catalog for HomeFeed: reads bouquets.json and runs it through the shared buildCatalog
// (same engine as the flower, filler, wrapper and add-on steps), so search, filters and quick tags behave the same everywhere.
import data from "./bouquets.json";
import { buildCatalog, titleCase } from "./Catalog";

// same display names the flower step uses for occasion values (Catalog.js keeps its copy private)
const OCCASION_LABELS = {
    "just-because": "Just Because",
    birthday: "Birthday",
    anniversary: "Anniversary",
    valentines: "Valentine's Day",
    "mothers-day": "Mother's Day",
    wedding: "Weddings",
    graduation: "Graduation",
    "get-well": "Get Well",
    congratulations: "Congratulations",
    housewarming: "Housewarming",
    undas: "Undas",
    funeral: "Funeral",
};
const occasionLabel = (value) => OCCASION_LABELS[value] ?? titleCase(value);

// _documentation is ignored by the app. bouquets.json has no `name` field yet, so cards get "Bouquet 1", "Bouquet 2", ...
// from the id. once a record carries its own `name`, that one is used.
const rawItems = data.items.map((b) => ({
    ...b,
    name: b.name ?? `Bouquet ${Number(b.id.replace(/\D/g, ""))}`,
}));

// flowers and fillers aren't searched by default, so feed them in as extra words per bouquet
// ("eucalyptus", "china rose", ...). fillers is optional in the JSON.
const keywords = Object.fromEntries(
    rawItems.map((b) => [b.name, [...(b.flowers ?? []), ...(b.fillers ?? [])]])
);

// filter sections in the Filter sheet. keys must match the keys of the search filters in HomeFeed
const GROUPS = [
    { key: "occasion", title: "Occasion",          values: (b) => b.occasion ?? [], label: occasionLabel },
    { key: "mood",     title: "Mood",              values: (b) => b.mood ?? [],     label: titleCase },
    { key: "flowers",  title: "Flower Variations", values: (b) => b.flowers ?? [],  label: titleCase },
];

// inactive items stay in the file but buildCatalog drops them, so these are the visible bouquets only
const catalog = buildCatalog(rawItems, {
    sortKey: (b) => b.id,   // no ranking list: bouquets keep the order of the JSON
    keywords,
    groups: GROUPS,
});

export const BOUQUETS = catalog.items;
export const FILTER_GROUPS = catalog.filterGroups;
export const QUICK_TAGS = catalog.quickTags;       // just-because, romance, birthdays, then the other occasions in use
export const EMPTY_SEARCH = catalog.emptySearch;

// price is left out on purpose: HomeFeed applies it with matchesPrice (services/priceFilter),
// which keeps one price rule for the feed instead of a second one here
export const filterBouquets = (list, { query, filters }) =>
    catalog.filter(list, { query, filters, price: null });