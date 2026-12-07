/* ------------------------------------------------------------------
    BouquetCard.jsx - two-column bouquet grid with price, heart or
    favorite toggle (guest-safe), and empty-state reset
------------------------------------------------------------------- */

import { useState } from "react";
import "./BouquetCard.css";
import { peso } from "../../data/bouquet.js";

// prices can be null ("not known yet", never zero), so skip those
const startingPrice = (b) => {
    const prices = (b.tiers ?? []).map((t) => t.price).filter((p) => typeof p === "number"); 
    return prices.length ? Math.min(...prices) : null;
}


function Heart({ filled }) {
    return (
        <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" />
        </svg>
    );
}

// card only shows what it's given and reports taps
// page decides what these mean
export default function BouquetCard({ bouquet, liked, onToggleLike, onOpen }) {
    const price = startingPrice(bouquet);
    // bouquets have no names, so screen readers get a description of the flowers instead
    const label = bouquet.label ?? bouquet.name ?? "this bouquet";
    const [broken, setBroken] = useState(false);

    return (
        <article className="bq-card">
            <button type="button" className="bq-card__media" onClick={() => onOpen?.(bouquet.id)}>
                {bouquet.image && !broken && (
                    <img src={bouquet.image} alt={label} loading="lazy" onError={() => setBroken(true)} />
                )}
            </button>

            <div className="bq-card__row">
                <p className="bq-card__price">{peso.format(price)}</p>
                <button
                    type="button"
                    className="bq-card__heart"
                    aria-pressed={liked}
                    aria-label={liked ? `Remove ${label} from favorites` : `Add ${label} to favorites`}
                    onClick={() => onToggleLike?.(bouquet.id)}
                > 
                    <Heart filled={liked} />
                </button>
            </div>
        </article>
    );
}