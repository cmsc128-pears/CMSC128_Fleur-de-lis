import { useCallback, useEffect, useRef, useState } from "react";
import bookmarkIcon from "../assets/icons/bookmark.svg";
import chevronIcon from "../assets/icons/down-chevron.svg";
import downloadIcon from "../assets/icons/download.svg";
import { peso, itemsOf, hasPrices, lineTotalOf, totalOf } from "../data/bouquet";
import Icon from "../components/Icon";
import LoginPrompt from "../components/pop-up/LoginPrompt";
import { saveDesign } from "../services/designService";
import { downloadImage } from "../services/downloadImage";
import { makePermanentImageUrl } from "../services/persistImage";
import { generateBouquetImage } from "../services/bouquetImageGenerator";
import { consumeImageCredit, getDailyLimit, watchImageQuota } from "../services/quotaService";
import useUserProfile from "../services/userUserProfile";
import "./Preview.css";

// the main button already downloads the plain image, so the dropdown only lists the other option
const DOWNLOAD_OPTIONS = [
  { id: "details", label: "Download as image with details" },
];

const CATEGORIES = [
  { key: "flowers", label: "Flowers" },
  { key: "fillers", label: "Fillers" },
  { key: "wrapper", label: "Wrapper" },
  { key: "addOns", label: "Add-ons" },
];

// "pink" / "PINK" -> "Pink"
const sentenceCase = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : "");

// price of ONE piece: the unit price if the item has one, otherwise the line total / quantity
const unitPriceOf = (item, lineTotal) => {
  const unit = item.unitPrice ?? item.price;
  if (unit != null && Number(unit) === Number(unit)) return Number(unit);
  return lineTotal != null ? lineTotal / (Number(item.quantity) || 1) : null;
};

// the name column of a receipt row, e.g. "Pink Rose" (color capitalized, tier / size in parentheses)
const formatItem = (item) => {
  const tierLabel = item.tier || item.selectedOption || "";
  const rawColor = tierLabel ? "" : item.selectedColor || item.color || "";
  const color = sentenceCase(Array.isArray(rawColor) ? rawColor[0] || "" : rawColor);
  const name = item.name || "Item";
  const hasColor = color && name.toLowerCase().includes(color.toLowerCase());
  const label = !color || hasColor ? name : `${color} ${name}`;
  const optionSuffix =
    tierLabel && !label.toLowerCase().includes(tierLabel.toLowerCase()) ? ` (${tierLabel})` : "";
  return `${label}${optionSuffix}`;
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Removes undefined values so Firestore addDoc never rejects an item payload
function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, stripUndefined(v)])
    );
  }
  return value;
}

function buildDesignName(bouquet) {
  const explicit = bouquet?.summary?.title || bouquet?.title || bouquet?.name;
  if (explicit) return String(explicit).slice(0, 120);
  const firstFlower = itemsOf(bouquet, "flowers")[0];
  if (firstFlower?.name) return `${firstFlower.name} Bouquet`.slice(0, 120);
  return "Custom Bouquet";
}

function buildDesignPayload(bouquet, imageUrl) {
  const wrappers = itemsOf(bouquet, "wrapper");
  const isRibbon = (item) =>
    String(item?.id || "").startsWith("ribbon") ||
    ["plain", "metallic", "design", "sheer"].includes(String(item?.type || "").toLowerCase()) ||
    /ribbon/i.test(String(item?.name || ""));

  const wrapperItem = wrappers.find((w) => !isRibbon(w));
  const ribbonItem = wrappers.find(isRibbon) || itemsOf(bouquet, "ribbon")[0];

  return {
    name: buildDesignName(bouquet),
    imageUrl,
    presetBouquetId: bouquet?.id || null,
    items: {
      flowers: stripUndefined(itemsOf(bouquet, "flowers")),
      fillers: stripUndefined(itemsOf(bouquet, "fillers")),
      wrapperId: wrapperItem?.id || null,
      ribbonId: ribbonItem?.id || null,
      addOns: stripUndefined(itemsOf(bouquet, "addOns")),
    },
    totalPrice: hasPrices(bouquet) ? totalOf(bouquet) : null,
    isPublic: true,
  };
}

