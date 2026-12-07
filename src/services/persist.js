// src/services/persist.js
//
// Keeps app state and scroll positions alive across tab switches and reloads.
//
//   usePersistentState(key, initial, { validate })  -> like useState, but saved
//   useScrollMemory(ref, key)                       -> remembers scrollTop per key
//   clearPersisted(prefix)                          -> wipe saved state (e.g. "manual:")
//   forgetScroll(key)                               -> reset one saved scroll position
//
// sessionStorage = survives reloads, cleared when the tab closes.
// Swap to localStorage below if it should survive closing the browser too.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const PREFIX = "fdl:";
const storage = () => {
    try { return window.sessionStorage; } catch { return null; }
};

function read(key) {
    try {
        const raw = storage()?.getItem(PREFIX + key);
        return raw == null ? undefined : JSON.parse(raw);
    } catch {
        return undefined;
    }
}

function write(key, value) {
    try {
        const s = storage();
        if (!s) return;
        if (value === undefined) s.removeItem(PREFIX + key);
        else s.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
        // quota exceeded / private mode / unserializable: skip silently
    }
}

/** Remove every saved key that starts with `prefix` (no prefix = everything). */
export function clearPersisted(prefix = "") {
    const s = storage();
    if (!s) return;
    const full = PREFIX + prefix;
    Object.keys(s).filter((k) => k.startsWith(full)).forEach((k) => s.removeItem(k));
    if (prefix === "") positions = {};
}

/**
 * Drop-in replacement for useState. The value is restored from storage on first
 * render (if it passes `validate`) and saved whenever it changes.
 */
export function usePersistentState(key, initial, { validate } = {}) {
    const [value, setValue] = useState(() => {
        const saved = read(key);
        if (saved !== undefined && (!validate || validate(saved))) return saved;
        return typeof initial === "function" ? initial() : initial;
    });

    useEffect(() => {
        write(key, value);
    }, [key, value]);

    return [value, setValue];
}

// ---------- scroll memory ----------

let positions = read("scroll") || {};
let saveTimer;

const flushPositions = () => write("scroll", positions);
const savePositionsSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushPositions, 200);
};

if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushPositions);
}

/** Forget the saved scroll position for one key (next visit starts at the top). */
export function forgetScroll(key) {
    delete positions[key];
    savePositionsSoon();
}

/**
 * Remember and restore the scroll position of a scroll container, per `key`.
 *
 *   const ref = useRef(null);
 *   useScrollMemory(ref, view);            // ref -> the element that scrolls
 *   useScrollMemory(null, "page-name");    // or null if the whole window scrolls
 *
 * When `key` changes, the new key's saved position is restored. Content that
 * loads late (feeds, images) is handled by retrying for about a second.
 */
export function useScrollMemory(ref, key, enabled = true) {
    const keyRef = useRef(key);
    const restoring = useRef(false);
    const getScroller = () => ref?.current ?? document.scrollingElement;

    // save: record position as the user scrolls
    useEffect(() => {
        if (!enabled) return;
        const el = getScroller();
        if (!el) return;
        const target = el === document.scrollingElement ? window : el;
        const onScroll = () => {
            if (restoring.current) return;
            positions[keyRef.current] = el.scrollTop;
            savePositionsSoon();
        };
        target.addEventListener("scroll", onScroll, { passive: true });
        return () => target.removeEventListener("scroll", onScroll);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled]);

    // restore: runs before paint whenever the key changes
    useLayoutEffect(() => {
        keyRef.current = key;
        if (!enabled) return;
        const el = getScroller();
        if (!el) return;

        const wanted = positions[key] ?? 0;
        let tries = 0;
        let raf = 0;
        restoring.current = true;

        const giveUp = () => { tries = Infinity; };
        const inputs = ["wheel", "touchstart", "keydown"];
        inputs.forEach((t) => window.addEventListener(t, giveUp, { passive: true }));

        const attempt = () => {
            el.scrollTop = wanted;
            // content may not be tall enough yet; keep trying for ~40 frames
            if (Math.abs(el.scrollTop - wanted) < 2 || tries++ > 40) {
                restoring.current = false;
                return;
            }
            raf = requestAnimationFrame(attempt);
        };
        attempt();

        return () => {
            cancelAnimationFrame(raf);
            restoring.current = false;
            inputs.forEach((t) => window.removeEventListener(t, giveUp));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, enabled]);
}