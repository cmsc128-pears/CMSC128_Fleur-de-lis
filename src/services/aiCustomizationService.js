// aiCustomizationService.js — Gemini guided bouquet consultant for Create with Blume

import { GoogleGenAI } from "@google/genai";
import { getAllInventory } from "./inventoryService";
import { BLUME_CORE_PERSONA_RULES } from "./blumeService";

export const INITIAL_BLUME_PROMPT =
  "What wonderful milestone or special moment are we celebrating today?";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
];

const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// ---------- system prompt builder ----------

// Safely loads the live in-stock Firestore catalog once per turn (cached in inventoryService)
async function loadInventorySafe() {
  try {
    const inv = await getAllInventory({ onlyInStock: true });
    return {
      flowers: inv?.flowers || [],
      fillers: inv?.fillers || [],
      wrappers: inv?.wrappers || [],
      ribbons: inv?.ribbons || [],
      addons: inv?.addons || [],
    };
  } catch (err) {
    console.warn("[aiCustomizationService] Inventory load failed:", err?.message);
    return { flowers: [], fillers: [], wrappers: [], ribbons: [], addons: [] };
  }
}

// Filters an item's colors to only those currently in stock (colorStock[c] !== 0)
function inStockColors(item) {
  const raw = Array.isArray(item?.color) ? item.color : item?.color ? [item.color] : [];
  if (!item?.colorStock) return raw;
  return raw.filter((c) => item.colorStock[c] !== 0);
}

function formatAddonPrice(addon) {
  if (Array.isArray(addon.tiers) && addon.tiers.length > 0) {
    return addon.tiers
      .map((t) => `${t.pcs ? `${t.pcs}pcs` : t.size}=₱${t.price}`)
      .join("/");
  }
  return `₱${addon.price ?? 350}`;
}

function formatRibbonEntry(r) {
  const colors = inStockColors(r);
  const designInfo =
    r.designs && typeof r.designs === "object"
      ? `|designs:${Object.entries(r.designs)
          .filter(([c]) => colors.includes(c))
          .map(([c, text]) => `${c}="${text}"`)
          .join(",")}`
      : "";
  return `${r.id}|${r.name}|type:${r.type || "plain"}|colors:${colors.join("/")}${designInfo}`;
}