// the estimated total, or (if the items have no prices yet) a count of what's in it
function summarize(bouquet) {
  if (hasPrices(bouquet)) return `Estimated total: ${peso.format(totalOf(bouquet))}`;

  const flowers = itemsOf(bouquet, "flowers").reduce((sum, f) => sum + (f.quantity ?? 1), 0);
  const fillers = itemsOf(bouquet, "fillers").length;
  const wrapper = itemsOf(bouquet, "wrapper")[0];
  const addOns = itemsOf(bouquet, "addOns").length;

  const parts = [];
  if (flowers) parts.push(plural(flowers, "flower"));
  if (fillers) parts.push(plural(fillers, "filler"));
  if (wrapper) parts.push(wrapper.name);
  if (addOns) parts.push(plural(addOns, "add-on"));
  return parts.length ? parts.join(" · ") : "No details yet";
}

/**
 * imageSrc: pre-generated bouquet image (from Create with Blume or preset catalog).
 *           If omitted (e.g. coming from Manual Customization), Preview generates one via SiliconFlow.
 * bouquet: real customization draft (`{ items: { flowers, fillers, wrapper, addOns } }` or flat).
 * priceLine: optional one-line price (e.g. "₱799.00"). When given, the summary shows only the
 *            price, with no dropdown of items. Used for preset bouquets and liked designs, which have
 *            no itemized breakdown to list.
 */
