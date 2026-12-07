import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase.js";

// Each JSON file now lives in its own Firestore collection (one document per item, document id = item.id).
const COLLECTIONS = {
  flowers: "flowers",
  fillers: "fillers",
  wrappers: "wrappers",
  ribbons: "ribbons",
  addons: "addons",
  bouquets: "bouquets",
};

// Remembers each collection after the first read so screens don't hit Firestore again every time.
const cache = new Map();

// Reads a whole collection (once), then hides inactive (`active: false`) or out-of-stock (`stock === 0`) entries.
async function readItems(name, { includeInactive = false, onlyInStock = false, refresh = false } = {}) {
  if (refresh || !cache.has(name)) {
    // store the promise so two screens asking at the same time share one request
    const request = getDocs(collection(db, name)).then((snap) =>
      snap.docs.map((d) => ({ ...d.data(), id: d.data().id ?? d.id }))
    );
    cache.set(name, request);
    request.catch(() => cache.delete(name)); // a failed read is not remembered
  }
  const list = await cache.get(name);
  return list.filter((item) => {
    if (!includeInactive && item.active === false) return false;
    if (onlyInStock && item.stock === 0) return false;
    return true;
  });
}

// Clears the remembered data (e.g. after the shop edits inventory).
export function clearInventoryCache() {
  cache.clear();
}

// NOTE: every function below is now async, so use `await getFlowers()` or `getFlowers().then(...)`.

// Active main flowers (for bouquet designer / flower picker). Note: `price` or `stock` can be null.
export function getFlowers(options = {}) {
  return readItems(COLLECTIONS.flowers, options);
}

// Active filler flowers and greenery (for bouquet designer).
export function getFillers(options = {}) {
  return readItems(COLLECTIONS.fillers, options);
}

// Wrappers (falls back to inactive ones while every item has `active: false`).
export async function getWrappers(options = { includeInactive: true }) {
  const active = await readItems(COLLECTIONS.wrappers, { ...options, includeInactive: false });
  if (active.length > 0 || !options.includeInactive) return active;
  return readItems(COLLECTIONS.wrappers, { ...options, includeInactive: true });
}

// Active ribbons (plain, design, or sheer).
export function getRibbons(options = {}) {
  return readItems(COLLECTIONS.ribbons, options);
}

// Active add-ons (stuffed toys and chocolates).
export function getAddons(options = {}) {
  return readItems(COLLECTIONS.addons, options);
}

// Active preset bouquets and their price tiers (for Browse/Feed).
export function getPresetBouquets(options = {}) {
  return readItems(COLLECTIONS.bouquets, options);
}

// All 6 inventory arrays in one object: `{ flowers, fillers, wrappers, ribbons, addons, bouquets }`.
export async function getAllInventory(options = {}) {
  const [flowers, fillers, wrappers, ribbons, addons, bouquets] = await Promise.all([
    getFlowers(options),
    getFillers(options),
    getWrappers(options),
    getRibbons(options),
    getAddons(options),
    getPresetBouquets(options),
  ]);
  return { flowers, fillers, wrappers, ribbons, addons, bouquets };
}