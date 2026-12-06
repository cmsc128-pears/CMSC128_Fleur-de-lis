/* ------------------------------------------------------------------
    BouquetCard.jsx - two-column bouquet grid with price, heart or
    favorite toggle (guest-safe), and empty-state reset
------------------------------------------------------------------- */

import "./BouquetCard.css";
import { peso } from "../../data/bouquet.js";

const startingPrice = (b) => (b.tiers?.length ? Math.min(...b.tiers.map((t) => t.price)) : null);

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

    return (
        <article className="bq-card">
            <button type="button" className="bq-card__media" onClick={() => onOpen?.(bouquet.id)}>
                {bouquet.image && <img src={bouquet.image} alt={bouquet.name} />}
            </button>

            <div className="bq-card__row">
                <p className="bq-card__price">{peso.format(price)}</p>
                <button
                    type="button"
                    className="bq-card__heart"
                    aria-pressed={liked}
                    aria-label={liked ? `Remove ${bouquet.name} from favorites` : `Add ${bouquet.name} to favorites`}
                    onClick={() => onToggleLike?.(bouquet.id)}
                > 
                    <Heart filled={liked} />
                </button>
            </div>
        </article>
    );
}
