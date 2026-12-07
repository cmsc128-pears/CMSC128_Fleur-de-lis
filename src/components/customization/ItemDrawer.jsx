import { useState } from "react";
import useDragToClose from "../../services/useDragtoClose";
import "./ItemDrawer.css";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

const titleCase = (v) => v.split(/[-\s]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

// most color names work directly as CSS colors. add overrides here for any that don't (e.g. peach)
const SWATCHES = { cream: "#FFFDD0", peach: "#FFDAB9" };

// tiers: [{ pcs, price }] or [{ size, price }] (add-on chocolates). each one gets a key and a label
const tierKey = (t) => String(t.pcs ?? t.size ?? "");
const tierLabel = (t) => (t.pcs != null ? `${t.pcs} pcs` : titleCase(String(t.size ?? "")));

// item: { id, name, description, tags, colors, stock, price?, image, soldOut? }  (price is optional, e.g. wrappers have none)
//   soldOut: the drawer still opens so people can read the details and colors, but it can't be added.
//   if it is already in the bouquet, the only action left is to remove it
//   tiers (optional): [{ pcs | size, price }]. shown as "Pick a Tier" in place of colors. the price follows the picked tier,
//   and onSave gets a copy of the item with that tier's price (and `tier` label). the tier key travels in the `color` slot
//   tags is display only. colors (array of lowercase names) is selectable; items without it get no Colors section
// initialQty: quantity already in the bouquet (null = not added yet)
// initialColor: color already chosen for that bouquet entry (null = none yet)
// onSave(item, qty, color): add or update in the bouquet
// onRemove(item): called when an already-added item is saved with quantity 0
// isGuest: guests cannot favorite, so the heart is hidden
// showQuantity: false hides the quantity stepper (e.g. wrappers). the item is added once, with quantity 1
export default function ItemDrawer({ item, initialQty, initialColor = null, onSave, onRemove, onClose, isGuest = false, showQuantity = true }) {
    const colors = item.colors ?? [];
    const [qty, setQty]           = useState(initialQty ?? 1);
    const tiers = item.tiers ?? [];
    // the picker holds colors, or tier keys when the item has tiers instead of colors
    const options = colors.length ? colors : tiers.map(tierKey);
    const [color, setColor]       = useState(options.includes(initialColor) ? initialColor : options[0] ?? null);
    const tier = tiers.find((t) => tierKey(t) === color) ?? null;
    const price = tier ? tier.price : item.price;
    const [favorite, setFavorite] = useState(false); // TEMP: local only, hook up to saved favorites later
    const isAdded = initialQty !== null;
    const soldOut = item.soldOut === true;
    const blockedAdd = soldOut && !isAdded;     // out of stock and not in the bouquet: nothing to save
    const removeOnly = soldOut && isAdded;      // out of stock but already in the bouquet: can only be removed
    // short description: tags wrap and fill the space under it. long (over 40 chars): one swipeable line
    const oneLine = (item.description ?? "").length > 40;

    // drag the grip down to close
    const { gripProps, sheetStyle, backdropStyle, isDragging } = useDragToClose(onClose);

    // quantity 0 on an added item removes it from the bouquet.
    const isRemoving = removeOnly || (isAdded && (qty === 0 || (!showQuantity && color === (initialColor ?? null))));
    const canSave = !blockedAdd && (qty > 0 || isAdded);

    const handleSave = () => {
        if (isRemoving) onRemove(item);
        else onSave(tier ? { ...item, price: tier.price, tier: tierLabel(tier) } : item, qty, color);
        onClose();
    };

    return (
        <>
            <div
                className="item-drawer__backdrop"
                style={backdropStyle}
                onClick={onClose}
            />
            <section
                className={`item-drawer${isDragging ? " is-dragging" : ""}`}
                style={sheetStyle}
                role="dialog"
                aria-label={item.name}
            >
                <button
                    type="button"
                    className="item-drawer__grip"
                    aria-label="Close"
                    {...gripProps}
                >
                    <span className="item-drawer__pill" aria-hidden="true" />
                </button>

                {/* only this part scrolls. the grip above and the actions below stay put */}
                <div className="item-drawer__scroll">
                    <div className="item-drawer__top">
                        <div className={`item-drawer__img${soldOut ? " is-sold-out" : ""}`}>
                            <img src={item.image} alt="" />
                        </div>

                        <div className="item-drawer__info">
                            <h2 className="item-drawer__name">{item.name}</h2>
                            <p className="item-drawer__desc">{item.description}</p>

                            {/* Tag pills moved here, header removed */}
                            {item.tags?.length > 0 && (
                                <ul className={`item-drawer__tags${oneLine ? " is-one-line" : ""}`}>
                                    {item.tags.map((t) => (
                                        <li key={t} className="item-drawer__tag">{t}</li>
                                    ))}
                                </ul>
                            )}

                            {/* colors at the bottom of the info column */}
                            <section className="item-drawer__meta">
                                {colors.length > 0 && (
                                    <>
                                        <h3 className="item-drawer__tags-title">
                                            Pick a Color:
                                            <span className="item-drawer__picked">{color ? titleCase(color) : ""}</span>
                                        </h3>
                                        <div className="item-drawer__colors" role="radiogroup" aria-label="Choose a color">
                                            {colors.map((c) => (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={color === c}
                                                    aria-label={titleCase(c)}
                                                    className="item-drawer__color"
                                                    onClick={() => setColor(c)}
                                                >
                                                    <span
                                                        className="item-drawer__swatch"
                                                        style={{ background: SWATCHES[c] ?? c }}
                                                        aria-hidden="true"
                                                    />
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                                {colors.length === 0 && tiers.length > 0 && (
                                    <>
                                        <h3 className="item-drawer__tags-title">Pick a Tier:</h3>
                                        <div className="item-drawer__tiers" role="radiogroup" aria-label="Choose a tier">
                                            {tiers.map((t) => (
                                                <button
                                                    key={tierKey(t)}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={color === tierKey(t)}
                                                    className="item-drawer__tier"
                                                    onClick={() => setColor(tierKey(t))}
                                                >
                                                    {tierLabel(t)}
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </section>
                        </div>
                    </div>

                    {/* Price and quantity moved below colors */}
                    {(price != null || (showQuantity && !soldOut)) && (
                    <div className="item-drawer__buy">
                        {price != null && (
                            <span className="item-drawer__price">{peso.format(price * qty)}</span>
                        )}
                        {showQuantity && !soldOut && (
                        <div className="item-drawer__qty">
                            <button
                                type="button"
                                aria-label="Decrease quantity"
                                disabled={qty <= 0}
                                onClick={() => setQty((q) => q - 1)}
                            >
                                −
                            </button>
                            <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                aria-label="Quantity"
                                value={qty}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                    const v = e.target.value.replace(/\D/g, "");
                                    setQty(v === "" ? 0 : Math.min(Number(v), 999));
                                }}
                            />
                            <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => setQty((q) => q + 1)}
                            >
                                +
                            </button>
                        </div>
                        )}
                    </div>
                    )}
                </div>

                <div className="item-drawer__actions">
                    {!isGuest && (
                        <button
                            type="button"
                            className={`item-drawer__heart${favorite ? " is-on" : ""}`}
                            aria-pressed={favorite}
                            aria-label="Favorite"
                            onClick={() => setFavorite((f) => !f)}
                        >
                            <svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true">
                                <path
                                    d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                                    fill="currentColor"
                                    stroke="currentColor"
                                    strokeWidth="1"
                                    fillOpacity={favorite ? 1 : 0.35}
                                />
                            </svg>
                        </button>
                    )}

                    <button
                        type="button"
                        className="btn item-drawer__add"
                        disabled={!canSave}
                        onClick={handleSave}
                    >
                        {isRemoving ? "Remove from Bouquet" : blockedAdd ? "Out of stock" : isAdded ? "Update Bouquet" : "Add to Bouquet"}
                    </button>
                </div>
            </section>
        </>
    );
}