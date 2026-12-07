// quotaService.js — collective AI image credits shared across Manual Customization and Create with Blume

import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const GUEST_STORAGE_KEY = "fleur_guest_image_quota";
const GUEST_LIMIT = 1;
const USER_DAILY_LIMIT = 5;

// Returns today's date in Philippine time (YYYY-MM-DD) so daily credits reset at midnight PH time
export function getTodayDateKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

export function getDailyLimit(isGuest = false) {
  return isGuest ? GUEST_LIMIT : USER_DAILY_LIMIT;
}

// Reads guest quota from localStorage
function readGuestQuota() {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const used = Number(parsed?.used) || 0;
    return { used: Math.min(used, GUEST_LIMIT), max: GUEST_LIMIT };
  } catch {
    return { used: 0, max: GUEST_LIMIT };
  }
}

function writeGuestQuota(used) {
  try {
    localStorage.setItem(
      GUEST_STORAGE_KEY,
      JSON.stringify({ used, date: getTodayDateKey() })
    );
  } catch {
    // ignore storage restrictions
  }
}

// Normalizes a Firestore imageQuota object (daily reset for signed-in users; 1 total for guests)
function normalizeQuota(imageQuota, isGuest = false) {
  const max = getDailyLimit(isGuest);
  const today = getTodayDateKey();

  if (isGuest) {
    const remoteUsed = Math.min(Number(imageQuota?.used) || 0, max);
    const localUsed = readGuestQuota().used;
    const used = Math.max(remoteUsed, localUsed);
    if (used > localUsed) writeGuestQuota(used);
    return { used, max, date: today };
  }

  const isToday = imageQuota?.date === today;
  const used = isToday ? Math.min(Number(imageQuota?.used) || 0, max) : 0;
  return { used, max, date: today };
}

// Subscribes to real-time collective quota updates (shared between Manual Customization & Create with Blume)
export function watchImageQuota(uid, isGuest, onChange) {
  if (!uid) {
    if (isGuest) {
      onChange(readGuestQuota());
    } else {
      // Logged-in user's profile is still loading — never leak guest localStorage quota
      onChange({ used: 0, max: USER_DAILY_LIMIT, date: getTodayDateKey() });
    }
    return () => {};
  }

  const userRef = doc(db, "users", uid);
  return onSnapshot(
    userRef,
    (snap) => {
      const data = snap.exists() ? snap.data() : {};
      onChange(normalizeQuota(data.imageQuota, isGuest));
    },
    () => {
      const max = getDailyLimit(isGuest);
      const fallbackUsed = isGuest ? readGuestQuota().used : 0;
      onChange({ used: fallbackUsed, max, date: getTodayDateKey() });
    }
  );
}

// Deducts 1 collective credit after a successful image generation (never called on failed generations)
export async function consumeImageCredit(uid, isGuest = false) {
  const max = getDailyLimit(isGuest);
  const today = getTodayDateKey();

  if (!uid) {
    const current = readGuestQuota();
    const nextUsed = Math.min(current.used + 1, max);
    writeGuestQuota(nextUsed);
    return { ok: true, used: nextUsed, max, remaining: Math.max(0, max - nextUsed) };
  }

  const userRef = doc(db, "users", uid);

  try {
    const snap = await getDoc(userRef);
    const current = normalizeQuota(snap.exists() ? snap.data()?.imageQuota : null, isGuest);
    const nextUsed = Math.min(current.used + 1, max);

    if (isGuest) {
      writeGuestQuota(nextUsed);
    }

    await setDoc(
      userRef,
      { imageQuota: { used: nextUsed, date: today } },
      { merge: true }
    );

    return { ok: true, used: nextUsed, max, remaining: Math.max(0, max - nextUsed) };
  } catch {
    if (isGuest) {
      const current = readGuestQuota();
      const nextUsed = Math.min(current.used + 1, max);
      writeGuestQuota(nextUsed);
      return { ok: true, used: nextUsed, max, remaining: Math.max(0, max - nextUsed) };
    }
    return { ok: false, used: 0, max, remaining: max };
  }
}
