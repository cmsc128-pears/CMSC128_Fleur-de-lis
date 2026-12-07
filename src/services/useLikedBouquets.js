// -------------------------------------------------------------------------
//  useLikedBouquets.js
//  One shared list of liked preset bouquets for the whole app, so a heart tapped on the
//  Home feed is already filled on Bouquet Details and shows up in Profile > Liked Designs.
//
//  const { likedIds, isLiked, toggleLike, likeError, clearLikeError } = useLikedBouquets();
//    likedIds        array of bouquet ids, oldest like first
//    isLiked(id)     true if this bouquet is liked
//    toggleLike(id)  flips the heart right away, then saves to users/{uid}.likedBouquets.
//                    if the save fails, the heart flips back and likeError says so.
//    likeError       a message to show (App puts it in a Toast), or ""
//
//  Guests (anonymous sign-in) and signed-out users have no likes. Pages still check
//  isGuest first and show the login prompt instead of calling toggleLike.
// -------------------------------------------------------------------------
import { useCallback, useEffect, useRef, useState } from "react";
import { watchAuth } from "./userService";
import { getLikedBouquetIds, setBouquetLiked } from "./designService";

export default function useLikedBouquets() {
    const [uid, setUid] = useState(null);
    const [likedIds, setLikedIds] = useState([]);
    const [likeError, setLikeError] = useState("");
    const latest = useRef(likedIds);   // the current list, for toggleLike to read without going stale
    latest.current = likedIds;
    // hearts tapped while the saved likes are still loading: id -> liked. the load must not undo them
    const tapsWhileLoading = useRef(null);

    // who is signed in; anonymous guests count as nobody
    useEffect(() => watchAuth((user) => setUid(user && !user.isAnonymous ? user.uid : null)), []);

    // load this user's likes (or clear them on sign-out)
    useEffect(() => {
        let active = true;
        if (!uid) { setLikedIds([]); tapsWhileLoading.current = null; return; }
        tapsWhileLoading.current = new Map();
        getLikedBouquetIds(uid)
            .then((saved) => {
                if (!active) return;
                // saved likes, with any taps made during the load applied on top
                let ids = saved;
                for (const [id, liked] of tapsWhileLoading.current ?? []) {
                    ids = liked ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id);
                }
                tapsWhileLoading.current = null;
                setLikedIds(ids);
            })
            .catch((err) => {
                tapsWhileLoading.current = null;
                console.error("Failed to load liked bouquets:", err);
            });
        return () => { active = false; };
    }, [uid]);

    const isLiked = useCallback((id) => likedIds.includes(id), [likedIds]);

    const toggleLike = useCallback((id) => {
        if (!uid || !id) return;
        const like = !latest.current.includes(id);
        const flip = (on) => {
            tapsWhileLoading.current?.set(id, on);
            setLikedIds((ids) => (on ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id)));
        };

        flip(like);   // show it right away
        setBouquetLiked(uid, id, like).catch((err) => {
            console.error("Couldn't save like:", err);
            flip(!like);   // put the heart back the way it was
            setLikeError(like ? "Couldn't save your like. Please try again." : "Couldn't remove your like. Please try again.");
        });
    }, [uid]);

    const clearLikeError = useCallback(() => setLikeError(""), []);

    return { likedIds, isLiked, toggleLike, likeError, clearLikeError };
}