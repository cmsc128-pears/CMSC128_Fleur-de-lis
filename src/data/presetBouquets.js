// -------------------------------------------------------------------------
//  presetBouquets.js
//  The ready-made bouquets from bouquets.json, shaped for the Bouquet Details page.
//  Only App.jsx uses this for now; the Home feed still has its TEMP list until
//  Sam's bouquetCatalog.js is done. When that lands, point App.jsx at it (or move
//  meaningsFor / relatedTo into it) and delete this file.
//
//    BOUQUETS            active bouquets, each with `category`, `tags` and an accessibility `label` added
//                        (bouquets have no names, so there is no title to show)
//    getBouquet(id)      one bouquet by id (or undefined)
//    meaningsFor(b)      "Language of Flowers" cards, built from flowers.json and fillers.json
//    relatedTo(b, n)     "You may also like": the bouquets that share the most occasions, moods and flowers
//
//  bouquets.json lists flowers and fillers by slug (`china-rose`). A slug matches a
//  flowers.json / fillers.json entry through that entry's image file name
//  (`/images/flowers/china-rose.png`). Slugs with no entry (`lisianthus`) get no
//  meaning card.
// -------------------------------------------------------------------------
import bouquetsData from "./bouquets.json";
import flowersData from "./flowers.json";
import fillersData from "./fillers.json";
import { titleCase } from "./Catalog";
import { peso } from "./bouquet.js";

// "/images/flowers/china-rose.png" -> "china-rose"
const slugOf = (image = "") => image.split("/").pop().replace(/\.[^.]+$/, "");

// slug -> flowers.json / fillers.json record
const BY_SLUG = new Map(
    [...flowersData.items, ...fillersData.items].filter((r) => r.image).map((r) => [slugOf(r.image), r])
);

const nameOfSlug = (slug) => BY_SLUG.get(slug)?.name ?? titleCase(slug);

// bouquets have no names (removed on purpose), so nothing shows a title.
// screen readers still need words for the photo and heart, e.g.
// "Bouquet of China Rose, Ecuadorian Rose and Lisianthus"
const describe = (b) => {
    const names = (b.flowers ?? []).map(nameOfSlug);
    if (names.length === 0) return "Bouquet";
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    return `Bouquet of ${list}`;
};

// "Preserved Bouquet" for non-fresh ones, otherwise single vs mixed
const categoryOf = (b) => {
    if (b.category) return b.category;
    if (b.type?.length === 1) return `${titleCase(b.type[0])} Bouquet`;
    if (b.type?.length > 1) return "Non-Fresh Bouquet";
    return (b.flowers ?? []).length > 1 ? "Mixed Flower Bouquet" : "Single Flower Bouquet";
};

export const BOUQUETS = bouquetsData.items
    .filter((b) => b.active !== false)
    .map((b) => ({
        ...b,
        label: describe(b),     // for alt text / aria-labels only, never shown as a title
        category: categoryOf(b),
        tags: b.tags ?? b.color ?? [],
    }));

const BY_ID = new Map(BOUQUETS.map((b) => [b.id, b]));

export const getBouquet = (id) => BY_ID.get(id);

// focal flowers first, then fillers; only the ones with a catalog description
export function meaningsFor(bouquet) {
    if (!bouquet) return [];
    const slugs = [...new Set([...(bouquet.flowers ?? []), ...(bouquet.fillers ?? [])])];
    return slugs
        .map((slug) => ({ slug, record: BY_SLUG.get(slug) }))
        .filter(({ record }) => record?.description)
        .map(({ slug, record }) => ({
            id: slug,
            name: record.name,
            meaning: record.description,
            image: record.image ?? "",
        }));
}

const shared = (a = [], b = []) => a.filter((v) => b.includes(v)).length;

// higher score = more alike. ties keep the JSON order.
export function relatedTo(bouquet, count = 4) {
    if (!bouquet) return [];
    return BOUQUETS.filter((b) => b.id !== bouquet.id)
        .map((b, i) => ({
            b,
            i,
            score:
                2 * shared(b.flowers, bouquet.flowers) +
                shared(b.occasion, bouquet.occasion) +
                shared(b.mood, bouquet.mood),
        }))
        .sort((x, y) => y.score - x.score || x.i - y.i)
        .slice(0, count)
        .map(({ b }) => b);
}
// one-line price for places that show only the price (Preview opened from Liked Designs or
// "Get Design"), e.g. "₱799.00". with tiers it is the lowest tier's price.
// null when no price is known yet (bouquets.json uses null for "not known", never 0)
export function priceLineOf(bouquet) {
    const prices = (bouquet?.tiers ?? []).map((t) => t.price).filter((p) => typeof p === "number");
    if (prices.length === 0) return null;
    return peso.format(Math.min(...prices));
}