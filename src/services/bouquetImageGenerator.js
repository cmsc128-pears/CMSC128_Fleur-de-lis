// bouquetImageGenerator.js — deterministic bouquet previews via SiliconFlow + Firestore cache

import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "./firebase";
import { proxiedImage } from "./proxiedImage";
import { makePermanentImageUrl } from "./persistImage";

const SILICONFLOW_MODEL = "Tongyi-MAI/Z-Image-Turbo";
const DEFAULT_IMAGE_SIZE = "576x768"; // 3:4 vertical portrait ratio (fast mobile render)
const CACHE_LOOKUP_TIMEOUT_MS = 2500;
const GENERATION_TIMEOUT_MS = 25000;
// Proxied via vite.config.js locally and vercel.json in production to avoid browser CORS blocks
const SILICONFLOW_ENDPOINT = "/api/siliconflow/v1/images/generations";

// ---------- step normalization ----------

// Reads the 4 customization steps whether draftBouquet wraps them in `.items` or not
function getBouquetSteps(draftBouquet = {}) {
  const source =
    draftBouquet?.items && !Array.isArray(draftBouquet.items)
      ? draftBouquet.items
      : draftBouquet ?? {};
  const asList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

  const rawWrappers = asList(source.wrapper);
  const isRibbonItem = (item) =>
    String(item.id || "").startsWith("ribbon") ||
    ["plain", "metallic", "design", "sheer"].includes(String(item.type || "").toLowerCase()) ||
    /ribbon/i.test(String(item.name || ""));

  // Ribbon choices may be picked inside the wrapper step or stored under `ribbon`
  const wrappers = rawWrappers.filter((item) => !isRibbonItem(item));
  const ribbons = [...rawWrappers.filter(isRibbonItem), ...asList(source.ribbon)];

  return {
    flowers: asList(source.flowers),
    fillers: asList(source.fillers),
    wrappers,
    ribbons,
    addOns: asList(source.addOns),
  };
}

// Converts one selected item into a consistent lowercase string for comparison
function formatItemKey(item, includeQuantity = true) {
  const id = String(item.id || item.itemId || item.name || "item")
    .trim()
    .toLowerCase();
  const color = String(item.selectedColor || item.color || "")
    .trim()
    .toLowerCase();
  const option = String(item.tier || item.selectedOption || item.tierLabel || item.design || "")
    .trim()
    .toLowerCase();
  const quantity = includeQuantity ? Number(item.quantity) || 1 : 1;

  return `${id}:${color}:${option}:${quantity}`;
}

// Builds one sorted key across all 4 steps so User A and User B get the exact same ID
export function buildCanonicalBouquetKey(draftBouquet = {}) {
  const { flowers, fillers, wrappers, ribbons, addOns } = getBouquetSteps(draftBouquet);

  const flowerKey = flowers.map((item) => formatItemKey(item, true)).sort().join(",");
  const fillerKey = fillers.map((item) => formatItemKey(item, true)).sort().join(",");
  const wrapperKey = wrappers.map((item) => formatItemKey(item, false)).sort().join(",");
  const ribbonKey = ribbons.map((item) => formatItemKey(item, false)).sort().join(",");
  const addOnKey = addOns.map((item) => formatItemKey(item, true)).sort().join(",");

  return `flowers[${flowerKey}]|fillers[${fillerKey}]|wrapper[${wrapperKey}]|ribbon[${ribbonKey}]|addons[${addOnKey}]`;
}

// Uses Web Crypto SHA-256 when available (HTTPS/localhost), with a safe fallback for HTTP LAN testing
async function hashBouquetKey(canonicalKey) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(canonicalKey);
    const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
    const hashArray = Array.from(new Uint8Array(hashBuffer));

    const bouquetHash = hashArray
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    const firstUint32 = new DataView(hashBuffer).getUint32(0);
    const seed = (firstUint32 % 2147483000) + 1;
    return { bouquetHash, seed };
  }

  // Fallback for non-HTTPS local IP testing where crypto.subtle is unavailable
  let h = 2166136261;
  for (let i = 0; i < canonicalKey.length; i++) {
    h ^= canonicalKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = h >>> 0;
  return {
    bouquetHash: `lan_${u.toString(16).padStart(8, "0")}_${canonicalKey.length}`,
    seed: (u % 2147483000) + 1,
  };
}

// ---------- shop-style prompt builder ----------

