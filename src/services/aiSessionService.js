// aiSessionService.js — persists Create with Blume conversations & gallery previews to localStorage + Firestore

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";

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
    const toStore = sessions.slice(0, 20).map((s) =>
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

// Loads saved conversations from localStorage and merges with Firestore for logged-in users
export async function loadAISessions(uid, isGuest = false) {
  const localSessions = readLocalAISessions(uid, isGuest);
  if (isGuest || !uid) return localSessions;

  try {
    const q = query(collection(db, "ai_sessions"), where("userId", "==", uid));
    const snap = await getDocs(q);
    const remoteSessions = snap.docs.map((d) =>
      normalizeSession({ id: d.id, ...d.data() })
    );

    // Merge local + remote by session ID, keeping the newest copy of each
    const mergedById = new Map();
    for (const s of [...localSessions, ...remoteSessions]) {
      const prev = mergedById.get(s.id);
      if (!prev || s.updatedAt >= prev.updatedAt) {
        mergedById.set(s.id, s);
      }
    }

    const merged = Array.from(mergedById.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
    writeLocalAISessions(uid, isGuest, merged);
    return merged;
  } catch (err) {
    console.warn("[aiSessionService] Firestore load fallback to local:", err?.message);
    return localSessions;
  }
}

// Saves a conversation immediately to localStorage AND Firestore (for logged-in users)
export async function saveAISession(uid, isGuest, conversation) {
  if (!conversation?.id) return;

  const updatedAtMs = Number(conversation.updatedAt) || Date.now();
  const cleanPayload = stripUndefined({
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

  // Always save locally first so navigating between pages never loses chats or gallery images
  const existingLocal = readLocalAISessions(uid, isGuest).filter(
    (s) => s.id !== cleanPayload.id
  );
  writeLocalAISessions(uid, isGuest, [
    normalizeSession(cleanPayload),
    ...existingLocal,
  ]);

  if (isGuest || !uid) return;

  try {
    await setDoc(
      doc(db, "ai_sessions", cleanPayload.id),
      {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[aiSessionService] Firestore save skipped (kept locally):", err?.message);
  }
}

// Deletes a conversation from localStorage AND Firestore (for logged-in users)
export async function deleteAISession(uid, isGuest, sessionId) {
  if (!sessionId) return;

  const remaining = readLocalAISessions(uid, isGuest).filter((s) => s.id !== sessionId);
  writeLocalAISessions(uid, isGuest, remaining);

  if (isGuest || !uid) return;

  try {
    await deleteDoc(doc(db, "ai_sessions", sessionId));
  } catch (err) {
    console.warn("[aiSessionService] Firestore delete skipped:", err?.message);
  }
}
