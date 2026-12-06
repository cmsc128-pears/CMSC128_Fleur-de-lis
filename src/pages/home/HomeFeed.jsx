/* ------------------------------------------------------------------
    HomeFeed.jsx - entire browsing page with hero banner, search bar,
    quick chips, filter button, and the 2-column bouquet grid
------------------------------------------------------------------- */
import { useState } from "react";
import BouquetCard from "../../components/feed/BouquetCard"
import "./HomeFeed.css";


// TEMP
// TO-DO (SAM): replace with BOUQUETS from bouquetCatalog.js 
const MOCK = Array.from({ length: 8 }, (_,i) => ({
    id: `b${i + 1}`,
    name: `Bouquet ${i + 1}`,
    Image: "",
    price: 1200 + 1 * 350,
}));

//TO-DO (ERINE): onOpenBouquet(id) for details page
export default function HomeFeed({ onOpenBouquet }) {
    const [liked, setLiked] = useState(() => new Set());

    const toggleLike = (id) =>
        setLiked((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });

    return (
        <main className="feed">
            <section className="feed__hero">
                <h1 className="feed__hero-text">
                    flowers that speak
                    <br />
                    <em>when words can't</em>
                </h1>
            </section>
            
            {/* FlowerSearch */}

            <ul className="feed__grid">
                {MOCK.map((b) => (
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
        </main>
    );
}


