import { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import Drawer from "../components/customization/Drawer";
import FloatingBlume from "../components/customization/FloatingBlume";
import SelectionGrid from "../components/customization/SelectionGrid";
import ItemDrawer from "../components/customization/ItemDrawer";
import FlowerSearch from "../components/customization/FlowerSearch";
import FilterDrawer from "../components/customization/FilterDrawer";
import BouquetBasket from "../components/customization/BouquetBasket";
import ConfirmDialog from "../components/ConfirmDialog";
import { EMPTY_SEARCH } from "../data/Catalog";
import useCatalogs from "../data/useCatalogs";
import basketIcon from "../assets/icons/customization-basket.svg";
import "./ManualCustomization.css";

const STEPS = [
    { label: "Flowers",  key: "flowers", prompt: "Pick your flowers!" },
    { label: "Fillers",  key: "fillers", prompt: "Take your fillers!" },
    { label: "Wrappers", key: "wrapper", prompt: "Choose your wrappers and ribbons!" },
    { label: "Add-ons",  key: "addOns",  prompt: "Select your add-ons!" },
];

// words used in the search bar and "No ___ match", per step
const NOUNS = {
    flowers: { one: "flower",  many: "flowers" },
    fillers: { one: "filler",  many: "fillers" },
    wrapper: { one: "wrapper or ribbon", many: "wrappers & ribbons" },
    addOns:  { one: "add-on",  many: "add-ons" },
};

// stands in while the inventory is still loading from Firestore
const NO_CATALOG = { items: [], filterGroups: [], quickTags: [], filter: (list) => list, priceRange: null, emptySearch: EMPTY_SEARCH };

// draft to compute prices later
const EMPTY_DRAFT = {
    items: { flowers: [], fillers: [], wrapper: [], addOns: [] },
};

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

export default function ManualCustomization({ onFinish, onProgressChange, isGuest = false }) {
    const [step, setStep]             = useState(0);    // 0 to 3
    const [furthest, setFurthest]     = useState(0);    // highest step reached so far
    const [draft, setDraft]           = useState(EMPTY_DRAFT);
    const [activeItem, setActiveItem] = useState(null); // item whose drawer is open (null = closed)
    const [filterOpen, setFilterOpen] = useState(false);   // the Filter sheet
    const [basketOpen, setBasketOpen] = useState(false);   // the basket summary, shown in the drawer instead of the grid
    const [pendingRemove, setPendingRemove] = useState(null); // { k, item } waiting for "are you sure?"
    const [askFinish, setAskFinish]         = useState(null); // "Create" or "Preview" while "Is your design final?" is open
    const [activeKey, setActiveKey]   = useState("flowers"); // which category the open item drawer belongs to (the basket can open any)
    const [searches, setSearches]   = useState({}); // search text + selected filters, one per step (a step with none yet uses its catalog's empty search)
    const { catalogs, loading, error } = useCatalogs(); // flowers, fillers, wrappers and add-ons from Firestore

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
    const hasFlowers = flowers.some((f) => (f.quantity ?? 1) > 0);
    const isLast = step === STEPS.length - 1;

    // each item needs a price (and qty, optional)
    const all = [...flowers, ...fillers, ...wrapper, ...addOns];
    const total = all.reduce((sum, it) => sum + (it.price ?? 0) * (it.quantity ?? 1), 0);
    const count = all.reduce((n, it) => n + (it.quantity ?? 1), 0);   // basket badge

    // only warn when there is a design to lose
    const hasProgress = all.length > 0;

    // tell App whether there is a design to lose (App asks before navigating away)
    useEffect(() => {
        onProgressChange?.(hasProgress);
        return () => onProgressChange?.(false);   // leaving or finishing clears it
    }, [hasProgress, onProgressChange]);

    // closing the tab or refreshing: the browser shows its own prompt (its text can't be changed)
    useEffect(() => {
        if (!hasProgress) return;
        const onUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
        window.addEventListener("beforeunload", onUnload);
        return () => window.removeEventListener("beforeunload", onUnload);
    }, [hasProgress]);

    // Create / Preview ask "is your design final?" before handing the draft over
    const confirmFinish = () => {
        setAskFinish(null);
        onFinish?.(draft);
    };

    // no flowers means no bouquetm so go back to step 1 and forget how far they got
    if (!hasFlowers && (step !== 0 || furthest !== 0)) {
        setStep(0);
        setFurthest(0);
    }
    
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

    const handleNext = () => (isLast ? setAskFinish("Create") : goTo(step + 1));

    // items already added for the current step
    const key = STEPS[step].key;
    const currentEntries = draft.items[key];

    // apply the step's search + filters (each step's list and filter options come from Firestore)
    const cat = catalogs?.[key] ?? NO_CATALOG;
    const searchable = { groups: cat.filterGroups, tags: cat.quickTags, priceRange: cat.priceRange, ...NOUNS[key] };
    const search = searches[key] ?? cat.emptySearch;
    const gridItems = useMemo(() => cat.filter(cat.items, search), [cat, search]);
    const setSearch = (next) => setSearches((all) => ({ ...all, [key]: next }));

    // wrappers and ribbons are picked without a quantity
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
            if (item.soldOut && !exists) return d;   // sold-out items can be opened to read, but not added
            return {
                items: {
                    ...d.items,
                    [activeKey]: exists
                        ? list.map((it) => (it.id === item.id
                            ? { ...it, quantity, selectedColor, ...(item.tiers ? { price: item.price, tier: item.tier } : {}) }
                            : it))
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
                    <p className="mc__sub">Finish the selection steps to generate a bouquet.</p>

                    <nav aria-label="Bouquet steps">
                        <ol className="mc-stepper">
                            {STEPS.map(({ label }, i) => (
                                <li key={label} className={`mc-step${i <= furthest ? " is-reached" : ""}`}>
                                    <span className="mc-step__label">{label}</span>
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
                                </li>
                            ))}
                        </ol>
                    </nav>

                    <p className="mc__hint">Tap completed steps to go back</p>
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
                            onChangeTier={(k, item, patch) => updateItem(k, item, patch)}
                            onRemove={askRemove}
                        />
                    ) : (
                        <div className="mc__pick">
                            <h2 className="mc__prompt">Step {step + 1}: {STEPS[step].prompt}</h2>
                            <p className="mc__hint">Tap image for more details</p>

                            {!loading && !error && (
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
                                {loading ? (
                                    <div className="fs-empty"><p>Loading {searchable.many}…</p></div>
                                ) : error ? (
                                    <div className="fs-empty">
                                        <p className="fs-empty__title">Couldn't load the shop items</p>
                                        <p>Check your connection and try again.</p>
                                    </div>
                                ) : gridItems.length === 0 ? (
                                    <div className="fs-empty">
                                        <p className="fs-empty__title">No {searchable.many} match</p>
                                        <p>Try different words or fewer filters.</p>
                                        <button type="button" className="link" onClick={() => setSearch(cat.emptySearch)}>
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
                        <button type="button" className="btn" disabled={!hasFlowers} onClick={() => setAskFinish("Create")}>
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
                                {isLast ? "Create" : "Next"}
                                {!isLast && (
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                         strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M9 5l7 7-7 7" />
                                    </svg>
                                )}
                            </button>
                        </>
                    )}
                </div>
            </footer>

            {/* same spot as the item drawer: outside the stage, so it overlays the total bar and isn't clipped by <Drawer> */}
            {filterOpen && (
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

            {askFinish && (
                <ConfirmDialog
                    title="Is your design final?"
                    message={`Make sure your flowers, fillers, wrapper and add-ons are all set. You won't be able to go back and edit your design after this.`}
                    confirmLabel={`Yes, ${askFinish.toLowerCase()}`}
                    cancelLabel="Keep editing"
                    icon={null}
                    onConfirm={confirmFinish}
                    onCancel={() => setAskFinish(null)}
                />
            )}
        </main>
    );
}