export default function Preview({
  imageSrc = null,
  bouquet = null,
  isGuest = false,
  onImageReady = () => {},
  onSaveDesign = () => {},
  onSaveImage,                        // optional override; by default the image is downloaded
  onDownloadWithDetails = () => {},   // opens the details form
  priceLine = null,
}) {
  const { profile, loading: profileLoading } = useUserProfile();
  const userUid = profile?.uid;
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [noticeModal, setNoticeModal] = useState(null);
  const [genError, setGenError] = useState("");
  const [quota, setQuota] = useState(() => ({ used: 0, max: getDailyLimit(isGuest) }));
  const [quotaReady, setQuotaReady] = useState(false);

  const downloadRef = useRef(null);
  const detailsRef = useRef(null);
  const requestedRef = useRef(false);

  const activeImage = imageSrc || generatedUrl;
  const showPrices = hasPrices(bouquet);

  // Subscribe to the collective daily image quota shared across Manual Customization & Create with Blume
  useEffect(() => {
    if (profileLoading) return;
    return watchImageQuota(userUid, isGuest, (nextQuota) => {
      setQuota(nextQuota);
      setQuotaReady(true);
    });
  }, [userUid, profileLoading, isGuest]);

  // Generates a real 3:4 SiliconFlow preview when coming from Manual Customization (no imageSrc yet)
  const runImageGeneration = useCallback(async () => {
    if (!bouquet || imageSrc) return;
    if (quota.used >= quota.max) {
      setNoticeModal("tokens");
      setGenError(
        isGuest
          ? "You've used your 1 free token as a guest. Log in for 5 daily tokens."
          : `You've used all ${quota.max} of ${quota.max} daily tokens. Tokens refresh at 12:00 AM.`
      );
      return;
    }

    setIsGenerating(true);
    setGenError("");

    try {
      const result = await generateBouquetImage(bouquet);
      if (!result.ok) {
        setGenError(result.errorMessage || "Couldn't generate preview. Please try again.");
        return;
      }

      setGeneratedUrl(result.imageUrl);
      onImageReady(result.imageUrl);
      setQuota((q) => ({ ...q, used: Math.min(q.used + 1, q.max) }));
      void consumeImageCredit(userUid, isGuest);
    } catch {
      setGenError("Something went wrong while generating your preview. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  }, [bouquet, imageSrc, quota.used, quota.max, isGuest, userUid, onImageReady]);

  // Auto-generate once when entering Preview after confirming in ReviewManual
  useEffect(() => {
    if (profileLoading || !quotaReady || imageSrc || !bouquet || requestedRef.current) return;
    requestedRef.current = true;
    void runImageGeneration();
  }, [profileLoading, quotaReady, imageSrc, bouquet, runImageGeneration]);

  const handleDownload = () => {
    if (!activeImage) return;
    if (onSaveImage) onSaveImage();
    else downloadImage(activeImage, "fleur-bouquet");
  };

  const handleSaveDesign = async () => {
    if (isSaving || !activeImage) return;
    if (isSaved) {                       // tapped again on the same screen
      setNoticeModal("alreadySaved");
      return;
    }
    if (isGuest || !userUid) {
      setNoticeModal("guestSave");
      return;
    }

    setIsSaving(true);
    try {
      const permanentImage = await makePermanentImageUrl(activeImage);
      const saved = await saveDesign(userUid, buildDesignPayload(bouquet, permanentImage));
      setIsSaved(true);
      if (saved.alreadySaved) {          // this exact design is already in Your Designs
        setNoticeModal("alreadySaved");
      } else {
        setNoticeModal("saved");
        onSaveDesign(saved);
      }
    } catch (err) {
      console.error("[Preview] Failed to save design:", err);
      setNoticeModal("saveError");
    } finally {
      setIsSaving(false);
    }
  };

  const handlers = { image: handleDownload, details: onDownloadWithDetails };

  // close either popover on outside tap or Escape
  useEffect(() => {
    if (!menuOpen && !detailsOpen) return;
    const onPointerDown = (e) => {
      if (menuOpen && !downloadRef.current?.contains(e.target)) setMenuOpen(false);
      if (detailsOpen && !detailsRef.current?.contains(e.target)) setDetailsOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setDetailsOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen, detailsOpen]);

  const choose = (id) => {
    setMenuOpen(false);
    handlers[id]?.();
  };

  return (
    <main className="preview-page">
      <h1 className="preview-title">
        {isGenerating ? "Designing your bouquet..." : "Your design is finished!"}
      </h1>

      <div className="preview-stage">
        <div className="preview-frame">
          {isGenerating ? (
            <div className="preview-frame-loading" role="status" aria-label="Designing your bouquet">
              <span>Designing your bouquet preview... 🌸</span>
            </div>
          ) : activeImage ? (
            <img src={activeImage} alt="Your finished bouquet design" />
          ) : genError ? (
            <div className="preview-frame-error">
              <p>{genError}</p>
              {quota.used < quota.max && (
                <button type="button" className="btn" onClick={runImageGeneration}>
                  ↻ Try again
                </button>
              )}
            </div>
          ) : (
            <div className="preview-frame-empty" />
          )}
        </div>
      </div>

      {priceLine != null ? (
        <section className="summary">
          <div className="summary__toggle summary__toggle--static">
            <span className="summary__text">
              <span className="summary__title">Price</span>
              <span className="summary__line">{priceLine}</span>
            </span>
          </div>
        </section>
      ) : (
      <section className="summary" ref={detailsRef}>
        <button
          type="button"
          className="summary__toggle"
          aria-expanded={detailsOpen}
          aria-controls="bouquet-details"
          onClick={() => setDetailsOpen((o) => !o)}
        >
          <span className="summary__text">
            <span className="summary__title">Bouquet details</span>
            <span className="summary__line">{summarize(bouquet)}</span>
          </span>
          <span className={`summary__chevron${detailsOpen ? " is-open" : ""}`}>
            <Icon src={chevronIcon} size={20} />
          </span>
        </button>

        {detailsOpen && (
          <div id="bouquet-details" className="summary__panel">
            <ul className="summary__list">
              {CATEGORIES.map(({ key, label }) => {
                const items = itemsOf(bouquet, key);
                return (
                  <li key={key} className="summary__row">
                    <h2 className="summary__label">{label}</h2>
                    {items.length ? (
                      <div className="summary__items">
                        {items.map((item, idx) => {
                          const linePrice = lineTotalOf(item, bouquet);
                          return (
                            <p key={item.id || `${item.name}_${idx}`} className="summary__item">
                              <span className="summary__name">{formatItem(item)}</span>
                              {showPrices && (
                                <span className="summary__num">
                                  {linePrice != null ? peso.format(linePrice) : "—"}
                                </span>
                              )}
                              <span className="summary__sub">
                                {showPrices && unitPriceOf(item, linePrice) != null
                                  ? `${peso.format(unitPriceOf(item, linePrice))} × ${item.quantity ?? 1}`
                                  : `Qty ${item.quantity ?? 1}`}
                              </span>
                            </p>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="summary__items summary__items--none">None</p>
                    )}
                  </li>
                );
              })}
            </ul>

            {showPrices && (
              <p className="summary__total">
                <span>Total Estimated Price</span>
                <span>{peso.format(totalOf(bouquet))}</span>
              </p>
            )}
          </div>
        )}
      </section>
      )}

      <div className="save-actions">
        <div className="download" ref={downloadRef}>
          <div className="btn-split">
            <button
              type="button"
              className="btn btn-split__main"
              disabled={!activeImage || isGenerating}
              onClick={handleDownload}
            >
              <Icon src={downloadIcon} /> Download Design
            </button>
            <button
              type="button"
              className="btn btn-split__toggle"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="More download options"
              disabled={!activeImage || isGenerating}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span className={`btn-split__chevron${menuOpen ? " is-open" : ""}`}>
                <Icon src={chevronIcon} size={20} />
              </span>
            </button>
          </div>

          {menuOpen && (
            <ul className="download__menu" role="menu">
              {DOWNLOAD_OPTIONS.map((opt) => (
                <li key={opt.id} role="none">
                  <button type="button" role="menuitem" onClick={() => choose(opt.id)}>
                    {opt.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          className="btn btn-save"
          disabled={isGenerating || isSaving || !activeImage}
          onClick={handleSaveDesign}
        >
          <Icon src={bookmarkIcon} />{" "}
          {isSaved ? "Saved to Your Designs" : isSaving ? "Saving..." : "Save to Your Designs"}
        </button>
      </div>

      <p className="preview-disclaimer">
        <strong>Disclaimer:</strong> This is an AI-generated image for illustration purposes only.
        Actual product may vary.
      </p>

      {noticeModal === "saved" && (
        <LoginPrompt
          title="Saved to Your Designs!"
          lead={
            <>
              Your bouquet has been saved to <strong>Your Designs</strong> in your profile so you
              can revisit it anytime.
            </>
          }
          buttonLabel="OK"
          onClose={() => setNoticeModal(null)}
        />
      )}

      {noticeModal === "alreadySaved" && (
        <LoginPrompt
          title="Already saved"
          lead={
            <>
              This design has already been saved to <strong>Your Designs</strong>.
            </>
          }
          buttonLabel="OK"
          onClose={() => setNoticeModal(null)}
        />
      )}

      {noticeModal === "guestSave" && (
        <LoginPrompt
          title="Log in to save designs"
          lead={
            <>
              Log in or create an account to save your bouquet to <strong>Your Designs</strong> in
              your profile.
            </>
          }
          buttonLabel="OK"
          onClose={() => setNoticeModal(null)}
        />
      )}

      {noticeModal === "saveError" && (
        <LoginPrompt
          title="Couldn't save design"
          lead="Something went wrong while saving your bouquet. Please try again in a moment."
          buttonLabel="OK"
          onClose={() => setNoticeModal(null)}
        />
      )}

      {noticeModal === "tokens" && (
        <LoginPrompt
          title={isGuest ? "You've used your free token" : "You've used up all your tokens today"}
          lead={
            isGuest ? (
              <>
                Log in or sign up to get <strong>5 daily tokens</strong> and start another round of
                creativity.
              </>
            ) : (
              <>
                Take a little break and come back <strong>tomorrow</strong> at{" "}
                <strong>12:00 AM</strong> to start another round of creativity.
              </>
            )
          }
          buttonLabel="OK"
          onClose={() => setNoticeModal(null)}
        />
      )}
    </main>
  );
}