// Builds compact catalog-grounded instructions with strict JSON output for the guided flow
function buildConsultantPrompt(inventory) {
  const { flowers, fillers, wrappers, ribbons, addons } = inventory;

  const flowerList = flowers
    .map((f) => `${f.id}|${f.name}|₱${f.price ?? 100}|colors:${inStockColors(f).join("/")}`)
    .join("; ");
  const fillerList = fillers
    .map((f) => `${f.id}|${f.name}|₱${f.price ?? 50}|colors:${inStockColors(f).join("/")}`)
    .join("; ");
  const wrapperList = wrappers
    .map((w) => `${w.id}|${w.color || ""} ${w.name}`.trim())
    .join("; ");
  const ribbonList = ribbons.map(formatRibbonEntry).join("; ");
  const addonList = addons
    .map((a) => `${a.id}|${a.name}|${formatAddonPrice(a)}`)
    .join("; ");

  return [
    ...BLUME_CORE_PERSONA_RULES,
    "GUIDED FLOW: You are guiding the user to design a custom bouquet in Create with Blume. Before generating a summary, warmly collect ALL 6 details one short question per turn (skip any the user already gave, and provide 3–4 short quickChips each turn):",
    "  1. Occasion (birthday, anniversary, wedding, graduation, sympathy, just because)",
    "  2. Recipient & their personality/vibe (who it's for + romantic, sweet, cheerful, elegant, minimalist, bold)",
    "  3. Recipient's favorite colors and/or favorite flowers (or 'No preference' / 'Surprise me')",
    "  4. Desired bouquet size/stem count & budget in ₱ (e.g. Petite ₱500–₱1,000, Medium ₱1,200–₱2,500, Grand ₱3,000+)",
    "  5. Wrapper & ribbon preference (Paper/Cloth/Mesh wrapper + Plain, Metallic Gold, Design with printed message, or Sheer ribbon — both are free/₱0 and go in `bouquetDraft.items.wrapper`)",
    "  6. Gift add-ons (ask if they want chocolates with exact pack tier — Ferrero 4/6/12 pcs, Dairy Milk 3/6/12 pcs, Toblerone 3/6/12 pcs — a Bear 1-2 ft / 3 ft / 5 ft, or flowers only)",
    "OFF-CATALOG EXPLORATION (IMPORTANT): Users in Create with Blume ARE allowed to explore flowers, colors, wrappers, or styles that are not currently in the Fleur shop catalog (e.g. black roses, blue peonies, black mesh wrapper). Whenever an item or color is NOT in the in-stock catalog below, you MUST clearly and warmly tell the user that it is **not currently available in the Fleur shop** (and you may mention a close in-stock alternative), while still letting them include it as custom inspiration if they want! In `summary.items`, clearly tag unavailable items in `note` with '(Not available in shop — inspiration only)' (use price: 0 if unpriced) AND still include their exact name, color, and quantity in `bouquetDraft` so the generated image matches what they imagined.",
    "Only set readyForSummary=true after covering all 6 areas (unless the user asks to skip or surprise them). Prefer IN-STOCK items & colors from the catalog below with accurate ₱ prices (including exact chocolate pack tier prices) and sum total, while allowing clearly-labeled off-catalog items whenever the user explicitly wants to explore them. Always include ample fillers.",
    "STRICT SUMMARY CHECKLIST & STEM COUNTS: Before setting readyForSummary=true, verify EVERY detail the user gave or you recommended is accounted for in BOTH `summary` AND `bouquetDraft` (1-to-1 match): (a) recap occasion, recipient/vibe, color palette, and budget in `summary.intro`; (b) strictly obey the exact number of flower stems requested or recommended—every flower in `summary.items` MUST show its exact stem count like '6x Pink Rose' and match `bouquetDraft.items.flowers[].quantity` identically; (c) list every filler, wrapper, ribbon (including design text if Design Ribbon), and ONLY the exact add-on(s) the user explicitly chose (never add a teddy bear if they only asked for chocolates, never add chocolates if they only asked for a bear, and keep `addOns: []` if flowers only) in BOTH `summary.items` and `bouquetDraft.items` so nothing is dropped or hallucinated before image generation.",
    "REPLY STRICTLY AS VALID JSON (no markdown fences, no extra text) matching this exact shape:",
    '{"replyText":"string","suggestedTitle":"short 2-5 word chat title or null","quickChips":["chip1","chip2","chip3"],"readyForSummary":false,"confirmGenerateImage":false,"summary":null}',
    "IMAGE CONFIRMATION INTENT: If a bouquet summary was already shown and the user's message clearly gives the go-ahead to generate the image—including natural or conditional phrasing like 'generate the image', 'go for it', 'as long as it is <X> then go for it', 'sige', 'looks good, make it'—set `confirmGenerateImage: true` (and if they stated a condition that requires adjusting the bouquet, include the updated `summary`; otherwise keep `summary: null`). Do NOT set `confirmGenerateImage: true` if they are still chatting, asking changes without approving generation, or replying 'Yes' to a non-image question.",
    "When readyForSummary is true, set quickChips to [\"Yes\", \"No\", \"I have some changes\"] and set summary to:",
    '{"title":"string","intro":"string","items":[{"name":"6x Pink Rose","price":300,"note":"short flower meaning"}],"total":1200,"closing":"string","bouquetDraft":{"items":{"flowers":[{"id":"id","name":"name","color":"color","quantity":6,"price":50}],"fillers":[{"id":"id","name":"name","color":"color","quantity":2,"price":90}],"wrapper":[{"id":"wrapper-001","name":"Paper","color":"brown","price":0},{"id":"ribbon-019","name":"Plain Ribbon","type":"plain","color":"pink","price":0}],"addOns":[]}}}',
    "Never include internal IDs like (flower-003) or (filler-009) inside customer-facing `summary.items[].name`—only put IDs inside `bouquetDraft`.",
    `Flowers (in stock): ${flowerList}`,
    `Fillers (in stock): ${fillerList}`,
    `Wrappers (₱0): ${wrapperList}`,
    `Ribbons (₱0, put in wrapper array): ${ribbonList}`,
    `Add-ons: ${addonList}`,
  ].join("\n");
}

