import { useEffect, useRef, useState } from "react";
import useDragToClose from "../../services/useDragtoClose";
import { PRICE_STEP } from "../../services/priceFilter";
import "./FilterDrawer.css";

const COLLAPSED_COUNT = 3;   // chips shown per section before "view all"

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

/* ---------- section icons (stroke = currentColor) ---------- */
const svgProps = {
    width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
    strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
};

const CalendarIcon = () => (
    <svg {...svgProps}>
        <rect x="3.5" y="5" width="17" height="15" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
);

const SmileIcon = () => (
    <svg {...svgProps}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8M9 10h.01M15 10h.01" />
    </svg>
);

const FlowerIcon = () => (
    <svg {...svgProps}>
        <circle cx="12" cy="12" r="2.5" />
        <path d="M12 9.5c-2.2-1.6-2.4-5 0-6 2.4 1 2.2 4.4 0 6zM14.4 11.2c.8-2.6 4-3.7 5.6-1.7-.8 2.4-4.1 3.3-5.6 1.7zM13.5 14.1c2.7.1 4.4 3 2.9 5-2.5-.1-3.9-3.2-2.9-5zM10.5 14.1c1 1.8-.4 4.9-2.9 5-1.5-2-.2-4.9 2.9-5zM9.6 11.2c-1.5 1.6-4.8.7-5.6-1.7 1.6-2 4.8-.9 5.6 1.7z" />
    </svg>
);

const TagIcon = () => (
    <svg {...svgProps}>
        <path d="M3 8a2 2 0 0 1 2-2h10.5l5.5 6-5.5 6H5a2 2 0 0 1-2-2z" />
        <circle cx="15.5" cy="12" r="1.3" />
    </svg>
);

// icon per filter group key. groups not listed here get no icon
const ICONS = { occasion: CalendarIcon, mood: SmileIcon, flowers: FlowerIcon };

