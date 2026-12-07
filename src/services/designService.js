import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";

// Gets all designs created by this user from Firestore (for Profile "Your Designs" tab).
export async function getUserDesigns(uid) {
  if (!uid) return [];
  const q = query(collection(db, "designs"), where("ownerId", "==", uid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Gets all designs liked by this user from Firestore (for Profile "Liked Designs" tab).
export async function getLikedDesigns(uid) {
  if (!uid) return [];
  const q = query(collection(db, "designs"), where("likedBy", "array-contains", uid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// small stable hash, so the same design always gets the same document id
const hashOf = (text) => {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

// JSON.stringify with object keys sorted, so key order (which Firestore doesn't keep) can't change the result
const stableStringify = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
};

// what makes an item "the same": which one, how many, and its color / tier. images, prices and
// other fields that can differ between saves are ignored
const itemSig = (item) => {
  const color = item?.selectedColor ?? item?.color ?? "";
  return {
    id: item?.id ?? item?.name ?? "",
    qty: Number(item?.quantity) || 1,
    color: Array.isArray(color) ? [...color].sort().join("|") : String(color),
    option: item?.tier ?? item?.selectedOption ?? "",
  };
};
const sortedSigs = (list) =>
  (Array.isArray(list) ? list : []).map(itemSig).sort((a, b) => a.id.localeCompare(b.id));

// the same design always gets the same key: the preset bouquet id, or a hash of the custom items
const designKeyOf = (design) =>
  design.presetBouquetId ??
  hashOf(
    stableStringify({
      flowers: sortedSigs(design.items?.flowers),
      fillers: sortedSigs(design.items?.fillers),
      addOns: sortedSigs(design.items?.addOns),
      wrapperId: design.items?.wrapperId ?? design.items?.wrapper?.id ?? null,
      ribbonId: design.items?.ribbonId ?? design.items?.ribbon?.id ?? null,
    })
  );

// the key older versions of this file stored, so designs saved back then are still recognised
const legacyKeyOf = (design) =>
  design.presetBouquetId ?? hashOf(JSON.stringify(design.items ?? {}));

// is `existing` (a saved design) the same design as `payload`?
const isSameDesign = (existing, payload, key) => {
  if (payload.presetBouquetId) {
    if (existing.presetBouquetId === payload.presetBouquetId) return true;
    // presets saved by older versions had no presetBouquetId: the same photo means the same preset
    if (!existing.presetBouquetId && existing.imageUrl && existing.imageUrl === payload.imageUrl) return true;
  }
  return (
    existing.designKey === key ||
    designKeyOf(existing) === key ||
    legacyKeyOf(existing) === legacyKeyOf(payload)
  );
};

// Firestore rejects `undefined` anywhere in a document; this drops them
const stripUndefined = (v) => JSON.parse(JSON.stringify(v));

// saves in flight, so a double tap (or a double-run effect) shares one save instead of making two
const inFlight = new Map();

const logSaveError = (e) => {
  console.error("[saveDesign] addDoc failed:", e?.code, e?.message);
  throw e;
};

// Saves a bouquet to Firestore `designs` and adds its ID to `users/{uid}.yourDesigns`. Returns the saved object.
// If this user already saved the same design, nothing new is created: the existing one comes back
// with `alreadySaved: true` so the page can say "This design has already been saved."
export async function saveDesign(uid, designData) {
  const payload = {
    ownerId: uid || "guest",
    name: designData.name || "Custom Bouquet",
    imageUrl: designData.imageUrl || "/src/assets/images/build-bouquet-sample.jpg",
    presetBouquetId: designData.presetBouquetId || null,
    items: stripUndefined({
      flowers: designData.items?.flowers || [],
      fillers: designData.items?.fillers || [],
      wrapperId: designData.items?.wrapperId || designData.items?.wrapper?.id || null,
      ribbonId: designData.items?.ribbonId || designData.items?.ribbon?.id || null,
      addOns: designData.items?.addOns || [],
    }),
    totalPrice: designData.totalPrice ?? null,
    isPublic: designData.isPublic ?? true,
    likesCount: 0,
    likedBy: [],
    createdAt: serverTimestamp(),
  };
  // computed only for comparing; NOT stored, so firestore.rules needs no new field
  const designKey = designKeyOf(payload);

  // guests keep the old behavior (nothing is tied to an account)
  if (!uid) {
    const docRef = await addDoc(collection(db, "designs"), payload).catch(logSaveError);
    return { id: docRef.id, ...payload };
  }

  const flightKey = `${uid}_${designKey}`;

  // a second tap while the first save is still running: same design, so it counts as already saved
  if (inFlight.has(flightKey)) {
    const first = await inFlight.get(flightKey);
    return { ...first, alreadySaved: true };
  }

  const run = (async () => {
    // look through this user's own designs (the same query Profile uses, so the rules allow it)
    const mine = await getUserDesigns(uid);
    const match = mine.find((d) => isSameDesign(d, payload, designKey));
    console.info("[saveDesign] compared with", mine.length, "saved designs ->", match ? `already saved (${match.id})` : "new design", { key: designKey });
    if (match) return { ...match, alreadySaved: true };

    const docRef = await addDoc(collection(db, "designs"), payload).catch(logSaveError);
    await updateDoc(doc(db, "users", uid), {
      yourDesigns: arrayUnion(docRef.id),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    return { id: docRef.id, ...payload };
  })();

  inFlight.set(flightKey, run);
  try {
    return await run;
  } finally {
    inFlight.delete(flightKey);
  }
}

// Toggles a like on a design (updates `likedBy`, `likesCount`, and `users/{uid}.likedDesigns`). Returns `true` if liked, `false` if unliked.
export async function toggleLikeDesign(uid, designId) {
  if (!uid || !designId) {
    throw new Error("Must be logged in to like designs.");
  }

  const designRef = doc(db, "designs", designId);
  const snap = await getDoc(designRef);
  if (!snap.exists()) {
    throw new Error("Design not found.");
  }

  const data = snap.data();
  const alreadyLiked = Array.isArray(data.likedBy) && data.likedBy.includes(uid);
  const userRef = doc(db, "users", uid);

  if (alreadyLiked) {
    await updateDoc(designRef, {
      likedBy: arrayRemove(uid),
      likesCount: increment(-1),
    });
    await updateDoc(userRef, {
      likedDesigns: arrayRemove(designId),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return false;
  } else {
    await updateDoc(designRef, {
      likedBy: arrayUnion(uid),
      likesCount: increment(1),
    });
    await updateDoc(userRef, {
      likedDesigns: arrayUnion(designId),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return true;
  }
}

// ---------- preset bouquets (bouquets.json) ----------
// Preset bouquets are not documents in `designs`, so toggleLikeDesign can't like them.
// Their likes live on the user instead: `users/{uid}.likedBouquets`, an array of ids like "bouquet-004",
// oldest first. Profile's "Liked Designs" tab shows these alongside liked custom designs.

// Gets the preset bouquet ids this user has liked.
export async function getLikedBouquetIds(uid) {
  if (!uid) return [];
  const snap = await getDoc(doc(db, "users", uid));
  const ids = snap.exists() ? snap.data().likedBouquets : null;
  return Array.isArray(ids) ? ids : [];
}

// Likes (`liked: true`) or unlikes a preset bouquet. Merges, so it works even if the user doc is missing.
// Needs `likedBouquets` in the allowed fields of isValidUserDoc in firestore.rules.
export async function setBouquetLiked(uid, bouquetId, liked) {
  if (!uid || !bouquetId) {
    throw new Error("Must be logged in to like designs.");
  }
  await setDoc(
    doc(db, "users", uid),
    {
      likedBouquets: liked ? arrayUnion(bouquetId) : arrayRemove(bouquetId),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}