/* ------------------------------------------------------------------
    LoginPrompt.jsx - reusable pop-up component for guest users
------------------------------------------------------------------- */

import { useEffect, useRef } from "react";
import blumeIcon from "../../assets/images/blume.png";
import "./LoginPrompt.css";

// a native <dialog>: browser traps focus, closes on Escape, dims page behind it
// Supports both the full guest login prompt (with perks/onLogin/onJoin) and simple notice popups (with buttonLabel="OK").
export default function LoginPrompt({
    title,
    lead,
    perks,
    onLogin,
    onJoin,
    buttonLabel,
    onClose,
}) {
    const ref = useRef(null);
    const showLoginActions = Boolean(onLogin || onJoin || perks?.length);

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
                {lead && <p className={`lp__lead${showLoginActions ? "" : " is-notice"}`}>{lead}</p>}

                {showLoginActions ? (
                    <>
                        <h3 className="lp__ask">Do you wish to continue with Log-in?</h3>
                        {perks?.length > 0 && (
                            <ul className="lp__perks">
                                {perks.map((p) => <li key={p}>{p}</li>)}
                            </ul>
                        )}

                        <div className="lp__actions">
                            <button type="button" className="btn btn--outline" onClick={onLogin}>Log In</button>
                            <button type="button" className="btn" onClick={onJoin}>Join Now</button>                   
                        </div>
                        <button type="button" className="link" onClick={onClose}>Maybe Later</button>
                    </>
                ) : (
                    <button type="button" className="lp__ok" onClick={onClose}>
                        {buttonLabel || "OK"}
                    </button>
                )}
            </div>
        </dialog>
    );
}
