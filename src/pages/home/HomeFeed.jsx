import { useState, useMemo, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import FlowerSearch from "../../components/customization/FlowerSearch";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import FilterDrawer from "../../components/feed/FilterDrawer";
import { priceBoundsOf, matchesPrice } from "../../services/priceFilter";
import { BOUQUETS, QUICK_TAGS, FILTER_GROUPS, EMPTY_SEARCH, filterBouquets } from "../../data/bouquetCatalog";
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

    // page owns search; hearts come from App. each component just reads them and reports taps
    const [search, setSearch]           = useState(EMPTY_SEARCH);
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