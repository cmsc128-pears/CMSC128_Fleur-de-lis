import { useState, useMemo, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import FlowerSearch from "../../components/customization/FlowerSearch";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import FilterDrawer from "../../components/feed/FilterDrawer";
import { priceBoundsOf, matchesPrice } from "../../services/priceFilter";
import { BOUQUETS, QUICK_TAGS, FILTER_GROUPS, EMPTY_SEARCH, filterBouquets } from "../../data/bouquetCatalog";
import { usePersistentState, useScrollMemory } from "../../services/persist";
import "./HomeFeed.css";
import bouquetsData from "../../data/bouquets.json";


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

const PRICE_BOUNDS = priceBoundsOf(BOUQUETS.filter((b) => b.active));
const searchBouquets = (search) => filterBouquets(BOUQUETS, search).filter((b) => matchesPrice(b, search.price));

//TO-DO (ERINE): onOpenBouquet(id) for details page
// isGuest: true until someone is logged in
// onRequireLogin: takes a guest to the auth screen
// hidden: true while a bouquet opened from here is showing. the feed stays mounted so
// search, filters and hearts survive, and the scroll spot is put back on return
// scrollToTop: a number App bumps when the Home tab is tapped; each change sends the feed to the top
// isLiked(id) / onToggleLike(id): hearts shared across the app (App's useLikedBouquets), so a like
// here shows on Bouquet Details and in Profile > Liked Designs
export default function HomeFeed({
    onOpenBouquet, isGuest = true, onRequireLogin, hidden = false, scrollToTop = 0,
    isLiked = () => false, onToggleLike,
}) {
    // saved scroll spot for the feed (survives tab switches and reloads). a hidden element
    // (display: none) loses its scroll, so this only runs while the feed is showing
    const feedRef = useRef(null);
    useScrollMemory(feedRef, "feed", !hidden);

    // Home tab tapped while already on the feed: glide up. (App forgets the saved spot, so
    // coming back from another screen lands at the top on its own)
    const lastSignal = useRef(scrollToTop);
    useLayoutEffect(() => {
        if (lastSignal.current === scrollToTop) return;
        lastSignal.current = scrollToTop;
        feedRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }, [scrollToTop]);

    // page owns search; hearts come from App. each component just reads them and reports taps
    const [search, setSearch] = usePersistentState("feed:search", EMPTY_SEARCH, {
        validate: (v) => v && typeof v.query === "string" && v.filters && typeof v.filters === "object",
    });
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
        onToggleLike?.(id);
    }

    return (
        <>
            <main
                className="feed"
                ref={feedRef}
                hidden={hidden}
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
                        placeholder="Search by flower, color, or occasion"
                    />
                </div>

                {results.length > 0 ? (
                    <ul className="feed__grid">
                    {results.map((b) => (
                        <li key={b.id}>
                            <BouquetCard
                                bouquet={b}
                                liked={isLiked(b.id)}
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