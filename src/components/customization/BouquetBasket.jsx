import "./BouquetBasket.css";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const MAX_QTY = 99;

// same order as the steps, so the basket reads the way the bouquet was built
const SECTIONS = [
    { key: "flowers", title: "Flowers" },
    { key: "fillers", title: "Fillers" },
    { key: "wrapper", title: "Wrapper" },
    { key: "addOns",  title: "Add-ons" },
];

// a color can be a plain string ("Pink") or an object ({ name, hex })
const colorName = (c) => (c == null ? "" : typeof c === "string" ? c : c.name ?? c.label ?? "");
// shown with a capital first letter ("pink" and "PINK" both become "Pink"); the stored value isn't changed
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
const colorSwatch = (c) =>
    c != null && typeof c === "object"
        ? c.hex ?? c.swatch ?? c.value ?? colorName(c).toLowerCase()
        : colorName(c).toLowerCase();

// the item's chosen color. becomes a dropdown only when the item has more than one color to pick from
function ColorPill({ item, onChange }) {
    const options = Array.isArray(item.colors) ? item.colors : [];
    const current = item.selectedColor ?? options[0] ?? item.color ?? null;
    const name = colorName(current);
    if (!name) return null;

    const dot = <span className="basket-color__dot" style={{ backgroundColor: colorSwatch(current) }} />;

    if (options.length < 2) {
        return (
            <span className="basket-color">
                {dot}
                <span className="basket-color__name">{capitalize(name)}</span>
            </span>
        );
    }

    return (
        <label className="basket-color">
            {dot}
            <span className="basket-color__name">{capitalize(name)}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
            </svg>
            <select
                className="basket-color__select"
                aria-label={`Color for ${item.name}`}
                value={name}
                onChange={(e) => {
                    const next = options.find((o) => colorName(o) === e.target.value);
                    if (next) onChange(next);
                }}
            >
                {options.map((o) => (
                    <option key={colorName(o)} value={colorName(o)}>{capitalize(colorName(o))}</option>
                ))}
            </select>
        </label>
    );
}

// tiers (add-on chocolates): [{ pcs | size, price }]. same key/label rules as the item drawer
const tierKey = (t) => String(t.pcs ?? t.size ?? "");
const tierLabel = (t) => (t.pcs != null ? `${t.pcs} pcs` : capitalize(String(t.size ?? "")));

// the item's chosen tier, in the same pill as the color. a dropdown when there is more than one tier.
// picking one hands back everything that changes with it: the tier key (stored in selectedColor), its price and its label
function TierPill({ item, onChange }) {
    const tiers = item.tiers ?? [];
    const current = tiers.find((t) => tierKey(t) === item.selectedColor) ?? tiers[0];
    if (!current) return null;

    const pick = (t) => onChange({ selectedColor: tierKey(t), price: t.price, tier: tierLabel(t) });

    if (tiers.length < 2) {
        return (
            <span className="basket-color">
                <span className="basket-color__name">{tierLabel(current)}</span>
            </span>
        );
    }

    return (
        <label className="basket-color">
            <span className="basket-color__name">{tierLabel(current)}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
            </svg>
            <select
                className="basket-color__select"
                aria-label={`Tier for ${item.name}`}
                value={tierKey(current)}
                onChange={(e) => {
                    const next = tiers.find((t) => tierKey(t) === e.target.value);
                    if (next) pick(next);
                }}
            >
                {tiers.map((t) => (
                    <option key={tierKey(t)} value={tierKey(t)}>{tierLabel(t)}</option>
                ))}
            </select>
        </label>
    );
}

// minus at 1 removes the item
function QtyStepper({ item, qty, onChange, onRemove }) {
    return (
        <div className="basket-qty" role="group" aria-label={`Quantity of ${item.name}`}>
            <button
                type="button"
                className="basket-qty__btn"
                aria-label={qty <= 1 ? `Remove ${item.name}` : `Decrease ${item.name}`}
                onClick={() => (qty <= 1 ? onRemove() : onChange(qty - 1))}
            >
                −
            </button>
            <span className="basket-qty__value" aria-live="polite">{qty}</span>
            <button
                type="button"
                className="basket-qty__btn"
                aria-label={`Increase ${item.name}`}
                disabled={qty >= MAX_QTY}
                onClick={() => onChange(qty + 1)}
            >
                +
            </button>
        </div>
    );
}

// items: the draft's items, { flowers: [], fillers: [], wrapper: [], addOns: [] }
// onOpenItem(key, item): tapping an image opens that item's drawer
// onChangeQty(key, item, qty) / onChangeColor(key, item, color)
// onChangeTier(key, item, patch): for tiered add-ons (chocolates). patch = { selectedColor, price, tier } to merge into the item
// onRemove(key, item): the parent decides whether to ask "are you sure?" first
export default function BouquetBasket({ items, onOpenItem, onChangeQty, onChangeColor, onChangeTier, onRemove }) {
    return (
        <section className="basket" aria-label="My Bouquet Basket">
            <header className="basket__head">
                <h2 className="basket__title">My Bouquet Basket</h2>
                <p className="basket__hint">Tap image for more details</p>
            </header>

            <div className="basket__scroll">
                {SECTIONS.map(({ key, title }) => {
                    const list = items[key] ?? [];
                    return (
                        <section key={key} className="basket-section">
                            <h3 className="basket-section__title">{title}</h3>

                            {list.length === 0 ? (
                                <p className="basket-section__empty">Nothing added.</p>
                            ) : (
                                <ul className="basket-list">
                                    {list.map((item) => {
                                        const qty = item.quantity ?? 1;
                                        return (
                                            <li key={item.id} className="basket-item">
                                                <button
                                                    type="button"
                                                    className="basket-item__img"
                                                    aria-label={`View details for ${item.name}`}
                                                    onClick={() => onOpenItem(key, item)}
                                                >
                                                    <img src={item.image} alt="" />
                                                </button>

                                                <div className="basket-item__info">
                                                    <p className="basket-item__name">{item.name}</p>
                                                    {item.tiers?.length > 0 ? (
                                                        <TierPill
                                                            item={item}
                                                            onChange={(patch) => onChangeTier(key, item, patch)}
                                                        />
                                                    ) : (
                                                        <ColorPill
                                                            item={item}
                                                            onChange={(color) => onChangeColor(key, item, color)}
                                                        />
                                                    )}
                                                </div>

                                                <div className="basket-item__side">
                                                    {item.price != null && (
                                                        <p className="basket-item__price">{peso.format(item.price)}</p>
                                                    )}
                                                    {key === "wrapper" ? (
                                                        // wrappers are picked without a quantity
                                                        <button
                                                            type="button"
                                                            className="link basket-item__remove"
                                                            onClick={() => onRemove(key, item)}
                                                        >
                                                            Remove
                                                        </button>
                                                    ) : (
                                                        <QtyStepper
                                                            item={item}
                                                            qty={qty}
                                                            onChange={(n) => onChangeQty(key, item, n)}
                                                            onRemove={() => onRemove(key, item)}
                                                        />
                                                    )}
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    );
                })}
            </div>
        </section>
    );
}