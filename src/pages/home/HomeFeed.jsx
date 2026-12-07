import { useState, useMemo, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import FlowerSearch from "../../components/customization/FlowerSearch";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import FilterDrawer from "../../components/feed/FilterDrawer";
import { priceBoundsOf, matchesPrice } from "../../services/priceFilter";
import "./HomeFeed.css";
import bouquetsData from "../../data/bouquets.json";



// TEMP (delete block when Sam's bouquetCatalog.js is finished)
// swap in BOUQUETS, QUICK_TAGS, and filterBouquets from there
// group keys in EMPTY_SEARCH.filters must match keys in their filter groups 
const OCC = ["just-because", "romance", "birthdays"];
const FLOWER_TYPES = ["rose", "tulip", "sunflower", "carnation"];

const BOUQUETS = bouquetsData.items;

const QUICK_TAGS = [
    { group: "occasion", value: "just-because", label: "Just Because" },
    { group: "occasion", value: "romance", label: "Romance" },
    { group: "occasion", value: "birthdays", label: "Birthdays" },
];

const EMPTY_SEARCH = { query: "", filters: { occasion: [], mood: [], flowers: [] }, price: null };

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

function filterBouquets(list, { query, filters }) {
    const q = query.trim().toLowerCase();
    return list.filter((b) => {
        if (!b.active) return false;
        if (q && !`${b.name} ${b.description ?? ""} ${(b.type ?? []).join(" ")}`.toLowerCase().includes(q)) return false;
        // inside one group: any picked value matches
        // across groups: all groups must match
        return Object.entries(filters).every(
            ([group, picked]) => picked.length === 0 || picked.some((v) => (b[group] ?? []).includes(v))
        );
    });
}
const optionsOf = (key) =>
    [...new Set(BOUQUETS.flatMap((b) => b[key] ?? []))].map((v) => ({
        value: v,
        label: v.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
    }));

const FILTER_GROUPS = [
    { key: "occasion", title: "Occasion",          options: optionsOf("occasion") },
    { key: "mood",     title: "Mood",              options: optionsOf("mood") },
    { key: "flowers",  title: "Flower Variations", options: optionsOf("flowers") },
];
// END TEMP

const PRICE_BOUNDS = priceBoundsOf(BOUQUETS.filter((b) => b.active));
const searchBouquets = (search) => filterBouquets(BOUQUETS, search).filter((b) => matchesPrice(b, search.price));

//TO-DO (ERINE): onOpenBouquet(id) for details page
// isGuest: true until someone is logged in
// onRequireLogin: takes a guest to the auth screen
// hidden: true while a bouquet opened from here is showing. the feed stays mounted so
// search, filters and hearts survive, and the scroll spot is put back on return
// scrollToTop: a number App bumps when the Home tab is tapped; each change sends the feed to the top
export default function HomeFeed({ onOpenBouquet, isGuest = true, onRequireLogin, hidden = false, scrollToTop = 0 }) {
    // a hidden element (display: none) loses its scroll position, so remember it ourselves
    const feedRef   = useRef(null);
    const scrollTop = useRef(0);

    // Home tab: forget the saved spot. already on the feed -> glide up; coming back -> the
    // restore below lands at the top. (this runs before the restore on purpose)
    useLayoutEffect(() => {
        scrollTop.current = 0;
        feedRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }, [scrollToTop]);

    useLayoutEffect(() => {
        if (!hidden && feedRef.current) feedRef.current.scrollTop = scrollTop.current;
    }, [hidden]);

    // page owns search and hearts, each component just reads them and reports taps
    const [search, setSearch]           = useState(EMPTY_SEARCH);
    const [liked, setLiked]             = useState(() => new Set());
    const  [showLogin, setShowLogin]    = useState(false);
    const [showFilter, setShowFilter]   = useState(false);

    const results   = useMemo(() => searchBouquets(search), [search]);
    const hasSearch = search.query !== "" || search.price !== null || Object.values(search.filters).some((list) => list.length > 0);
    const countFor  = useCallback((s) => searchBouquets(s).length, []);
    const closeFilter = useCallback(() => setShowFilter(false), []);

    const toggleLike = (id) => {
        if (isGuest) {
            setShowLogin(true);
            return;
        }
        setLiked((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    }

    return (
        <>
            <main
                className="feed"
                ref={feedRef}
                hidden={hidden}
                onScroll={(e) => { if (!hidden) scrollTop.current = e.currentTarget.scrollTop; }}
            >
                <section className="feed__hero">
                    <h1 className="feed__hero-text">
                        flowers that speak
                        <br />
                        <em>when words can't</em>
                    </h1>
                </section>
                
                <div className="feed__search">
                    <FlowerSearch
                        search={search}
                        onChange={setSearch}
                        resultCount={results.length}
                        groups={[]}
                        tags={QUICK_TAGS}
                        nounOne="bouquet"
                        nounMany="bouquets"
                        onFilterClick={() => setShowFilter(true)}
                    />
                </div>

                {results.length > 0 ? (
                    <ul className="feed__grid">
                    {results.map((b) => (
                        <li key={b.id}>
                            <BouquetCard
                                bouquet={b}
                                liked={liked.has(b.id)}
                                onToggleLike={toggleLike}
                                onOpen={onOpenBouquet}
                            />
                        </li>
                    ))}
                </ul>
                ) : (
                    <div className="feed__empty">
                        {hasSearch ? (
                            <>
                                <p className="feed__empty-title">No bouquets match your search</p>
                                <p>Try a different word or remove a filter.</p>
                                <button type="button" className="link" onClick={() => setSearch(EMPTY_SEARCH)}>
                                    Clear search and filters
                                </button>
                            </>    
                        ) : (
                            <p className="feed__empty-title">No bouquets yet. Check back soon.</p>
                        )}
                    </div>
                )}
            </main>

            {showFilter && (
                <FilterDrawer
                    groups={FILTER_GROUPS}
                    search={search}
                    bounds={PRICE_BOUNDS}
                    countFor={countFor}
                    onApply={setSearch}
                    onClose={closeFilter}
                />
            )}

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