// ---------- JSON parser & error classifier ----------

const COLOR_WORDS = [
  "baby pink",
  "fuchsia pink",
  "deep purple",
  "dark red",
  "black",
  "red",
  "white",
  "pink",
  "purple",
  "lavender",
  "blue",
  "yellow",
  "orange",
  "peach",
  "green",
  "cream",
  "brown",
  "gold",
  "maroon",
];

function extractColorFromText(text = "") {
  const lower = String(text).toLowerCase();
  return COLOR_WORDS.find((c) => new RegExp(`\\b${c}\\b`, "i").test(lower)) || "";
}

// Reconstructs a full bouquetDraft from summary.items if Gemini omitted or left bouquetDraft empty
function deriveBouquetDraftFromSummary(cleanItems, inventory) {
  const inv = inventory || { flowers: [], fillers: [], wrappers: [], ribbons: [], addons: [] };
  const flowers = [];
  const fillers = [];
  const wrapper = [];
  const addOns = [];

  for (const item of cleanItems) {
    const rawName = String(item.name || "").trim();
    const fullText = `${rawName} ${item.note || ""}`;
    const qtyMatch = rawName.match(/^(\d+)\s*[x×]\s*/i) || rawName.match(/\((\d+)\s*(?:stems?|pcs?)?\)/i);
    const quantity = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
    const strippedName = rawName.replace(/^(\d+)\s*[x×]\s*/i, "").trim();
    const lowerName = strippedName.toLowerCase();
    const color = extractColorFromText(fullText);
    const unitPrice = quantity > 0 ? Math.round((Number(item.price) || 0) / quantity) : 0;

    const findMatch = (list) =>
      list.find((c) => c?.name && lowerName.includes(c.name.toLowerCase()));

    const flowerHit = findMatch(inv.flowers);
    if (flowerHit) {
      flowers.push({ id: flowerHit.id, name: flowerHit.name, color, quantity, price: flowerHit.price ?? unitPrice });
      continue;
    }

    const fillerHit = findMatch(inv.fillers);
    if (fillerHit) {
      fillers.push({ id: fillerHit.id, name: fillerHit.name, color, quantity, price: fillerHit.price ?? unitPrice });
      continue;
    }

    const ribbonHit = findMatch(inv.ribbons) || (/ribbon/i.test(lowerName) ? { id: "ribbon-custom", name: strippedName, type: /sheer/i.test(lowerName) ? "sheer" : /metallic/i.test(lowerName) ? "metallic" : "plain" } : null);
    if (ribbonHit) {
      wrapper.push({ id: ribbonHit.id, name: ribbonHit.name, type: ribbonHit.type || "plain", color, price: 0 });
      continue;
    }

    const wrapperHit = findMatch(inv.wrappers) || (/wrapper|paper|cloth|mesh/i.test(lowerName) ? { id: "wrapper-custom", name: strippedName } : null);
    if (wrapperHit) {
      wrapper.push({ id: wrapperHit.id, name: wrapperHit.name, color: color || wrapperHit.color || "", price: 0 });
      continue;
    }

    const addonHit = findMatch(inv.addons) || (/bear|ferrero|dairy milk|toblerone|chocolate/i.test(lowerName) ? { id: "addon-custom", name: strippedName } : null);
    if (addonHit) {
      const tierMatch = rawName.match(/(\d+\s*pcs)/i);
      addOns.push({
        id: addonHit.id,
        name: addonHit.name,
        type: addonHit.type || (/bear/i.test(lowerName) ? "stuffed toy" : "chocolate"),
        brand: addonHit.brand || null,
        size: addonHit.size || null,
        tier: tierMatch ? tierMatch[1] : undefined,
        quantity,
        price: Number(item.price) || addonHit.price || 0,
      });
      continue;
    }

    // Preserve off-catalog / custom inspiration flowers or fillers so the image generator still renders them
    const cleanCustomName = strippedName.replace(/\s*\([^)]*not available[^)]*\)/gi, "").trim();
    if (cleanCustomName) {
      if (/filler|foliage|greenery|leaf|leaves|fern/i.test(fullText)) {
        fillers.push({ id: "filler-custom", name: cleanCustomName, color, quantity, price: unitPrice });
      } else {
        flowers.push({ id: "flower-custom", name: cleanCustomName, color, quantity, price: unitPrice });
      }
    }
  }

  return { items: { flowers, fillers, wrapper, addOns } };
}