/*
    groups       [{ key, title, options: [{ value, label }] }]  same shape as Catalog.js filterGroups
    search       the page's current { query, filters, price }
    bounds       { min, max } slider ends, from priceBoundsOf()
    countFor(s)  how many bouquets a search would show (so the button can say "No matches")
    onApply(s)   called with the next search on Show Results
    onClose()    close without applying
*/
export default function FilterDrawer({ groups, search, bounds, countFor, onApply, onClose }) {
    const emptyFilters = Object.fromEntries(groups.map((g) => [g.key, []]));

    // draft copies of the page's picks. only sections shown here are edited
    const [filters, setFilters] = useState(() => ({ ...emptyFilters, ...search.filters }));
    const [lo, setLo] = useState(search.price?.min ?? bounds.min);
    const [hi, setHi] = useState(search.price?.max ?? bounds.max);
    const [expanded, setExpanded] = useState(() => new Set());

    const isFullRange = lo <= bounds.min && hi >= bounds.max;
    const draft = { ...search, filters, price: isFullRange ? null : { min: lo, max: hi } };
    const count = countFor(draft);
    const isClear = isFullRange && groups.every((g) => (filters[g.key] ?? []).length === 0);

    /* ---------- drag the grip down to close (shared with ItemDrawer) ---------- */
    const { gripProps, sheetStyle, backdropStyle, isDragging } = useDragToClose(onClose);
    const sheetRef = useRef(null);

    // Escape closes; focus moves into the sheet when it opens
    useEffect(() => {
        sheetRef.current?.focus();
        const onKey = (e) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    /* ---------- chips ---------- */
    const toggle = (key, value) =>
        setFilters((prev) => {
            const current = prev[key] ?? [];
            const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
            return { ...prev, [key]: next };
        });

    const toggleExpanded = (key) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });

    // collapsed: the first few options, plus any picked ones that would be hidden
    const visibleOptions = (key, options) => {
        if (expanded.has(key)) return options;
        const picked = filters[key] ?? [];
        return options.filter((o, i) => i < COLLAPSED_COUNT || picked.includes(o.value));
    };

    /* ---------- price slider ---------- */
    // the two thumbs never cross: each stops one step short of the other
    const changeLo = (e) => setLo(Math.min(Number(e.target.value), hi - PRICE_STEP));
    const changeHi = (e) => setHi(Math.max(Number(e.target.value), lo + PRICE_STEP));
    const span = bounds.max - bounds.min || 1;
    const loPct = ((lo - bounds.min) / span) * 100;
    const hiPct = ((hi - bounds.min) / span) * 100;

    /* ---------- footer ---------- */
    const reset = () => {
        setFilters(emptyFilters);
        setLo(bounds.min);
        setHi(bounds.max);
    };

    const apply = () => {
        onApply(draft);
        onClose();
    };

    return (
        <>
            <div
                className="fd__backdrop"
                style={backdropStyle}
                onClick={onClose}
            />
            <section
                ref={sheetRef}
                tabIndex={-1}
                className={`fd${isDragging ? " is-dragging" : ""}`}
                style={sheetStyle}
                role="dialog"
                aria-modal="true"
                aria-labelledby="fd-title"
            >
                <button
                    type="button"
                    className="fd__grip"
                    aria-label="Close filters"
                    {...gripProps}
                >
                    <span className="fd__pill" aria-hidden="true" />
                </button>

                {/* only this part scrolls. the grip above and the buttons below stay put */}
                <div className="fd__scroll">
                    <h2 id="fd-title" className="fd__title">Filter Bouquets</h2>

                    {groups.map(({ key, title, options }) => {
                        const Icon = ICONS[key];
                        const canExpand = options.length > COLLAPSED_COUNT;
                        const isOpen = expanded.has(key);
                        return (
                            <section key={key} className="fd__section" aria-labelledby={`fd-group-${key}`}>
                                <div className="fd__head">
                                    {Icon && <span className="fd__icon"><Icon /></span>}
                                    <h3 id={`fd-group-${key}`} className="fd__heading">{title}</h3>
                                    {canExpand && (
                                        <button
                                            type="button"
                                            className="fd__view-all"
                                            aria-expanded={isOpen}
                                            aria-controls={`fd-chips-${key}`}
                                            onClick={() => toggleExpanded(key)}
                                        >
                                            {isOpen ? "view less" : "view all"}
                                        </button>
                                    )}
                                </div>
                                <div id={`fd-chips-${key}`} className="fd__chips" role="group" aria-labelledby={`fd-group-${key}`}>
                                    {visibleOptions(key, options).map(({ value, label }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            className="fd__chip"
                                            aria-pressed={(filters[key] ?? []).includes(value)}
                                            onClick={() => toggle(key, value)}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </section>
                        );
                    })}

                    <section className="fd__section" aria-labelledby="fd-group-price">
                        <div className="fd__head">
                            <span className="fd__icon"><TagIcon /></span>
                            <h3 id="fd-group-price" className="fd__heading">Price Range</h3>
                        </div>

                        <div className="fd__price-labels">
                            <div>
                                <span className="fd__price-label">Min</span>
                                <span className="fd__price-value">{peso.format(lo)}</span>
                            </div>
                            <div className="fd__price-end">
                                <span className="fd__price-label">Max</span>
                                <span className="fd__price-value">{peso.format(hi)}</span>
                            </div>
                        </div>

                        <div className="fd__range">
                            <div className="fd__track" aria-hidden="true">
                                <div className="fd__fill" style={{ left: `${loPct}%`, right: `${100 - hiPct}%` }} />
                            </div>
                            <input
                                type="range"
                                className="fd__thumb fd__thumb--lo"
                                min={bounds.min}
                                max={bounds.max}
                                step={PRICE_STEP}
                                value={lo}
                                onChange={changeLo}
                                aria-label="Minimum price"
                                aria-valuetext={peso.format(lo)}
                            />
                            <input
                                type="range"
                                className="fd__thumb fd__thumb--hi"
                                min={bounds.min}
                                max={bounds.max}
                                step={PRICE_STEP}
                                value={hi}
                                onChange={changeHi}
                                aria-label="Maximum price"
                                aria-valuetext={peso.format(hi)}
                            />
                        </div>
                    </section>
                </div>

                <div className="fd__actions">
                    <button type="button" className="btn btn--outline fd__btn" disabled={isClear} onClick={reset}>
                        Reset
                    </button>
                    <button type="button" className="btn fd__btn" disabled={count === 0} onClick={apply}>
                        {count === 0 ? "No Matches" : "Show Results"}
                    </button>
                </div>

                <p className="sr-only" aria-live="polite">
                    {count} {count === 1 ? "bouquet" : "bouquets"} match
                </p>
            </section>
        </>
    );
}