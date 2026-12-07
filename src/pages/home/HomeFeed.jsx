/* ------------------------------------------------------------------
    HomeFeed.jsx - entire browsing page with hero banner, search bar,
    quick chips, filter button, and the 2-column bouquet grid
------------------------------------------------------------------- */
import { useState, useMemo, useEffect, useCallback } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import FlowerSearch from "../../components/customization/FlowerSearch";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import FilterDrawer from "../../components/feed/FilterDrawer";
import { priceBoundsOf, matchesPrice } from "../../services/priceFilter";
import { BOUQUETS, QUICK_TAGS, FILTER_GROUPS, EMPTY_SEARCH, filterBouquets } from "../../data/bouquetCatalog";
import "./HomeFeed.css";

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
export default function HomeFeed({ onOpenBouquet, isGuest = true, onRequireLogin }) {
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
            <main className="feed">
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
                        placeholder="Search by occasion, flower, or mood"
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