// -------------------------------------------------------------------------
//  catalog.js
//  Shared by flowerCatalog.js, fillerCatalog.js, wrapperCatalog.js and addOnCatalog.js. Turns a list of JSON records
//  into what a "Pick your ..." step needs:
//    items           the cards, shaped like the old CATALOG items, most common first
//    filterGroups    the sections + options in the Filter sheet (built from the JSON)
//    quickTags       the swipeable tag pills under the search bar (built from the JSON)
//    priceRange      { min, max } of the per-stem prices, the ends of the price slider
//    filter()        applies the search text + selected filters + price range to the cards
//    emptySearch     the "nothing typed, nothing picked" search for this step
//
//  Add or edit a record in the JSON and everything here updates by itself.
// -------------------------------------------------------------------------

// nicer names for occasion values. anything not listed falls back to Title Case.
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

// extra words people might type that the JSON doesn't contain
const SEARCH_ALIASES = {
    romantic: ["romance"],
    loving: ["love"],
};

const cap = (word) => word.charAt(0).toUpperCase() + word.slice(1);
export const titleCase = (value) => value.split(/[-\s]+/).map(cap).join(" ");
const occasionLabel = (value) => OCCASION_LABELS[value] ?? titleCase(value);

// lowercase, no apostrophes, punctuation turned into spaces ("mother's day" -> "mothers day")
const normalize = (text) =>
    text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// which JSON field feeds each filter section. a section with no values in the JSON is left out
// (for example Flower Variations in fillers.json, which has no `family`).
// ranked: the options follow the `order` list (most common first) instead of how many items use them
const GROUPS = [
    { key: "occasion", title: "Occasion",          values: (f) => f.occasion ?? [],            label: occasionLabel },
    { key: "mood",     title: "Mood",              values: (f) => f.mood ?? [],                label: titleCase },
    { key: "color",    title: "Color",    values: (f) => f.colors ?? [],   label: titleCase },];

// the first tag pills, matching the wireframe. the rest are every other occasion in the JSON.
const FIRST_TAGS = [
    { group: "occasion", value: "just-because", label: "Just Because" },
    { group: "mood",     value: "romantic",     label: "Romance" },
    { group: "occasion", value: "birthday",     label: "Birthdays" },
];

export const EMPTY_FILTERS = Object.fromEntries(GROUPS.map((g) => [g.key, []]));
// price: null means no price filter. otherwise [lowest, highest] per-stem price to show
export const EMPTY_SEARCH = { query: "", filters: EMPTY_FILTERS, price: null };

// a typed word matches if a word of the item starts with it. "roses" also matches "rose".
const wordMatches = (words, term) =>
    words.some((w) => w.startsWith(term)) ||
    (term.length > 3 && term.endsWith("s") && words.some((w) => w.startsWith(term.slice(0, -1))));

// sold out = every color's colorStock is 0. items without colorStock (add-ons) fall back to stock === 0
const isSoldOut = (f) => {
    const flags = Object.values(f.colorStock ?? {});
    return flags.length ? flags.every((v) => v === 0) : f.stock === 0;
};

