import { useEffect, useRef, useState } from "react";
import occasionIcon from "../../assets/icons/filter-occasion.svg";
import moodIcon from "../../assets/icons/filter-mood.svg";
import flowerIcon from "../../assets/icons/filter-flower.svg";
import tagIcon from "../../assets/icons/filter-tag.svg";
import "./Drawer.css";          // grip, pill and scrolling body, same as the main drawer
import "./FilterDrawer.css";    // what makes it a modal sheet, plus the filter content

/*
    The Filter sheet that opens when "Filter" is tapped on the search bar.
    Built from Drawer.jsx: same grip, pill and drag logic, but it slides down to close instead of
    expanding, and it has a backdrop. Render it next to <Drawer>, not inside it.
    The pills reuse .fs-chip from FlowerSearch.css (FlowerSearch is always on screen when this opens).

    Like FlowerSearch it owns no results: the parent keeps `search` and runs filterFlowers() on it,
    so every tap here updates the grid right away and "Show Results" just closes the sheet.

      search       { query, filters: { occasion: [], mood: [], family: [] }, price: null | [lo, hi] }
      onChange     called with the next search object
      groups       the filter sections, e.g. FILTER_GROUPS: [{ key, title, options: [{ value, label }] }]
      resultCount  number of items matching right now
      onClose      closes the sheet
      title        heading, e.g. "Filter Flowers"
      priceRange   optional { min, max }: the slider ends, e.g. FLOWER_PRICE_RANGE. left out when not passed.
                   the chosen range lives in search.price (null = the whole range, so no price filter)
*/

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

/* ---------- icons: one per filter group key. groups without their own icon use the flower ---------- */
const ICONS = {
    occasion: occasionIcon,
    mood: moodIcon,
    color: flowerIcon,
    price: tagIcon,
};

const Icon = ({ name }) => (
    <img className="fd__icon" src={ICONS[name] ?? flowerIcon} width="24" height="24" alt="" />
);

/* ---------- one filter section: icon + title, "view all", one swipeable row of pills ----------
   "view all" is always shown (as in the wireframe). the fade on the right edge only shows when pills overflow */
   
const PREVIEW_COUNT = { color: 4 };

function FilterGroup({ id, title, options, isOn, onToggle }) {
    const [showAll, setShowAll] = useState(false);
    const limit = PREVIEW_COUNT[id] ?? 3;
    const visible = showAll ? options : options.slice(0, limit);

    return (
        <div className="fd__group" role="group" aria-labelledby={`fd-${id}`}>
            <div className="fd__head">
                <h3 id={`fd-${id}`} className="fd__group-title">
                    <Icon name={id} />
                    {title}
                </h3>
                <button type="button" className="fd__viewall" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "view less" : "view all"}
                </button>
            </div>
            <div className="fd__pills">
                {visible.map(({ value, label }) => (
                    <button
                        key={value}
                        type="button"
                        className="fs-chip"
                        aria-pressed={isOn(value)}
                        onClick={() => onToggle(value)}
                    >
                        {label}
                    </button>
                ))}
            </div>
        </div>
    );
}

/* ---------- two-handle price slider (two native range inputs on one track) ---------- */
function PriceRange({ min, max, step = 1, value: [lo, hi], onChange }) {
    const span = max - min || 1;
    const style = { "--lo": (lo - min) / span, "--hi": (hi - min) / span };

    return (
        <div className="fd__group" role="group" aria-labelledby="fd-price">
            <div className="fd__head">
                <h3 id="fd-price" className="fd__group-title">
                    <Icon name="price" />
                    Price Range
                </h3>
            </div>

            <div className="fd__price-labels" aria-hidden="true">
                <div><strong>Min</strong><span>{peso.format(lo)}</span></div>
                <div className="is-end"><strong>Max</strong><span>{peso.format(hi)}</span></div>
            </div>

            <div className="fd__range" style={style}>
                <input
                    type="range"
                    aria-label="Minimum price"
                    aria-valuetext={peso.format(lo)}
                    min={min} max={max} step={step}
                    value={lo}
                    style={{ zIndex: lo > min + span / 2 ? 2 : 0 }}   /* keeps the handles grabbable when they meet */
                    onChange={(e) => onChange([Math.min(Number(e.target.value), hi - step), hi])}
                />
                <input
                    type="range"
                    aria-label="Maximum price"
                    aria-valuetext={peso.format(hi)}
                    min={min} max={max} step={step}
                    value={hi}
                    style={{ zIndex: 1 }}
                    onChange={(e) => onChange([lo, Math.max(Number(e.target.value), lo + step)])}
                />
            </div>
        </div>
    );
}

