import { useLayoutEffect, useRef, useState } from "react";
import backIcon from "../assets/icons/back.svg";
import downloadIcon from "../assets/icons/download.svg";
import { peso, itemsOf, hasPrices, lineTotalOf, totalOf } from "../data/bouquet";
import { priceLineOf } from "../data/presetBouquets";
import Icon from "../components/Icon";
import Toast from "../components/Toast";
import { toPng } from "html-to-image";
import { downloadImage } from "../services/downloadImage";
import { proxiedImage } from "../services/proxiedImage";
import "./DownloadTemplate.css";


const SHEET_W = 627;
// sheet rows: bouquet 506 + customer 191 + notes 114 = 811 when everything is filled in.
// A row that is left blank is dropped; a row grows if its content is taller.
const ROW_MAIN = 506;
const ROW_CUSTOMER = 191;
const ROW_NOTES = 114;

const GROUPS = [
  { key: "flowers", label: "Flowers" },
  { key: "fillers", label: "Fillers" },
  { key: "wrapper", label: "Wrap" },
  { key: "addOns", label: "Add-ons" },
];

const labelOf = (item) => (item.quantity ? `${item.name} (${item.quantity})` : item.name);

/**
 * details: { fullName, email, contact, address, notes } from DetailsForm.
 * onDownload: optional, called after the image has been saved.
 */
export default function DownloadTemplate({
  imageSrc = null,
  bouquet = null,
  details = {},
  priceLine = null,          // e.g. "₱799.00", for bouquets that have no item breakdown
  onBack,
  onDownload = () => {},
}) {
  const stageRef = useRef(null);
  const sheetRef = useRef(null);      // the node to export
  const [scale, setScale] = useState(0.5);

  const contactLine = [details.email, details.contact].filter(Boolean).join("  |  ");
  // sections with nothing filled in are left off the sheet
  const hasCustomer = Boolean(details.fullName || contactLine || details.address);
  const hasNotes = Boolean(details.notes);
  // preset bouquets and liked designs come with a price line (App sets it only for those),
  // and have no real item list, so the sheet shows just the price for them
  // (a preset is recognised by its own shape, so this works even if App does not pass priceLine)
  const isPreset = Boolean(bouquet?.tierType) || Array.isArray(bouquet?.tiers);
  const priceOnly =
    isPreset ||
    Boolean(priceLine) ||
    (!hasPrices(bouquet) && GROUPS.every(({ key }) => itemsOf(bouquet, key).length === 0));
  const shownPrice = priceLine ?? priceLineOf(bouquet) ?? "Price not available yet";
  const rows = `minmax(${ROW_MAIN}px, auto)${hasCustomer ? ` ${ROW_CUSTOMER}px` : ""}${
    hasNotes ? ` minmax(${ROW_NOTES}px, auto)` : ""
  }`;
  const [sheetH, setSheetH] = useState(ROW_MAIN + ROW_CUSTOMER + ROW_NOTES);   // measured below
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const handleDownload = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await document.fonts?.ready;                     // make sure the font is loaded
      const bg =
        getComputedStyle(document.documentElement).getPropertyValue("--COLOR-BG").trim() || "#ffffff";
      const dataUrl = await toPng(sheetRef.current, {
        width: SHEET_W,
        height: sheetH,
        pixelRatio: 2,                                 // sharper image
        cacheBust: false,                              // a signed S3 url breaks if a query is added
        backgroundColor: bg,
        style: { transform: "none" },                  // full size, not the scaled-down preview
      });
      await downloadImage(dataUrl, "fleur-bouquet-details");
      onDownload?.();
    } catch (err) {
      console.error("Export failed:", err);
      setSaveError("Couldn't create the image. Please try again.");
    } finally {
      setSaving(false);
    }
  };


  // the sheet's real height (rows can grow), used for the preview scale and the export
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const measure = () => setSheetH(sheet.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sheet);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = stageRef.current;
    const update = () =>
      setScale(Math.min(el.clientWidth / SHEET_W, el.clientHeight / sheetH));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheetH]);


  return (
    <main className="dl-page">
      <Toast message={saveError} onClose={() => setSaveError("")} />

      <header className="dl-top">
        {onBack && (
          <button type="button" className="dl-back" onClick={onBack}>
            <img src={backIcon} alt="" width="20" height="20" /> Back
          </button>
        )}
      </header>

      <div className="dl-stage" ref={stageRef}>
        <div className="dl-fit" style={{ width: SHEET_W * scale, height: sheetH * scale }}>
          <div
            className="sheet"
            ref={sheetRef}
            style={{ width: SHEET_W, gridTemplateRows: rows, transform: `scale(${scale})` }}
          >
            <div className="sheet__main">
              <div className="sheet__photo">
                <img src={proxiedImage(imageSrc)} alt="Your finished bouquet design" />
              </div>

              <div className="sheet__details">
                <h2 className="sheet__heading">{priceOnly ? "Bouquet Price" : "Bouquet Details"}</h2>

                {priceOnly ? (
                  <section className="sheet__group">
                    <p className="sheet__total">{shownPrice}</p>
                  </section>
                ) : (
                  <>
                {GROUPS.map(({ key, label }) => {
                  const items = itemsOf(bouquet, key);
                  return (
                    <section key={key} className="sheet__group">
                      <h3>{label}</h3>
                      {items.length ? (
                        items.map((item) => (
                          <div key={item.name} className="sheet__item">
                            <p className="sheet__row">
                              <span>{labelOf(item)}</span>
                              <span>{peso.format(lineTotalOf(item, bouquet) ?? 0)}</span>
                            </p>
                            {item.variants?.length > 0 && (
                              <ul>
                                {item.variants.map((v) => (
                                  <li key={v.label}>{v.label} ({v.quantity})</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))
                      ) : (
                        <p className="sheet__none">None</p>
                      )}
                    </section>
                  );
                })}

                <section className="sheet__group">
                  <h3>Total Estimated Price</h3>
                  <p className="sheet__total">{peso.format(totalOf(bouquet))}</p>
                </section>
                  </>
                )}
              </div>
            </div>

            {hasCustomer && (
              <div className="sheet__customer">
                <h2 className="sheet__heading">Customer Details</h2>
                {details.fullName && <p className="sheet__name">{details.fullName}</p>}
                {contactLine && <p>{contactLine}</p>}
                {details.address && <p className="sheet__address">{details.address}</p>}
              </div>
            )}

            {hasNotes && (
              <div className="sheet__notes">
                <h3>Additional Notes</h3>
                <p>{details.notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="dl-footer">
        <button type="button" className="btn dl-download" onClick={handleDownload} disabled={saving}>
          <Icon src={downloadIcon} /> {saving ? "Preparing..." : "Download Image"}
        </button>
      </div>
    </main>
  );
}