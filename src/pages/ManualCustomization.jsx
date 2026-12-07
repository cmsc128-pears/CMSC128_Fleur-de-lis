import { useState, useLayoutEffect, useMemo, useRef } from "react";
import Drawer from "../components/customization/Drawer";
import FloatingBlume from "../components/customization/FloatingBlume";
import SelectionGrid from "../components/customization/SelectionGrid";
import ItemDrawer from "../components/customization/ItemDrawer";
import FlowerSearch from "../components/customization/FlowerSearch";
import FilterDrawer from "../components/customization/FilterDrawer";
import BouquetBasket from "../components/customization/BouquetBasket";
import ConfirmDialog from "../components/ConfirmDialog";
import { EMPTY_SEARCH } from "../data/Catalog";
import { FLOWERS, FILTER_GROUPS, QUICK_TAGS, filterFlowers, FLOWER_PRICE_RANGE } from "../data/FlowerCatalog";
import { FILLERS, FILLER_FILTER_GROUPS, FILLER_QUICK_TAGS, filterFillers, FILLER_PRICE_RANGE } from "../data/fillerCatalog";
import basketIcon from "../assets/icons/customization-basket.svg";
import "./ManualCustomization.css";

const STEPS = [
    { label: "Flowers",  key: "flowers", prompt: "Pick your flowers!" },
    { label: "Fillers",  key: "fillers", prompt: "Take your fillers!" },
    { label: "Wrappers", key: "wrapper", prompt: "Choose your wrappers!" },
    { label: "Add-ons",  key: "addOns",  prompt: "Select your add-ons!" },
];

// TEMP placeholder items
const CATALOG = {
    flowers: FLOWERS, // now read from src/data/flowers.json (see data/flowerCatalog.js)
    fillers: FILLERS, // now read from src/data/fillers.json (see data/fillerCatalog.js)
    wrapper: [
        { id: "kraft",      name: "Kraft Paper", color: "Brown", image: "/wrappers/kraft.png",      description: "Rustic brown paper with a natural look.", tags: ["Rustic", "Brown"] },
        { id: "cellophane", name: "Cellophane",  color: "Clear", image: "/wrappers/cellophane.png", description: "Clear, glossy wrap that shows off the blooms.", tags: ["Clear", "Classic"] },
        { id: "korean",     name: "Korean Wrap", color: "Cream", image: "/wrappers/korean.png",     description: "Soft layered paper in a modern style.",   tags: ["Modern", "Cream"] },
    ],
    addOns: [
        { id: "ribbon", name: "Ribbon",       price: 15,  color: "Red",   image: "/addons/ribbon.png", description: "A satin ribbon to finish the bouquet.", tags: ["Satin", "Red"] },
        { id: "card",   name: "Message Card", price: 20,  color: "White", image: "/addons/card.png",   description: "A small card for your personal note.",  tags: ["Personal", "White"] },
        { id: "teddy",  name: "Mini Teddy",   price: 120, color: "Brown", image: "/addons/teddy.png",  description: "A cuddly little bear to go with the flowers.", tags: ["Cute", "Brown"] },
    ],
};

// steps that get the search bar, tag pills and filter dropdown. the other steps show their full list
const SEARCHABLE = {
    flowers: { groups: FILTER_GROUPS,        tags: QUICK_TAGS,        filter: filterFlowers, one: "flower", many: "flowers", priceRange: FLOWER_PRICE_RANGE },
    fillers: { groups: FILLER_FILTER_GROUPS, tags: FILLER_QUICK_TAGS, filter: filterFillers, one: "filler", many: "fillers", priceRange: FILLER_PRICE_RANGE },
};

// draft to compute prices later
const EMPTY_DRAFT = {
    items: { flowers: [], fillers: [], wrapper: [], addOns: [] },
};

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

