import  { useEffect, useRef, useState } from "react";

const SHOW_AFTER    = 100;  // ms: loads faster than this, never show the cover
const MIN_VISIBLE   = 100;  // ms: once shown it stays at least this long

export default function useLoadingCover() {
    const [phase, setPhase]     = useState("idle");     // idle | cover | hold | reveal
    const [loading, setLoading] = useState(false);
    const shownAt = useRef(0);

    // loading has lasted longer than SHOW_AFTER, so show the cover
    useEffect(() => {
        if (!loading || phase !== "idle") return;
        const t = setTimeout(() => {
            shownAt.current = Date.now();
            setPhase("cover");
        }, SHOW_AFTER);
        return () => clearTimeout(t);   // finished early: cancel, nothing shows
    }, [loading, phase]);

    // cover is up and loading is done, so slide it away (after minimum time)
    useEffect(() => {
        if (phase !== "hold" || loading) return;
        const wait = Math.max(0, MIN_VISIBLE - (Date.now() - shownAt.current));
        const t = setTimeout(() => setPhase("reveal"), wait);
        return () => clearTimeout(t);
    }, [phase, loading]);

    // cover calls this when each animation finishes
    const onStep = () => {
        if (phase === "cover") setPhase("hold");
        else if (phase === "reveal") setPhase("idle");
    };

    // if an animation event never fires, move on anyway
    useEffect(() => {
        if (phase !== "cover" && phase !== "reveal") return;
        const t = setTimeout(onStep, 1000);
        return () => clearTimeout(t);
    }, [phase]);

    return { phase, setLoading, onStep };
}