// Looks up a unit price from the live shop catalog if Gemini omitted `price` on a draft item
function attachCatalogPrices(draft, inventory) {
  const src = draft?.items && !Array.isArray(draft.items) ? draft.items : draft;
  if (!src || typeof src !== "object") return null;

  const inv = inventory || { flowers: [], fillers: [], wrappers: [], ribbons: [], addons: [] };
  const findPrice = (list, item) => {
    if (item?.price != null) return Number(item.price);
    const byId = list.find((c) => c.id && c.id === item?.id);
    const name = String(item?.name || "").toLowerCase();
    const match = byId || list.find((c) => name && c.name.toLowerCase().includes(name));
    if (!match) return null;
    if (match.price != null) return Number(match.price);
    if (Array.isArray(match.tiers) && match.tiers.length > 0) {
      const optionText = `${item?.tier || ""} ${item?.selectedOption || ""} ${item?.name || ""}`.toLowerCase();
      const pcsMatch = optionText.match(/(\d+)\s*(?:pc|pcs|piece)/i);
      if (pcsMatch) {
        const tier = match.tiers.find((t) => Number(t.pcs) === Number(pcsMatch[1]));
        if (tier?.price != null) return Number(tier.price);
      }
      return Number(match.tiers[0].price) || null;
    }
    return null;
  };

  const enrich = (items, catalogList) =>
    (Array.isArray(items) ? items : items ? [items] : []).map((it) => {
      const price = findPrice(catalogList, it);
      return price != null ? { ...it, price } : it;
    });

  return {
    ...draft,
    items: {
      flowers: enrich(src.flowers, inv.flowers),
      fillers: enrich(src.fillers, inv.fillers),
      wrapper: enrich(src.wrapper, [...inv.wrappers, ...inv.ribbons]),
      addOns: enrich(src.addOns, inv.addons),
    },
  };
}

// Strips accidental internal IDs like "(flower-003)" and guarantees a populated bouquetDraft with prices
function sanitizeSummary(summary, inventory) {
  if (!summary || !Array.isArray(summary.items)) return null;
  const cleanItems = summary.items.map((item) => ({
    ...item,
    name: String(item.name || "")
      .replace(/\s*\((?:flower|filler|wrapper|ribbon|addon)-\d+\)/gi, "")
      .trim(),
    price: Number(item.price) || 0,
  }));

  let bouquetDraft = attachCatalogPrices(summary.bouquetDraft, inventory);
  const hasFlowers = Array.isArray(bouquetDraft?.items?.flowers) && bouquetDraft.items.flowers.length > 0;
  if (!hasFlowers) {
    bouquetDraft = deriveBouquetDraftFromSummary(cleanItems, inventory);
  }

  return {
    ...summary,
    items: cleanItems,
    total: Number(summary.total) || 0,
    bouquetDraft,
  };
}

