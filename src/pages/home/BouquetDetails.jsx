/* ------------------------------------------------------------------
    BouquetDetails.jsx - one bouquet's page (opened from the Home feed)
    Back to Home, photo, price + heart (bouquets have no names), metadata pills,
    description, floating "Get Design" button, Language of Flowers,
    and a "You may also like" grid.
------------------------------------------------------------------- */
import { useEffect, useRef, useState } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import backIcon from "../../assets/icons/back.svg";
import { peso } from "../../data/bouquet.js";
import "./BouquetDetails.css";

// lowest known tier price, same as the feed card. null prices mean "not known yet"
const startingPrice = (b) => {
    if (typeof b.price === "number") return b.price;
    const prices = (b.tiers ?? []).map((t) => t.price).filter((p) => typeof p === "number");
    return prices.length ? Math.min(...prices) : null;
};

// "just-because" -> "Just Because"
const label = (key) => String(key).split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

const LIKE_PROMPT = {
    title: "Love this one?",
    lead: "Log in to add this bouquet to your Liked Designs.",
    perks: [
        "Save bouquets to Your Liked Designs",
        "Revisit your favorites anytime",
        "Save your creations",
        "Enjoy a personalized experience!",
    ],
};

// TEMP sample data so the page works before Member 1's bouquetCatalog.js exists.
// When it is ready, App.jsx passes the real bouquet, meanings and related list instead.
const SAMPLE_BOUQUET = {
    id: "bouquet-001",
    name: "Blushing Roses and Lilies",
    image: "",
    tiers: [{ pcs: 3, price: 1399 }],
    category: "Mixed Flower Bouquet",
    mood: ["romantic", "cheerful", "elegant"],
    occasion: ["anniversary", "appreciation", "birthday", "valentines-day", "just-because"],
    tags: ["pink", "fresh", "sweet", "fancy"],
    description:
        "A soft mix of pink roses and oriental lilies wrapped in fresh green paper. A thoughtful choice for expressing affection, appreciation, and heartfelt sentiments.",
};
const SAMPLE_MEANINGS = [
    { id: "pink-roses", name: "Pink Roses", meaning: "Admiration, gratitude, and affection", image: "" },
    { id: "oriental-lilies", name: "Oriental Lilies", meaning: "Beauty, devotion, and prosperity", image: "" },
    { id: "white-daisies", name: "White Daisies", meaning: "Innocence, purity, and new beginnings", image: "" },
    { id: "baby-breath", name: "Baby's Breath", meaning: "Everlasting love and sincerity", image: "" },
    { id: "eucalyptus", name: "Eucalyptus", meaning: "Protection, healing, and renewal", image: "" },
];
const SAMPLE_RELATED = [
    { id: "bouquet-002", name: "Bouquet 2", image: "", tiers: [{ pcs: 3, price: 1234.56 }], occasion: ["romance"], mood: ["romantic"], active: true },
    { id: "bouquet-003", name: "Bouquet 3", image: "", tiers: [{ pcs: 3, price: 1234.56 }], occasion: ["birthdays"], mood: ["cheerful"], active: true },
];

// small icons for the metadata rows
const ROW_ICONS = {
    category: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
    mood: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" /></>,
    occasion: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    tags: <><path d="M20 13l-7 7-9-9V4h7z" /><circle cx="8" cy="8" r="1.2" /></>,
};

function MetaRow({ icon, name, items }) {
    if (!items || items.length === 0) return null;
    return (
        <div className="bd-meta">
            <span className="bd-meta__label">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ROW_ICONS[icon]}</svg>
                {name}
            </span>
            <ul className="bd-meta__pills">
                {items.map((t) => <li key={t} className="bd-pill">{t}</li>)}
            </ul>
        </div>
    );
}

function Heart({ liked, onClick, className = "" }) {
    return (
        <button type="button" className={`bd-heart ${className}`} onClick={onClick}
                aria-pressed={liked} aria-label={liked ? "Remove from liked designs" : "Add to liked designs"}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill={liked ? "currentColor" : "none"} stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
            </svg>
        </button>
    );
}

