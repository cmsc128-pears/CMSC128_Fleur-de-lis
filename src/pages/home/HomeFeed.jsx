/* ------------------------------------------------------------------
    HomeFeed.jsx - entire browsing page with hero banner, search bar,
    quick chips, filter button, and the 2-column bouquet grid
------------------------------------------------------------------- */
import { useState, useMemo, useEffect } from "react";
import BouquetCard from "../../components/feed/BouquetCard";
import FlowerSearch from "../../components/customization/FlowerSearch";
import LoginPrompt from "../../components/pop-up/LoginPrompt";
import "./HomeFeed.css";


// TEMP (delete block when Sam's bouquetCatalog.js is finished)
// swap in BOUQUETS, QUICK_TAGS, and filterBouquets from there
// group keys in EMPTY_SEARCH.filters must match keys in their filter groups 
const OCC = ["just-because", "romance", "birthdays"];

const BOUQUETS = Array.from({ length: 10 }, (_, i) => ({
    id: `bouquet-${String(i + 1).padStart(3, "0")}`,
    name: `Bouquet ${i + 1}`,
    image: "",
    tiers: [{ pcs: 3, price: 1200 + 1 * 350 }, { pcs: 6, price: 2400 + 1 * 350 }],
    occasion: [OCC[i % 3]],
    mood: [i % 2 ? "romantic" : "cheerful"],
    active: true,
}));

const QUICK_TAGS = [
    { group: "occasion", value: "just-because", label: "Just Because" },
    { group: "occasion", value: "romance", label: "Romance" },
    { group: "occasion", value: "birthdays", label: "Birthdays" },
];

const EMPTY_SEARCH = { query: "", filters: { occasion: [], mood: [] } };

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
// END TEMP

//TO-DO (ERINE): onOpenBouquet(id) for details page
// isGuest: true until someone is logged in
// onRequireLogin: takes a guest to the auth screen
export default function HomeFeed({ onOpenBouquet, isGuest = true, onRequireLogin }) {
    // page owns search and hearts, each component just reads them and reports taps
    const [search, setSearch]           = useState(EMPTY_SEARCH);
    const [liked, setLiked]             = useState(() => new Set());
    const  [showLogin, setShowLogin]    = useState(false);

    const results   = useMemo(() => filterBouquets(BOUQUETS, search), [search]);
    const hasSearch = search.query !== "" || Object.values(search.filters).some((list) => list.length > 0);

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
                        onFilterClick={() => console.log("TO-DO: open Eyd's FilterDrawer")}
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