export default function ManualCustomization({ onFinish, isGuest = false }) {
    const [step, setStep]             = useState(0);    // 0 to 3
    const [furthest, setFurthest]     = useState(0);    // highest step reached so far
    const [draft, setDraft]           = useState(EMPTY_DRAFT);
    const [activeItem, setActiveItem] = useState(null); // item whose drawer is open (null = closed)
    const [filterOpen, setFilterOpen] = useState(false);   // the Filter sheet
    const [basketOpen, setBasketOpen] = useState(false);   // the basket summary, shown in the drawer instead of the grid
    const [pendingRemove, setPendingRemove] = useState(null); // { k, item } waiting for "are you sure?"
    const [activeKey, setActiveKey]   = useState("flowers"); // which category the open item drawer belongs to (the basket can open any)
    const [searches, setSearches]   = useState({ flowers: EMPTY_SEARCH, fillers: EMPTY_SEARCH }); // search text + selected filters, one per searchable step

    // drawer rests just below the header so it needs the header's height
    const headRef = useRef(null);
    const [headH, setHeadH] = useState(0);
    useLayoutEffect(() => {
        const el = headRef.current;
        const update = () => setHeadH(el.offsetHeight);
        update();
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const { flowers, fillers, wrapper, addOns } = draft.items;
    const hasFlowers = flowers.length > 0;
    const isLast = step === STEPS.length - 1;

    // each item needs a price (and qty, optional)
    const all = [...flowers, ...fillers, ...wrapper, ...addOns];
    const total = all.reduce((sum, it) => sum + (it.price ?? 0) * (it.quantity ?? 1), 0);
    const count = all.reduce((n, it) => n + (it.quantity ?? 1), 0);   // basket badge

    // require flowers so later steps stay locked until one is picked
    const canReach = (i) => i === 0 || hasFlowers;

    const goTo = (i) => {
        if (!canReach(i)) return;
        setActiveItem(null); // close any open item drawer when changing steps
        setFilterOpen(false);
        setBasketOpen(false);
        setStep(i);
        setFurthest((f) => Math.max(f, i));
    };

    const handleNext = () => (isLast ? onFinish?.(draft) : goTo(step + 1));

    // items already added for the current step
    const key = STEPS[step].key;
    const currentEntries = draft.items[key];

    // flowers and fillers steps: apply the search + filters. the other steps show their full list as before
    const searchable = SEARCHABLE[key];              // undefined on wrappers and add-ons
    const search = searches[key];
    const gridItems = useMemo(
        () => (searchable ? searchable.filter(CATALOG[key], search) : CATALOG[key]),
        [searchable, key, search]
    );
    const setSearch = (next) => setSearches((all) => ({ ...all, [key]: next }));

    // wrappers are picked without a quantity
    const showQuantity = key !== "wrapper";

    // { [id]: qty } so each grid card can show its quantity badge
    const quantities = Object.fromEntries(
        currentEntries.map((it) => [it.id, it.quantity ?? 1])
    );

    // clicking a card only opens the item drawer, nothing is added yet
    // opened from the basket it can be any category, so remember which one
    const openItem  = (item, k = key) => { setActiveKey(k); setActiveItem(item); };
    const closeItem = () => setActiveItem(null);

    // quantity already in the bouquet for the open item (null = not added yet)
    const activeEntry = !activeItem
        ? null
        : draft.items[activeKey].find((it) => it.id === activeItem.id) ?? null;

    // add or update an item with a quantity. every step is multi-select
    const saveItem = (item, quantity, selectedColor) =>
        setDraft((d) => {
            const list = d.items[activeKey];
            const exists = list.some((it) => it.id === item.id);
            return {
                items: {
                    ...d.items,
                    [activeKey]: exists
                        ? list.map((it) => (it.id === item.id ? { ...it, quantity, selectedColor} : it))
                        : [...list, { ...item, quantity, selectedColor }],
                },
            };
        });

    // remove an item from the bouquet (any category, so the basket can use it too)
    const removeFrom = (k, item) =>
        setDraft((d) => ({
            items: { ...d.items, [k]: d.items[k].filter((it) => it.id !== item.id) },
        }));

    // removing always asks first (quantity reaching 0 in the basket, or Remove in the item drawer)
    const askRemove = (k, item) => {
        if (!draft.items[k].some((it) => it.id === item.id)) return;   // nothing to remove yet
        setPendingRemove({ k, item });
    };
    const confirmRemove = () => {
        const { k, item } = pendingRemove;
        removeFrom(k, item);
        if (activeItem?.id === item.id) setActiveItem(null);          // close its drawer too
        setPendingRemove(null);
    };

    // change the quantity or color of an item that's already in the bouquet (used by the basket)
    const updateItem = (k, item, patch) =>
        setDraft((d) => ({
            items: { ...d.items, [k]: d.items[k].map((it) => (it.id === item.id ? { ...it, ...patch } : it)) },
        }));

    // the basket icon swaps the drawer's grid for the basket summary
    const openBasket = () => {
        setActiveItem(null);
        setFilterOpen(false);
        setBasketOpen(true);
    };

    return (
        <main className="mc">
            <div className="mc__stage">
                <header ref={headRef} className="mc__head">
                    <h1 className="mc__title">Create Your Own</h1>
                    <p className="mc__sub">Finish selection steps to generate a bouquet.</p>

                    <nav aria-label="Bouquet steps">
                        <ol className="mc-stepper">
                            {STEPS.map(({ label }, i) => (
                                <li key={label} className={`mc-step${i <= furthest ? " is-reached" : ""}`}>
                                    <button
                                        type="button"
                                        className="mc-step__dot"
                                        aria-current={i === step ? "step" : undefined}
                                        aria-label={`Step ${i + 1}: ${label}`}
                                        disabled={!canReach(i)}
                                        onClick={() => goTo(i)}
                                    >
                                        {i + 1}
                                    </button>
                                    <span className="mc-step__label">{label}</span>
                                </li>
                            ))}
                        </ol>
                    </nav>
                </header>

                <Drawer
                    collapsedTop={headH}
                    handle={<FloatingBlume currentStep={step + 1} draftBouquet={draft} />}
                >
                    {basketOpen ? (
                        <BouquetBasket
                            items={draft.items}
                            onOpenItem={(k, item) => openItem(item, k)}
                            onChangeQty={(k, item, quantity) => updateItem(k, item, { quantity })}
                            onChangeColor={(k, item, selectedColor) => updateItem(k, item, { selectedColor })}
                            onRemove={askRemove}
                        />
                    ) : (
                        <div className="mc__pick">
                            <h2 className="mc__prompt">Step {step + 1}: {STEPS[step].prompt}</h2>

                            {searchable && (
                                <FlowerSearch
                                    key={key}
                                    search={search}
                                    onChange={setSearch}
                                    resultCount={gridItems.length}
                                    groups={searchable.groups}
                                    tags={searchable.tags}
                                    nounOne={searchable.one}
                                    nounMany={searchable.many}
                                    onFilterClick={() => setFilterOpen(true)}
                                />
                            )}

                            <div className="mc__pick-scroll">
                                {searchable && gridItems.length === 0 ? (
                                    <div className="fs-empty">
                                        <p className="fs-empty__title">No {searchable.many} match</p>
                                        <p>Try different words or fewer filters.</p>
                                        <button type="button" className="link" onClick={() => setSearch(EMPTY_SEARCH)}>
                                            Clear search and filters
                                        </button>
                                    </div>
                                ) : (
                                    <SelectionGrid
                                        items={gridItems}
                                        quantities={quantities}
                                        onItemClick={openItem}
                                        showQuantity={showQuantity}
                                    />
                                )}
                            </div>
                        </div>
                    )}
                </Drawer>
            </div>

            <footer className="mc-bar">
                <div className="mc-bar__total">
                    {basketOpen ? (
                        <button type="button" className="mc-bar__back" aria-label="Back to selection"
                                onClick={() => setBasketOpen(false)}>
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M19 12H5M12 19l-7-7 7-7" />
                            </svg>
                        </button>
                    ) : (
                        <button type="button" className="mc-bar__basket"
                                aria-label={`Open basket, ${count} ${count === 1 ? "item" : "items"}`}
                                onClick={openBasket}>
                            <img src={basketIcon} alt="" />
                            {count > 0 && <span className="mc-bar__count">{count > 9 ? "9+" : count}</span>}
                        </button>
                    )}
                    <p className="mc-bar__label">
                        Total: <strong className="mc-bar__amount">{peso.format(total)}</strong>
                    </p>
                </div>
                <div className="mc-bar__actions">
                    {basketOpen ? (
                        <button type="button" className="btn" disabled={!hasFlowers} onClick={() => onFinish?.(draft)}>
                            Create
                        </button>
                    ) : (
                        <>
                            {step > 0 && (
                                <button type="button" className="btn btn--outline" onClick={() => goTo(step - 1)}>
                                    Back
                                </button>
                            )}
                            <button type="button" className="btn" disabled={!hasFlowers} onClick={handleNext}>
                                {isLast ? "Preview" : "Next"}
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                     strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </>
                    )}
                </div>
            </footer>

            {/* same spot as the item drawer: outside the stage, so it overlays the total bar and isn't clipped by <Drawer> */}
            {searchable && filterOpen && (
                <FilterDrawer
                    title={`Filter ${STEPS[step].label}`}
                    search={search}
                    onChange={setSearch}
                    groups={searchable.groups}
                    resultCount={gridItems.length}
                    priceRange={searchable.priceRange}
                    onClose={() => setFilterOpen(false)}
                />
            )}

            {/* outside the stage so it overlays the estimated total bar too. key resets its quantity per item */}
            {activeItem && (
                <ItemDrawer
                    key={activeItem.id}
                    item={activeItem}
                    initialQty={activeEntry ? activeEntry.quantity : null}
                    initialColor={activeEntry?.selectedColor ?? null}
                    onSave={saveItem}
                    onRemove={(item) => askRemove(activeKey, item)}
                    onClose={closeItem}
                    isGuest={isGuest}
                    showQuantity={activeKey !== "wrapper"}
                />
            )}

            {pendingRemove && (
                <ConfirmDialog
                    title="Remove from bouquet?"
                    message={`${pendingRemove.item.name} will be taken out of your bouquet.`}
                    confirmLabel="Remove"
                    cancelLabel="Keep"
                    onConfirm={confirmRemove}
                    onCancel={() => setPendingRemove(null)}
                />
            )}
        </main>
    );
}