// props:
//   bouquet, meanings, related : data for this page (sample data until the catalog is ready)
//   isGuest                    : guests tap a heart -> login prompt
//   onBack                     : "Back" (App.jsx sends the user to the page they came from)
//   onGetDesign(bouquet)       : floating button (App.jsx sends the bouquet on to Preview)
//   onOpenBouquet(id)          : tapping a "You may also like" card
//   onRequireLogin(mode)       : "login" | "signup", from the login prompt
export default function BouquetDetails({
    bouquet = SAMPLE_BOUQUET,
    meanings = SAMPLE_MEANINGS,
    related = SAMPLE_RELATED,
    isGuest = true,
    onBack,
    onGetDesign,
    onOpenBouquet,
    onRequireLogin,
}) {
    const [liked, setLiked] = useState(() => new Set());   // TODO: swap for toggleLikeDesign (designService.js)
    const [showLogin, setShowLogin] = useState(false);
    const [showAllMeanings, setShowAllMeanings] = useState(false);
    const scroller = useRef(null);

    // opening another bouquet from "You may also like" starts at the top
    useEffect(() => {
        scroller.current?.scrollTo({ top: 0 });
        setShowAllMeanings(false);
    }, [bouquet.id]);

    const toggleLike = (id) => {
        if (isGuest) { setShowLogin(true); return; }
        setLiked((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const price = startingPrice(bouquet);
    const shownMeanings = showAllMeanings ? meanings : meanings.slice(0, 3);

    return (
        <>
            {/* wrapper: the page scrolls inside it; Back and Get Design float over everything */}
            <div className="bd-wrap">
            <button type="button" className="bd__back" onClick={onBack}>
                <img src={backIcon} alt="" width="16" height="16" /> Back
            </button>

            <main className="bd" ref={scroller}>
                <div className="bd__hero">
                    {bouquet.image && <img src={bouquet.image} alt={bouquet.label ?? ""} />}
                </div>

                <div className="bd__body">
                    {/* bouquets have no names, so the price leads the page, next to the heart */}
                    <div className="bd__title-row bd__price-row">
                        <p className="bd__price">{price != null ? peso.format(price) : ""}</p>
                        <Heart liked={liked.has(bouquet.id)} onClick={() => toggleLike(bouquet.id)} />
                    </div>

                    <div className="bd__meta">
                        <MetaRow icon="category" name="Category" items={bouquet.category ? [bouquet.category] : []} />
                        <MetaRow icon="mood" name="Mood" items={(bouquet.mood ?? []).map(label)} />
                        <MetaRow icon="occasion" name="Occasion" items={(bouquet.occasion ?? []).map(label)} />
                        <MetaRow icon="tags" name="Tags" items={(bouquet.tags ?? []).map(label)} />
                    </div>

                    {bouquet.description && (
                        <section className="bd__section">
                            <h2 className="bd__h2">Description</h2>
                            <p className="bd__text">{bouquet.description}</p>
                        </section>
                    )}

                    {meanings.length > 0 && (
                        <section className="bd__section">
                            <div className="bd__h2-row">
                                <h2 className="bd__h2">Language of Flowers</h2>
                                {meanings.length > 3 && (
                                    <button type="button" className="bd__viewall" aria-expanded={showAllMeanings}
                                            onClick={() => setShowAllMeanings((v) => !v)}>
                                        {showAllMeanings ? "Show less" : "View all"}
                                    </button>
                                )}
                            </div>
                            <ul className="bd-lang">
                                {shownMeanings.map((f) => (
                                    <li key={f.id} className="bd-lang__card">
                                        <span className="bd-lang__img">{f.image && <img src={f.image} alt="" />}</span>
                                        <strong className="bd-lang__name">{f.name}</strong>
                                        <span className="bd-lang__meaning">{f.meaning}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {related.length > 0 && (
                        <section className="bd__section">
                            <h2 className="bd__h2">You may also like</h2>
                            <ul className="bd-related">
                                {related.map((b) => (
                                    <li key={b.id}>
                                        <BouquetCard bouquet={b} liked={liked.has(b.id)} onToggleLike={toggleLike} onOpen={onOpenBouquet} />
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </div>
            </main>

            {/* floating button: always visible at the bottom, over the whole page */}
            <div className="bd__cta">
                <button type="button" className="btn bd__cta-btn" onClick={() => onGetDesign?.(bouquet)}>
                    Get Design
                </button>
            </div>
            </div>

            {showLogin && (
                <LoginPrompt
                    {...LIKE_PROMPT}
                    onClose={() => setShowLogin(false)}
                    onLogin={() => { setShowLogin(false); onRequireLogin?.("login"); }}
                    onJoin={() => { setShowLogin(false); onRequireLogin?.("signup"); }}
                />
            )}
        </>
    );
}