/*
    rawItems   the `items` array from a JSON file
    sortKey    (record) => text used to rank the cards, e.g. (f) => f.family
    order      list of those texts, most common first. anything not listed goes last,
               and records with the same rank keep their order in the JSON
    keywords   optional { "Name": ["other", "words"] } people may type that the JSON lacks
    groups     optional list of filter sections, same shape as GROUPS above. flowers and fillers use the
               default (Occasion, Mood, Color). wrappers and add-ons pass their own (Type, Size, ...)
    tagGroups  optional list of section keys whose options become the tag pills, e.g. ["type", "color"].
               left out = the occasion pills used by flowers and fillers
*/
export function buildCatalog(rawItems, { sortKey, order = [], keywords = {}, groups = GROUPS, tagGroups = null }) {
    const valuesOf = Object.fromEntries(groups.map((g) => [g.key, g.values]));

    const searchIndex = new Map(); // id -> list of searchable words

    const toCatalogItem = (f) => {
        const colors = [].concat(f.color ?? []);   // one string (wrappers) or an array (flowers, fillers)
        const moods = f.mood ?? [];
        const occasions = f.occasion ?? [];

        searchIndex.set(
            f.id,
            normalize(
                [
                    f.name,
                    ...(keywords[f.name] ?? []),
                    f.family?.replace(/-/g, " "),
                    ...colors,
                    ...moods,
                    ...moods.flatMap((m) => SEARCH_ALIASES[m] ?? []),
                    ...occasions,
                    ...occasions.map(occasionLabel),
                    f.type,
                    f.size,
                    f.brand,
                    f.origin,
                    f.description,
                ]
                    .filter(Boolean)
                    .join(" ")
            ).split(" ")
        );

        // tiered items (chocolates) have no price of their own: the card and the price slider use the lowest tier price
        const tierPrices = (f.tiers ?? []).map((t) => t.price).filter((p) => p != null);
        const price = f.price ?? (tierPrices.length ? Math.min(...tierPrices) : null);

        return {
            ...f,                                         // keeps every JSON field (stock, bundlePrice, ...)
            price,
            color: colors.map(cap).join(", "),            // old shape: one display string, e.g. "Red, Pink"
            colors,                                       // the raw array, used for filtering
            soldOut: isSoldOut(f),                        // true = every color is out of stock. shown greyed out and can't be picked
            tags: moods.map(titleCase),   // old shape: array of tag labels
        };
    };

    const rank = (f) => {
        const i = order.indexOf(sortKey(f));
        return i === -1 ? order.length : i;
    };

    const items = rawItems
        .filter((f) => f.active)                          // hides inactive entries. out-of-stock ones stay, greyed out
        .map((f, index) => ({ f, index }))
        // sold-out items go last, then the usual order
        .sort((a, b) => isSoldOut(a.f) - isSoldOut(b.f) || rank(a.f) - rank(b.f) || a.index - b.index)
        .map(({ f }) => toCatalogItem(f));

    const orderRank = (value) => {
        const i = order.indexOf(value);
        return i === -1 ? order.length : i;
    };

    // options per section, most used first (ranked sections follow `order`), only values that exist in the JSON
    const filterGroups = groups.map(({ key, title, values, label, ranked }) => {
        const counts = new Map();
        items.forEach((f) => values(f).forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1)));
        const options = [...counts.entries()]
            .sort((a, b) =>
                (ranked ? orderRank(a[0]) - orderRank(b[0]) : 0) ||
                b[1] - a[1] ||
                label(a[0]).localeCompare(label(b[0])))
            .map(([value]) => ({ value, label: label(value) }));
        return { key, title, options };
    }).filter((g) => g.options.length > 0);

    const occasionOptions = filterGroups.find((g) => g.key === "occasion")?.options ?? [];

    const defaultTags = [
        ...FIRST_TAGS,
        ...occasionOptions
            .filter((o) => !FIRST_TAGS.some((t) => t.group === "occasion" && t.value === o.value))
            .map((o) => ({ group: "occasion", value: o.value, label: o.label })),
    ];
    const groupTags = (tagGroups ?? []).flatMap((key) =>
        (filterGroups.find((g) => g.key === key)?.options ?? []).map((o) => ({ group: key, value: o.value, label: o.label }))
    );
    const quickTags = (tagGroups ? groupTags : defaultTags).filter((tag) => items.some((f) => valuesOf[tag.group](f).includes(tag.value))); // drop tags nothing uses

    // ends of the price slider, from the per-stem prices of the cards
    const prices = items.map((f) => f.price).filter((p) => p != null);
    const priceRange = prices.length
        ? { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) }
        : null;

    // within one section the picks are OR (rose OR tulip); between sections, the price range and the search box they are AND
    const filter = (list, { query, filters, price = null }) => {
        const terms = normalize(query).split(" ").filter(Boolean);

        return list.filter((f) => {
            for (const { key } of groups) {
                const picked = filters[key] ?? [];
                if (picked.length && !valuesOf[key](f).some((v) => picked.includes(v))) return false;
            }
            if (price && (f.price == null || f.price < price[0] || f.price > price[1])) return false;
            const words = searchIndex.get(f.id) ?? [];
            return terms.every((term) => wordMatches(words, term));
        });
    };

    // a search with every section of THIS step empty (wrappers and add-ons have different sections than flowers)
    const emptySearch = {
        query: "",
        filters: Object.fromEntries(groups.map((g) => [g.key, []])),
        price: null,
    };

    return { items, filterGroups, quickTags, priceRange, filter, emptySearch };
}