// Safely extracts and parses JSON from Gemini even if surrounded by extra text or fences
function parseConsultantJson(rawText = "", inventory) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Extract outermost JSON object if the model added prose before/after the braces
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const jsonCandidate =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    const parsed = JSON.parse(jsonCandidate);
    if (parsed && typeof parsed === "object") {
      return {
        ...parsed,
        confirmGenerateImage: Boolean(parsed.confirmGenerateImage),
        summary: sanitizeSummary(parsed.summary, inventory),
      };
    }
  } catch {
    // Never leak raw JSON strings into the chat bubble
    const replyMatch = cleaned.match(/"replyText"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (replyMatch?.[1]) {
      return {
        replyText: replyMatch[1].replace(/\\"/g, '"').replace(/\\n/g, "\n"),
        suggestedTitle: null,
        quickChips: [],
        readyForSummary: false,
        confirmGenerateImage: false,
        summary: null,
      };
    }
  }

  // Only show plain text if it doesn't look like broken JSON
  const looksLikeJson = cleaned.startsWith("{") || /"bouquetDraft"|"readyForSummary"/.test(cleaned);
  return {
    replyText: looksLikeJson
      ? "Let me put those bouquet details together neatly for you! Could you confirm your preferred blooms or colors? 🌸"
      : cleaned,
    suggestedTitle: null,
    quickChips: [],
    readyForSummary: false,
    confirmGenerateImage: false,
    summary: null,
  };
}

function classifyError(error) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "network_error";
  const status = error?.status ?? error?.code;
  const msg = String(error?.message || "").toLowerCase();

  if (status === 429 || /quota|rate.?limit|resource_exhausted/.test(msg)) return "rate_limited";
  if (status === 401 || status === 403 || /api.?key|permission|unauthenticated/.test(msg)) {
    return "auth_error";
  }
  if (/failed to fetch|network|offline|load failed|timeout/.test(msg)) return "network_error";
  return "unavailable";
}

function buildErrorTurn(errorCode, previousInteractionId) {
  const messages = {
    no_key: {
      retryable: false,
      replyText: "Blume AI isn't configured yet (missing VITE_GEMINI_API_KEY) 🌸",
    },
    network_error: {
      retryable: true,
      replyText:
        "I lost connection to the flower shop for a moment 🌸 Please check your internet and tap **Try again**.",
    },
    rate_limited: {
      retryable: true,
      replyText:
        "Blume is helping lots of bouquet makers right now! 🌷 Please wait a few seconds and tap **Try again**.",
    },
    auth_error: {
      retryable: false,
      replyText: "Blume AI is temporarily unable to connect right now 🌸 Please try again later.",
    },
    unavailable: {
      retryable: true,
      replyText: "Blume's brain is a little busy right now ✨ Tap **Try again** in a moment!",
    },
  };

  const info = messages[errorCode] || messages.unavailable;
  return {
    ok: false,
    status: errorCode,
    retryable: info.retryable,
    replyText: info.replyText,
    suggestedTitle: null,
    quickChips: [],
    readyForSummary: false,
    confirmGenerateImage: false,
    summary: null,
    nextInteractionId: previousInteractionId,
  };
}

// ---------- main guided turn handler ----------

// Sends the user's turn to Gemini and returns structured reply, chips, title, and optional bouquet summary
export async function getGuidedBlumeTurn({ userText, previousInteractionId }) {
  if (!ai) return buildErrorTurn("no_key", previousInteractionId);
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return buildErrorTurn("network_error", previousInteractionId);
  }

  const inventory = await loadInventorySafe();
  const systemInstruction = buildConsultantPrompt(inventory);
  let lastErrorCode = "unavailable";

  for (const model of GEMINI_MODELS) {
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userText,
        previous_interaction_id: previousInteractionId,
      });

      if (interaction.output_text) {
        const data = parseConsultantJson(interaction.output_text, inventory);
        const hasValidSummary =
          Boolean(data.readyForSummary) &&
          data.summary &&
          Array.isArray(data.summary.items) &&
          data.summary.items.length > 0;

        return {
          ok: true,
          status: "ok",
          retryable: false,
          replyText: data.replyText || "Tell me a little more about the bouquet you're dreaming of! 🌸",
          suggestedTitle: data.suggestedTitle || null,
          quickChips: Array.isArray(data.quickChips) ? data.quickChips.slice(0, 4) : [],
          readyForSummary: hasValidSummary,
          confirmGenerateImage: Boolean(data.confirmGenerateImage),
          summary: hasValidSummary ? data.summary : null,
          nextInteractionId: interaction.id || previousInteractionId,
        };
      }
    } catch (error) {
      console.warn(`[aiCustomizationService] ${model} failed:`, error?.message);
      lastErrorCode = classifyError(error);
      if (lastErrorCode === "auth_error" || lastErrorCode === "network_error") break;
    }
  }

  return buildErrorTurn(lastErrorCode, previousInteractionId);
}