function sortByName(items) {
  return [...items].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

// Extracts the single chosen color (never leaks a full catalog color list or raw tier number)
function pickColor(item) {
  if (item?.tier && item?.selectedColor && /^\d+$/.test(String(item.selectedColor).trim())) {
    return "";
  }
  const raw = item?.selectedColor || item?.color || "";
  if (Array.isArray(raw)) return String(raw[0] || "").trim();
  const str = String(raw).trim();
  if (!str) return "";
  return str.includes(",") ? str.split(",")[0].trim() : str;
}

function withColor(name, color) {
  const cleanName = name || "item";
  if (!color || cleanName.toLowerCase().includes(color.toLowerCase())) return cleanName;
  return `${color} ${cleanName}`;
}

function describeFlowerWithRatio(flower, totalStems, typeCount) {
  const qty = Number(flower.quantity) || 1;
  const label = withColor(flower.name || "flower", pickColor(flower));

  if (typeCount > 1 && totalStems > 0) {
    const share = Math.round((qty / totalStems) * 100);
    return `exactly ${qty} ${label} (${share}% of the focal blooms)`;
  }
  return `exactly ${qty} ${label}`;
}

function describeFiller(filler) {
  const qty = Number(filler.quantity) || 1;
  const label = withColor(filler.name || "filler", pickColor(filler));
  return `exactly ${qty} ${label} ${qty === 1 ? "sprig" : "sprigs"}`;
}

function describeScale(totalStems) {
  if (totalStems <= 3) return "petite, intimate hand-tied";
  if (totalStems <= 7) return "medium, balanced hand-tied";
  if (totalStems <= 14) return "full, lush hand-tied";
  if (totalStems <= 30) return "grand, oversized luxury";
  if (totalStems <= 99) return "massive, extravagant armful-sized luxury";
  return "colossal, monumental giant floor-standing";
}

function describeRibbon(ribbon) {
  const qty = Number(ribbon.quantity) || 1;
  const color = pickColor(ribbon);
  const type = String(ribbon.type || "").toLowerCase();
  const style =
    type === "sheer"
      ? "sheer organza"
      : type === "metallic"
        ? "shimmering metallic"
        : "satin";
  const label = `${color} ${style} ribbon`.trim();
  const designText =
    ribbon.design ||
    (ribbon.designs && color ? ribbon.designs[color.toLowerCase()] : null);
  const full = designText ? `${label} with subtle '${designText}' print` : label;
  return qty > 1 ? `${qty} ${full}s` : full;
}

function describeBearScale(label, sizeHint, qty) {
  const text = `${label} ${sizeHint}`.toLowerCase();
  const explicitSize =
    sizeHint ||
    (text.match(/\b(1-2|3|5)\s*ft\b/i)?.[0] ?? "1-2 ft");
  const countWord = qty > 1 ? `strictly ${qty}` : "1";
  const bearNoun = qty > 1 ? "plush teddy bears" : "plush teddy bear";

  if (/5\s*ft/.test(text)) {
    return `${countWord} massive, life-size ${explicitSize} giant ${bearNoun} (${label}, size: ${explicitSize}) seated on the side right next to the bouquet—towering noticeably taller and wider than a regular bouquet in accurate real-world proportion`;
  }
  if (/3\s*ft/.test(text)) {
    return `${countWord} large ${explicitSize} ${bearNoun} (${label}, size: ${explicitSize}) seated on the side right next to the bouquet—tall and chunky, standing taller than a standard hand-tied bouquet in accurate real-world proportion`;
  }
  return `${countWord} cute ${explicitSize} ${bearNoun} (${label}, size: ${explicitSize}) seated on the side right next to the bouquet's base in accurate real-world proportion (about half the bouquet's height)`;
}

function describeChocolateAddOn(baseName, brandHint, tierText, qty) {
  const lower = `${brandHint || ""} ${baseName}`.toLowerCase();
  const pcsMatch = String(tierText || baseName).match(/(\d+)\s*(?:pc|pcs|piece|pieces|bar|bars|pack|packs)/i);
  const perTier = pcsMatch ? Number(pcsMatch[1]) : 1;
  const totalCount = perTier * qty;

  if (/ferrero/.test(lower)) {
    const boxWord = qty > 1 ? `${qty} clear retail Ferrero Rocher gift boxes` : "a clear retail Ferrero Rocher gift box";
    return perTier > 1
      ? `${boxWord} containing strictly ${perTier} gold-foil wrapped Ferrero Rocher hazelnut chocolates${qty > 1 ? ` (${totalCount} chocolates total)` : ""} in its signature clear plastic pack with gold label, placed neatly on the side right beside the base of the bouquet`
      : `strictly ${totalCount} gold-foil wrapped Ferrero Rocher hazelnut chocolate${totalCount > 1 ? "s" : ""} in clear retail packaging, placed neatly on the side right beside the base of the bouquet`;
  }

  if (/dairy\s*milk|cadbury/.test(lower)) {
    return `strictly ${totalCount} full sealed purple Cadbury Dairy Milk chocolate ${totalCount === 1 ? "bar" : "bars"} (count carefully: ${totalCount} sealed retail bars, NOT just 1) stacked/arranged neatly on the side right beside the base of the bouquet`;
  }

  if (/toblerone/.test(lower)) {
    return `strictly ${totalCount} full sealed iconic yellow-and-red triangular prism Toblerone chocolate ${totalCount === 1 ? "bar" : "bars"} (count carefully: ${totalCount} sealed triangular bars, NOT just 1) stacked/arranged neatly on the side right beside the base of the bouquet`;
  }

  const branded =
    brandHint && !baseName.toLowerCase().includes(brandHint.toLowerCase())
      ? `${brandHint} ${baseName}`
      : baseName;
  return `strictly ${totalCount} sealed retail ${branded} chocolate ${totalCount === 1 ? "bar/pack" : "bars/packs"} placed neatly on the side right beside the base of the bouquet`;
}

function describeAddOn(item) {
  const qty = Number(item.quantity) || 1;
  const tierText = item.tier || item.selectedOption || item.tierLabel || "";
  const color = pickColor(item);
  const baseName = withColor(item.name || "gift add-on", color);
  const label =
    tierText && !baseName.toLowerCase().includes(tierText.toLowerCase())
      ? `${baseName} (${tierText})`
      : baseName;
  const type = String(item.type || "").toLowerCase();

  if (type === "stuffed toy" || /bear|plush|toy/i.test(label)) {
    return describeBearScale(label, item.size || "", qty);
  }
  if (type === "chocolate" || /ferrero|dairy milk|toblerone|chocolate/i.test(label)) {
    return describeChocolateAddOn(baseName, item.brand || "", tierText, qty);
  }
  return `strictly ${qty} ${label} placed neatly on the side right beside the bouquet in accurate real-world scale`;
}

// Matches the shop's signature Korean fan-folded bouquet style on a #FFFCF2 cream background
export function buildBouquetImagePrompt(draftBouquet = {}) {
  const { flowers, fillers, wrappers, ribbons, addOns } = getBouquetSteps(draftBouquet);

  const sortedFlowers = sortByName(flowers);
  const totalStems = sortedFlowers.reduce((sum, f) => sum + (Number(f.quantity) || 1), 0);
  const scaleWord = describeScale(totalStems || 6);

  const flowerList = sortedFlowers
    .map((f) => describeFlowerWithRatio(f, totalStems, sortedFlowers.length))
    .join(", and ");

  const fillerList = sortByName(fillers).map(describeFiller).join(", ");

  const wrapperList = sortByName(wrappers)
    .map((item) => {
      const qty = Number(item.quantity) || 1;
      const label = withColor(item.name || item.type || "matte wrapping paper", pickColor(item));
      return qty > 1 ? `${qty} layers of ${label}` : label;
    })
    .join(" and ");

  const ribbonList = sortByName(ribbons).map(describeRibbon).join(" and ");
  const addOnList = sortByName(addOns).map(describeAddOn).join(", plus ");

  const isMonumental = totalStems >= 100;
  const isHuge = totalStems >= 35;

  const hasBear = addOns.some(
    (a) =>
      String(a.type || "").toLowerCase() === "stuffed toy" ||
      /bear|plush|toy/i.test(String(a.name || a.selectedOption || ""))
  );
  const hasChocolate = addOns.some(
    (a) =>
      String(a.type || "").toLowerCase() === "chocolate" ||
      /ferrero|dairy milk|toblerone|chocolate/i.test(String(a.name || a.selectedOption || ""))
  );
  const hasGiantBear = hasBear && /5\s*ft/i.test(addOnList);

  const bloomsText = flowerList
    ? isMonumental
      ? `packed into an enormous, ultra-dense giant dome of ${totalStems} tightly clustered focal blooms (${flowerList})—visibly massive with hundreds upon hundreds of tightly packed flowers, NOT a small 20-stem handheld bouquet`
      : isHuge
        ? `packed into a huge, ultra-full oversized dome of ${totalStems} focal stems (${flowerList})—visibly massive and abundant, much larger than a regular dozen-stem bouquet`
        : `containing strictly ${totalStems} main focal flower stems total — count them carefully: ${flowerList}, with no extra unrequested focal blooms beyond those exact stem counts`
    : "featuring fresh pastel roses and mixed seasonal blooms";
  const fillersText = fillerList
    ? `, generously filled and richly framed with ample, abundant layers of ${fillerList} tucked densely between and arching softly above every bloom for lush boutique volume`
    : ", generously filled with ample, airy baby's breath and lush eucalyptus greenery tucked abundantly between and above every bloom for full boutique volume";
  const wrapperText = wrapperList || "pastel matte waterproof Korean wrapping paper";
  const ribbonText = ribbonList || "a matching satin ribbon";

  const addOnsSentence = addOnList
    ? `STRICTLY include ONLY this exact item placed neatly on the side beside the bouquet (never buried inside the flowers, and add NO other unrequested items): ${addOnList}.`
    : "Show ONLY the flower bouquet by itself with empty solid warm cream (#FFFCF2) space on both sides.";

  const cameraFraming =
    isMonumental || hasGiantBear
      ? "Wide pulled-back studio shot showing the true giant real-world scale completely inside the frame"
      : addOnList
        ? "Centered upright bouquet with its side item fully visible inside the frame"
        : "Centered upright bouquet filling the frame neatly";

  const forbiddenExtras = [
    !hasBear ? "no teddy bear, no stuffed animal, no plush toy" : null,
    !hasChocolate ? "no chocolates, no candy, no gift boxes" : null,
    "no hands, no people, no table props, no text overlays, no logos, no signs, no borders, no watermarks",
  ]
    .filter(Boolean)
    .join(", ");

  return [
    `Professional 3:4 vertical product photograph of a ${scaleWord}, front-facing Korean-style flower bouquet ${bloomsText}${fillersText}.`,
    `Wrapped in layered, sculptural fan-folded ${wrapperText} flaring upward behind the blooms, lined at the front center with soft pleated translucent white tissue paper, and tied at the gathered stem base with ${ribbonText} in a neat bow with flowing tails.`,
    addOnsSentence,
    `${cameraFraming}, slight front-facing elevated angle, bright soft natural studio daylight, crisp realistic petal and paper textures, isolated on a clean plain solid warm cream background (#FFFCF2).`,
    `Strictly exclude: ${forbiddenExtras}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

// ---------- Firebase Storage persistence ----------

// Detects expired AWS S3 pre-signed URLs (X-Amz-Date + X-Amz-Expires) so we never serve broken cached images
function isExpiredSignedUrl(url) {
  if (!url || typeof url !== "string") return true;
  try {
    const parsed = new URL(url);
    const amzDate = parsed.searchParams.get("X-Amz-Date");
    const amzExpires = Number(parsed.searchParams.get("X-Amz-Expires"));
    if (!amzDate || !Number.isFinite(amzExpires)) return false;

    const m = amzDate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (!m) return false;

    const issuedMs = Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6])
    );
    // Treat as expired if within 2 minutes of expiry
    return Date.now() >= issuedMs + Math.max(0, amzExpires - 120) * 1000;
  } catch {
    return false;
  }
}

// Saves the preview URL to Firestore immediately, then upgrades it to a permanent Firebase Storage URL
async function cachePreviewInBackground(tempImageUrl, cacheDocRef, payload) {
  // 1. Write to Firestore right away so another user with the same bouquet gets a cache hit immediately
  try {
    await setDoc(
      cacheDocRef,
      {
        ...payload,
        imageUrl: tempImageUrl,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[bouquetImageGenerator] Firestore cache write failed:", err?.message);
    return;
  }

  // 2. Copy the image via our /img-proxy (avoids S3 CORS) into Firebase Storage so the URL never expires
  try {
    const response = await fetch(proxiedImage(tempImageUrl));
    if (!response.ok) return;

    const imageBlob = await response.blob();
    const fileRef = ref(storage, `bouquet_previews/${payload.bouquetHash}.png`);
    await uploadBytes(fileRef, imageBlob, {
      contentType: imageBlob.type || "image/png",
    });

    const permanentUrl = await getDownloadURL(fileRef);
    await setDoc(
      cacheDocRef,
      {
        ...payload,
        imageUrl: permanentUrl,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[bouquetImageGenerator] Storage copy skipped (kept Firestore URL):", err?.message);
  }
}

// Races a promise against a timeout so slow network/rules never stall generation
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

// ---------- error helper ----------

function buildErrorResult(meta, errorCode, errorMessage, retryable) {
  return {
    ok: false,
    imageUrl: null,
    cached: false,
    ...meta,
    errorCode,
    errorMessage,
    retryable,
  };
}

// ---------- main deterministic image generator ----------

// Checks Firestore cache first so identical 4-step picks always return the exact same image
export async function generateBouquetImage(
  draftBouquet = {},
  { imageSize = DEFAULT_IMAGE_SIZE } = {}
) {
  const canonicalKey = buildCanonicalBouquetKey(draftBouquet);
  const { bouquetHash, seed } = await hashBouquetKey(canonicalKey);
  const prompt = buildBouquetImagePrompt(draftBouquet);
  const meta = { bouquetHash, seed, prompt };
  const cacheDocRef = doc(db, "bouquet_previews", bouquetHash);

  // 1. Check Firestore cache first (ignoring expired S3 signed URLs)
  try {
    const cachedSnap = await withTimeout(getDoc(cacheDocRef), CACHE_LOOKUP_TIMEOUT_MS);
    const cachedUrl = cachedSnap.exists() ? cachedSnap.data()?.imageUrl : null;

    if (cachedUrl && !isExpiredSignedUrl(cachedUrl)) {
      return {
        ok: true,
        imageUrl: cachedUrl,
        cached: true,
        ...meta,
        errorCode: null,
        errorMessage: null,
        retryable: false,
      };
    }
  } catch {
    // Continue to image generation if cache lookup is slow or unavailable
  }

  // 2. Ensure SiliconFlow API key is configured
  const apiKey = import.meta.env.VITE_SILICONFLOW_API_KEY;
  if (!apiKey) {
    return buildErrorResult(
      meta,
      "no_api_key",
      "Image preview is not configured yet (missing VITE_SILICONFLOW_API_KEY).",
      false
    );
  }

  // 3. Call SiliconFlow (Tongyi-MAI/Z-Image-Turbo) with 3:4 size, deterministic seed & timeout
  let generatedUrl;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GENERATION_TIMEOUT_MS);

  try {
    const response = await fetch(SILICONFLOW_ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: SILICONFLOW_MODEL,
        prompt,
        image_size: imageSize,
        batch_size: 1,
        num_inference_steps: 8,
        seed,
      }),
    });

    if (response.status === 429) {
      return buildErrorResult(
        meta,
        "rate_limited",
        "Our bouquet studio is busy right now. Please wait a few seconds and try again.",
        true
      );
    }

    if (response.status === 401 || response.status === 403) {
      return buildErrorResult(
        meta,
        "auth_error",
        "Image service authentication failed. Please check the SiliconFlow API key.",
        false
      );
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      console.error("[SiliconFlow]", response.status, errBody);
      return buildErrorResult(
        meta,
        "generation_failed",
        `Couldn't generate your bouquet preview (HTTP ${response.status}). Please tap Retry.`,
        true
      );
    }

    const data = await response.json();
    generatedUrl = data?.images?.[0]?.url || data?.data?.[0]?.url;

    if (!generatedUrl) {
      return buildErrorResult(
        meta,
        "generation_failed",
        "The image studio returned an empty preview. Please tap Retry.",
        true
      );
    }
  } catch (err) {
    const isTimeout = err?.name === "AbortError";
    return buildErrorResult(
      meta,
      isTimeout ? "timeout" : "network_error",
      isTimeout
        ? "Image generation took too long. Please tap Retry."
        : "Couldn't reach the image studio. Please check your internet connection and tap Retry.",
      true
    );
  } finally {
    clearTimeout(timeoutId);
  }

  // 4. Convert temporary 1-hour S3 URL into a permanent compressed image so Your Designs, Gallery & cache never expire
  const permanentOrTempUrl = await makePermanentImageUrl(generatedUrl);

  // 5. Persist to Firestore cache (and Firebase Storage if enabled) in the background
  void cachePreviewInBackground(permanentOrTempUrl, cacheDocRef, {
    bouquetHash,
    canonicalKey,
    prompt,
    imageSize,
    model: SILICONFLOW_MODEL,
    seed,
  });

  return {
    ok: true,
    imageUrl: permanentOrTempUrl,
    cached: false,
    ...meta,
    errorCode: null,
    errorMessage: null,
    retryable: false,
  };
}
