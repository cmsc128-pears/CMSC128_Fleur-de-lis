// aiSessionService.js — persists Create with Blume conversations & gallery previews across devices via users/{uid} + localStorage

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";

const MAX_STORED_SESSIONS = 20;

const storageKeyFor = (uid, isGuest) =>
  `fleur_ai_sessions_${isGuest || !uid ? "guest" : uid}`;

// Recursively removes `undefined` fields so Firestore setDoc never rejects a payload
function stripUndefined(value) {
  if (Array.isArray(value)) {
    return value.map(stripUndefined);
  }
  if (value && typeof value === "object") {
    const clean = {};
    Object.entries(value).forEach(([key, val]) => {
      if (val !== undefined) {
        clean[key] = stripUndefined(val);
      }
    });
    return clean;
  }
  return value;
}

// Normalizes a loaded session into the exact shape CreateWithBlume expects
function normalizeSession(raw) {
  return {
    id: raw.id,
    title: raw.title || "Conversation #1",
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    quickChips: Array.isArray(raw.quickChips) ? raw.quickChips : [],
    interactionId: raw.interactionId || undefined,
    pendingSummary: raw.pendingSummary || null,
    galleryItems: Array.isArray(raw.galleryItems) ? raw.galleryItems : [],
    updatedAt: Number(raw.updatedAtMs ?? raw.updatedAt) || Date.now(),
  };
}

function buildCleanPayload(uid, conversation) {
  const updatedAtMs = Number(conversation.updatedAt) || Date.now();
  return stripUndefined({
    id: conversation.id,
    userId: uid || "guest",
    persona: "blume",
    title: conversation.title || "Conversation #1",
    messages: conversation.messages || [],
    quickChips: conversation.quickChips || [],
    interactionId: conversation.interactionId || null,
    pendingSummary: conversation.pendingSummary || null,
    galleryItems: conversation.galleryItems || [],
    updatedAtMs,
  });
}

// Reads sessions synchronously from localStorage for instant restore across page navigation
export function readLocalAISessions(uid, isGuest = false) {
  try {
    const raw = localStorage.getItem(storageKeyFor(uid, isGuest));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map(normalizeSession).sort((a, b) => b.updatedAt - a.updatedAt)
      : [];
  } catch {
    return [];
  }
}

function writeLocalAISessions(uid, isGuest, sessions) {
  try {
    const toStore = sessions.slice(0, MAX_STORED_SESSIONS).map((s) =>
      stripUndefined({
        ...s,
        updatedAtMs: Number(s.updatedAt) || Date.now(),
      })
    );
    localStorage.setItem(storageKeyFor(uid, isGuest), JSON.stringify(toStore));
  } catch {
    // ignore storage quota restrictions
  }
}

// Loads saved conversations from localStorage and merges with Firestore (users/{uid}.blumeSessions + ai_sessions)
export async function loadAISessions(uid, isGuest = false) {
  const localSessions = readLocalAISessions(uid, isGuest);
  if (isGuest || !uid) return localSessions;

  const userDocSessions = [];
  const legacySessions = [];

  // Primary cross-device store: users/{uid}.blumeSessions (same doc already writable for profile & quota)
  try {
    const userSnap = await getDoc(doc(db, "users", uid));
    const blumeMap = userSnap.exists() ? userSnap.data()?.blumeSessions : null;
    if (blumeMap && typeof blumeMap === "object") {
      Object.entries(blumeMap).forEach(([id, data]) => {
        if (data && typeof data === "object") {
          userDocSessions.push(normalizeSession({ id: data.id || id, ...data }));
        }
      });
    }
  } catch (err) {
    console.warn("[aiSessionService] users/{uid} session read failed:", err?.message);
  }

  // Secondary legacy read from top-level ai_sessions collection (if allowed by Firestore rules)
  try {
    const q = query(collection(db, "ai_sessions"), where("userId", "==", uid));
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      legacySessions.push(normalizeSession({ id: d.id, ...d.data() }));
    });
  } catch {
    // ignore if ai_sessions collection is restricted by security rules
  }

  // Merge all sources by session ID, keeping the newest copy of each
  const mergedById = new Map();
  for (const s of [...localSessions, ...legacySessions, ...userDocSessions]) {
    const prev = mergedById.get(s.id);
    if (!prev || s.updatedAt >= prev.updatedAt) {
      mergedById.set(s.id, s);
    }
  }

  const merged = Array.from(mergedById.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_SESSIONS);

  writeLocalAISessions(uid, isGuest, merged);

  // Backfill any local-only sessions up to users/{uid}.blumeSessions so other devices see them
  const remoteIds = new Set(userDocSessions.map((s) => s.id));
  const missingRemotely = merged.filter(
    (s) => !remoteIds.has(s.id) && (s.messages.length > 0 || s.galleryItems.length > 0)
  );
  if (missingRemotely.length > 0) {
    const backfillMap = {};
    missingRemotely.forEach((s) => {
      backfillMap[s.id] = buildCleanPayload(uid, s);
    });
    void setDoc(
      doc(db, "users", uid),
      { blumeSessions: backfillMap },
      { merge: true }
    ).catch((err) => {
      console.warn("[aiSessionService] Backfill sync failed:", err?.message);
    });
  }

  return merged;
}

// Saves a conversation immediately to localStorage AND users/{uid}.blumeSessions (for cross-device sync)
export async function saveAISession(uid, isGuest, conversation) {
  if (!conversation?.id) return;

  const cleanPayload = buildCleanPayload(uid, conversation);

  // Always save locally first so navigating between pages never loses chats or gallery images
  const existingLocal = readLocalAISessions(uid, isGuest).filter(
    (s) => s.id !== cleanPayload.id
  );
  writeLocalAISessions(uid, isGuest, [
    normalizeSession(cleanPayload),
    ...existingLocal,
  ]);

  if (isGuest || !uid) return;

  // Primary cross-device save on users/{uid}
  try {
    await setDoc(
      doc(db, "users", uid),
      {
        blumeSessions: {
          [cleanPayload.id]: cleanPayload,
        },
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[aiSessionService] users/{uid} session save failed:", err?.message);
  }

  // Best-effort mirror to ai_sessions collection
  try {
    await setDoc(
      doc(db, "ai_sessions", cleanPayload.id),
      {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // ignore if ai_sessions collection is restricted by security rules
  }
}

// Deletes a conversation from localStorage, users/{uid}.blumeSessions, and ai_sessions
export async function deleteAISession(uid, isGuest, sessionId) {
  if (!sessionId) return;

  const remaining = readLocalAISessions(uid, isGuest).filter((s) => s.id !== sessionId);
  writeLocalAISessions(uid, isGuest, remaining);

  if (isGuest || !uid) return;

  try {
    await updateDoc(doc(db, "users", uid), {
      [`blumeSessions.${sessionId}`]: deleteField(),
    });
  } catch (err) {
    console.warn("[aiSessionService] users/{uid} session delete failed:", err?.message);
  }

  try {
    await deleteDoc(doc(db, "ai_sessions", sessionId));
  } catch {
    // ignore if ai_sessions collection is restricted
  }
}
