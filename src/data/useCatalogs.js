// -------------------------------------------------------------------------
//  useCatalogs.js   (replaces FlowerCatalog.js, fillerCatalog.js, wrapperCatalog.js and addOnCatalog.js)
//  Loads the shop inventory from Firestore and builds what each step of the designer needs.
//  The shared search/filter builder stays in Catalog.js.
//
//  const { catalogs, loading, error } = useCatalogs();
//  catalogs is keyed like the steps: { flowers, fillers, wrapper, addOns }, each one
//  (the wrapper step holds both wrappers and ribbons)
//    { items, filterGroups, quickTags, filter, priceRange, emptySearch }
// -------------------------------------------------------------------------
import { useEffect, useMemo, useState } from "react";
import { getFlowers, getFillers, getWrappers, getRibbons, getAddons } from "../services/inventoryService";
import { buildCatalog, titleCase } from "./Catalog";

// ---------- flowers ----------
// "Most common first" by `family`. Families not listed go last.
const FAMILY_ORDER = [
    "rose", "lily", "carnation", "sunflower", "tulip",
    "chrysanthemum", "gerbera", "hydrangea", "calla-lily", "anthurium",
];
const buildFlowers = (items) => buildCatalog(items, { sortKey: (f) => f.family, order: FAMILY_ORDER });

// ---------- fillers ----------
// "Most common first" by name. Fillers not listed go last.
const FILLER_ORDER = [
    "Gypso", "Eucalyptus", "Statice", "Chamomile", "Rice Flower",
    "Aster", "Goldenrod", "Yucca", "Misty",
];
// other names customers type, so searching them finds the filler
const FILLER_KEYWORDS = { Gypso: ["jepsu", "gypsophila", "babys breath"] };
const buildFillers = (items) =>
    buildCatalog(items, { sortKey: (f) => f.name, order: FILLER_ORDER, keywords: FILLER_KEYWORDS });

// ---------- wrappers + ribbons (one step) ----------
// every item has a `kind`: "wrapper" or "ribbon" (added in the hook below), so they can be filtered apart
const WRAPPER_GROUPS = [
    { key: "kind",  title: "Category", values: (w) => (w.kind ? [w.kind] : []), label: titleCase, ranked: true },
    { key: "type",  title: "Type",     values: (w) => (w.type ? [w.type] : []), label: titleCase, ranked: true },
    { key: "color", title: "Color",    values: (w) => w.colors ?? [],           label: titleCase },
];
// "Most common first": wrappers, then ribbons (the first two entries only order the Category options)
const WRAPPER_ORDER = ["wrapper", "ribbon", "paper", "cloth", "mesh", "plain", "metallic", "design", "sheer"];
const buildWrappers = (items) =>
    buildCatalog(items, {
        sortKey: (w) => w.type,
        order: WRAPPER_ORDER,
        // design ribbons carry printed text ("Love is eternal"), so searching it finds the Design Ribbon
        keywords: Object.fromEntries(items.filter((w) => w.designs).map((w) => [w.name, Object.values(w.designs)])),
        groups: WRAPPER_GROUPS,
        tagGroups: ["kind", "type"],       // the tag pills under the search bar
    });

// ---------- add-ons ----------
const ADDON_GROUPS = [
    { key: "type",  title: "Type",  values: (a) => (a.type ? [a.type] : []),   label: titleCase, ranked: true },
    { key: "size",  title: "Size",  values: (a) => (a.size ? [a.size] : []),   label: (v) => v },
    { key: "brand", title: "Brand", values: (a) => (a.brand ? [a.brand] : []), label: (v) => v },
];
const ADDON_TYPE_ORDER = ["stuffed toy", "chocolate"];
const buildAddOns = (items) =>
    buildCatalog(items, {
        sortKey: (a) => a.type,
        order: ADDON_TYPE_ORDER,
        groups: ADDON_GROUPS,
        tagGroups: ["type", "size"],
    });

// ---------- the hook ----------
export default function useCatalogs() {
    const [raw, setRaw] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        let alive = true;
        Promise.all([
            getFlowers(),
            getFillers(),
            getWrappers(),
            // if ribbons can't be read (e.g. not seeded yet), the step still shows the wrappers
            getRibbons().catch((err) => { console.error("Failed to load ribbons:", err); return []; }),
            getAddons(),
        ])
            .then(([flowers, fillers, wrappers, ribbons, addons]) => alive && setRaw({ flowers, fillers, wrappers, ribbons, addons }))
            .catch((err) => {
                console.error("Failed to load inventory:", err);
                if (alive) setError(err);
            });
        return () => { alive = false; };
    }, []);

    const catalogs = useMemo(
        () =>
            raw && {
                flowers: buildFlowers(raw.flowers),
                fillers: buildFillers(raw.fillers),
                wrapper: buildWrappers([
                    ...raw.wrappers.map((w) => ({ ...w, kind: "wrapper" })),
                    // a ribbon needs a name; this also skips any old one-record-per-color ribbons still in Firestore
                    ...raw.ribbons.filter((r) => r.name).map((r) => ({ ...r, kind: "ribbon" })),
                ]),
                addOns:  buildAddOns(raw.addons),
            },
        [raw]
    );

    return { catalogs, loading: !catalogs && !error, error };
}