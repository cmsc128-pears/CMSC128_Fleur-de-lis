/* ------------------------------------------------------------------
    LoginPrompt.jsx - reusable pop-up component for guest users
------------------------------------------------------------------- */

import { useEffect, useRef } from "react";
import blumeIcon from "../../assets/images/blume.png";
import "./LoginPrompt.css";

// a native <dialog>: browser traps focus, closes on Escape, dims page behind it
export default function LoginPrompt({ title, lead, perks, onLogin, onJoin, onClose }) {
    const ref = useRef(null);

    useEffect(() => {
        const el = ref.current;
        if (!el.open) el.showModal();
    }, []);

    return (
        <dialog
            ref={ref}
            className="lp"
            aria-labelledby="lp-title"
            onClose={onClose}
            /* tap on dimmed area closes it */
            onClick={(e) => e.target === e.currentTarget && onClose()}  
        >
            <div className="lp__card">
                <button type="button" className="lp__x" aria-label="Close" onClick={onClose}>×</button>

                <img className="lp__mascot" src={blumeIcon} alt="" />
                <h2 id="lp-title" className="lp__title brand">{title}</h2>
                <p className="lp__lead">{lead}</p>

                <h3 className="lp__ask">Do you wish to continue with Log-in?</h3>
                <ul className="lp__perks">
                    {perks.map((p) => <li key={p}>{p}</li>)}
                </ul>

                <div className="lp__actions">
                    <button type="button" className="btn btn--outline" onClick={onLogin}>Log In</button>
                    <button type="button" className="btn" onClick={onJoin}>Join Now</button>                   
                </div>
                <button type="button" className="link" onClick={onClose}>Maybe Later</button>
            </div>
        </dialog>
    );
}