const MOVE_THRESHOLD = 6;    // px before a press counts as a drag
const CLOSE_DISTANCE = 80;   // px dragged down that closes the sheet
const FLICK_SPEED    = 0.5;  // px/ms downward flick that closes it

export default function FilterDrawer({ search, onChange, groups, resultCount, onClose, title = "Filter Flowers", priceRange }) {
    const [dragY, setDragY] = useState(0);
    const drag = useRef(null);
    const sheetRef = useRef(null);

    // focus moves into the sheet on open and back to the Filter button on close. Escape closes
    useEffect(() => {
        const opener = document.activeElement;
        sheetRef.current?.focus();
        return () => opener?.focus?.();
    }, []);

    useEffect(() => {
        const onKeyDown = (e) => { if (e.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    const handleDown = (e) => {
        drag.current = { startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, speed: 0, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handleMove = (e) => {
        const d = drag.current;
        if (!d) return;
        const dy = e.clientY - d.startY;
        if (!d.moved && Math.abs(dy) < MOVE_THRESHOLD) return;
        d.moved = true;

        const dt = e.timeStamp - d.lastT;
        if (dt > 0) d.speed = (e.clientY - d.lastY) / dt;   // positive = moving down
        d.lastY = e.clientY;
        d.lastT = e.timeStamp;

        setDragY(Math.max(0, dy));                           // can't drag above rest position
    };

    const handleUp = (e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;

        if (!d.moved) { onClose(); return; }                 // plain tap closes

        const dy = Math.max(0, e.clientY - d.startY);
        const idle = e.timeStamp - d.lastT > 100;            // finger paused before lifting
        const flick = !idle && d.speed > FLICK_SPEED;
        if (dy > CLOSE_DISTANCE || flick) onClose();
        else setDragY(0);                                    // snap back
    };

    const handleCancel = () => {
        drag.current = null;
        setDragY(0);
    };

    const handleKey = (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClose();
        }
    };

    const toggle = (group, value) => {
        const current = search.filters[group];
        const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
        onChange({ ...search, filters: { ...search.filters, [group]: next } });
    };

    const activeCount  = Object.values(search.filters).reduce((n, list) => n + list.length, 0);
    const dirty        = activeCount > 0 || search.price != null;

    // dragging both handles back to the full range turns the price filter off
    const changePrice = ([lo, hi]) =>
        onChange({ ...search, price: lo === priceRange.min && hi === priceRange.max ? null : [lo, hi] });

    // one change for everything, so the filters and the price are cleared together
    const reset = () =>
        onChange({
            ...search,
            price: null,
            filters: Object.fromEntries(Object.keys(search.filters).map((k) => [k, []])),
        });

    return (
        <>
            <div
                className="fd__backdrop"
                style={{ opacity: Math.max(0, 1 - dragY / 300) }}
                onClick={onClose}
            />
            <section
                ref={sheetRef}
                tabIndex={-1}
                className={`drawer fd${dragY > 0 ? " is-dragging" : ""}`}
                style={{ transform: `translateY(${dragY}px)` }}
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                <div
                    className="drawer__grip"
                    role="button"
                    tabIndex={0}
                    aria-label="Close"
                    onPointerDown={handleDown}
                    onPointerMove={handleMove}
                    onPointerUp={handleUp}
                    onPointerCancel={handleCancel}
                    onKeyDown={handleKey}
                >
                    <span className="drawer__pill" aria-hidden="true" />
                </div>

                <div className="drawer__body">
                    <h2 className="brand fd__title">{title}</h2>

                    {groups.map(({ key, title: groupTitle, options }) => (
                        <FilterGroup
                            key={key}
                            id={key}
                            title={groupTitle}
                            options={options}
                            isOn={(value) => search.filters[key].includes(value)}
                            onToggle={(value) => toggle(key, value)}
                        />
                    ))}

                    {priceRange && (
                        <PriceRange
                            {...priceRange}
                            value={search.price ?? [priceRange.min, priceRange.max]}
                            onChange={changePrice}
                        />
                    )}
                </div>

                <div className="fd__actions">
                    <button type="button" className="btn btn--outline fd__reset" disabled={!dirty} onClick={reset}>
                        Reset
                    </button>
                    <button type="button" className="btn fd__show" disabled={resultCount === 0} onClick={onClose}>
                        {resultCount === 0 ? "No matches" : "Show Results"}
                    </button>
                </div>
            </section>
        </>
    );
}