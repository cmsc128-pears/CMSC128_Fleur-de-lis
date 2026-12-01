// bouquetImageGenerator.js — deterministic bouquet previews via SiliconFlow + Firestore cache

import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "./firebase";

const SILICONFLOW_MODEL = "Tongyi-MAI/Z-Image-Turbo";
const DEFAULT_IMAGE_SIZE = "768x1024"; // 3:4 vertical portrait ratio
const SILICONFLOW_ENDPOINT = import.meta.env.DEV
  ? "/api/siliconflow/v1/images/generations"
  : "https://api.siliconflow.com/v1/images/generations";

// ---------- step normalization ----------

// Reads the 4 customization steps whether draftBouquet wraps them in `.items` or not
function getBouquetSteps(draftBouquet = {}) {
  const source = draftBouquet?.items ?? draftBouquet ?? {};
  const asList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

  const rawWrappers = asList(source.wrapper);
  const isRibbonItem = (item) =>
    String(item.id || "").startsWith("ribbon") ||
    ["plain", "design", "sheer"].includes(String(item.type || "").toLowerCase()) ||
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
  const option = String(item.selectedOption || item.design || "")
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

// Uses the browser's built-in Web Crypto SHA-256 to create a stable Firestore doc ID and seed
async function hashBouquetKey(canonicalKey) {
  const bytes = new TextEncoder().encode(canonicalKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));

  const bouquetHash = hashArray
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  // Derive a positive integer seed from the first 4 bytes of the SHA-256 hash
  const firstUint32 = new DataView(hashBuffer).getUint32(0);
  const seed = (firstUint32 % 2147483000) + 1;

  return { bouquetHash, seed };
}

// ---------- shop-style prompt builder ----------

function sortByName(items) {
  return [...items].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

function describeFlower(flower) {
  const color = flower.selectedColor || flower.color || "";
  const name = flower.name || "flower";
  const alreadyHasColor = color && name.toLowerCase().includes(color.toLowerCase());
  const label = !color || alreadyHasColor ? name : `${color} ${name}`;
  return `${flower.quantity || 1} ${label}`;
}

function describeRibbon(ribbon) {
  const color = ribbon.selectedColor || ribbon.color || "";
  const style = ribbon.type === "sheer" ? "sheer organza" : "satin";
  const label = `${color} ${style} ribbon`.trim();
  return ribbon.design ? `${label} with subtle '${ribbon.design}' print` : label;
}

function describeAddOn(item) {
  const qty = Number(item.quantity) || 1;
  const label = item.selectedOption || item.name || "gift add-on";
  const type = String(item.type || "").toLowerCase();

  if (type === "stuffed toy" || /bear|plush|toy/i.test(label)) {
    return `${qty > 1 ? `${qty} ` : "a "}cute plush teddy bear (${label}) placed neatly beside the bouquet`;
  }
  if (type === "chocolate" || /ferrero|dairy milk|toblerone|chocolate/i.test(label)) {
    return `${qty > 1 ? `${qty} ` : ""}${label} chocolates tucked visibly among the blooms`;
  }
  return `${qty > 1 ? `${qty} ` : ""}${label} styled neatly with the bouquet`;
}

// Matches the shop's signature Korean fan-folded bouquet style on a plain white background
export function buildBouquetImagePrompt(draftBouquet = {}) {
  const { flowers, fillers, wrappers, ribbons, addOns } = getBouquetSteps(draftBouquet);

  const flowerList = sortByName(flowers).map(describeFlower).join(", ");
  const fillerList = sortByName(fillers)
    .map((filler) => `${filler.quantity || 1} ${filler.name}`)
    .join(", ");

  const wrapperList = sortByName(wrappers)
    .map((item) => {
      const color = item.selectedColor || item.color || "";
      const name = item.name || item.type || "matte wrapping paper";
      return `${color} ${name}`.trim();
    })
    .join(" and ");

  const ribbonList = sortByName(ribbons).map(describeRibbon).join(" and ");
  const addOnList = sortByName(addOns).map(describeAddOn).join(", and ");

  const bloomsText = flowerList
    ? `featuring ${flowerList}`
    : "featuring fresh pastel roses and mixed seasonal blooms";
  const fillersText = fillerList
    ? `, softly accented with ${fillerList} tucked between and slightly above the flowers`
    : ", accented with airy greenery and delicate filler sprigs";
  const wrapperText = wrapperList || "pastel matte waterproof Korean wrapping paper";
  const ribbonText = ribbonList || "a matching satin ribbon";
  const addOnsSentence = addOnList
    ? `Gift add-ons clearly included: ${addOnList}.`
    : "";

  return [
    `Professional 3:4 vertical product photograph of a lush, front-facing Korean-style hand-tied flower bouquet ${bloomsText}${fillersText}.`,
    `Wrapped in layered, sculptural fan-folded ${wrapperText} flaring upward behind the blooms, lined at the front center with soft pleated translucent white tissue paper, and tied at the gathered stem base with ${ribbonText} in a neat bow with flowing tails.`,
    addOnsSentence,
    "Centered upright bouquet as the main focus, slight front-facing elevated angle, bright soft natural studio daylight, crisp realistic petal and paper textures, isolated on a clean plain solid white background.",
    "No hands, no people, no table props, no text overlays, no logos, no signs, no borders, no watermarks.",
  ]
    .filter(Boolean)
    .join(" ");
}

// ---------- Firebase Storage persistence ----------

// Saves a permanent copy of the temporary SiliconFlow image into Firebase Storage
async function savePreviewToStorage(tempImageUrl, bouquetHash) {
  const response = await fetch(tempImageUrl);
  if (!response.ok) throw new Error("Could not download generated image");

  const imageBlob = await response.blob();
  const fileRef = ref(storage, `bouquet_previews/${bouquetHash}.png`);
  await uploadBytes(fileRef, imageBlob, {
    contentType: imageBlob.type || "image/png",
  });

  return getDownloadURL(fileRef);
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

  // 1. Return cached preview immediately if this exact 4-step combo was already generated
  try {
    const cachedSnap = await getDoc(cacheDocRef);
    const cachedUrl = cachedSnap.exists() ? cachedSnap.data()?.imageUrl : null;

    if (cachedUrl) {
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
    // Continue to image generation if cache lookup is unavailable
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

  // 3. Call SiliconFlow (Tongyi-MAI/Z-Image-Turbo) with 3:4 size and deterministic seed
  let generatedUrl;
  try {
    const response = await fetch(SILICONFLOW_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: SILICONFLOW_MODEL,
        prompt,
        image_size: imageSize,
        batch_size: 1,
        num_inference_steps: 9,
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
      return buildErrorResult(
        meta,
        "generation_failed",
        "Couldn't generate your bouquet preview right now. Please tap Retry.",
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
  } catch {
    return buildErrorResult(
      meta,
      "network_error",
      "Couldn't reach the image studio. Please check your internet connection and tap Retry.",
      true
    );
  }

  // 4. Persist to Firebase Storage and save the permanent URL in Firestore
  let finalUrl = generatedUrl;
  try {
    finalUrl = await savePreviewToStorage(generatedUrl, bouquetHash);
    await setDoc(cacheDocRef, {
      bouquetHash,
      canonicalKey,
      prompt,
      imageUrl: finalUrl,
      imageSize,
      model: SILICONFLOW_MODEL,
      seed,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Return the SiliconFlow URL so the user still gets their preview if Storage/Firestore write fails
  }

  return {
    ok: true,
    imageUrl: finalUrl,
    cached: false,
    ...meta,
    errorCode: null,
    errorMessage: null,
    retryable: false,
  };
}
