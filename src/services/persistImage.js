// persistImage.js — converts temporary S3 image URLs into permanent compressed JPEG data URLs (never expire)

import { proxiedImage } from "./proxiedImage";

const MAX_WIDTH = 432;
const MAX_HEIGHT = 576;
const JPEG_QUALITY = 0.78;
const FETCH_TIMEOUT_MS = 6000;

function isAlreadyPermanent(src) {
  if (!src || typeof src !== "string") return true;
  if (src.startsWith("data:image/")) return true;
  if (src.startsWith("/")) return true;
  if (src.includes("firebasestorage.googleapis.com")) return true;
  return false;
}

// Loads a Blob into an HTMLImageElement and compresses it onto a 3:4 canvas as JPEG
function compressBlobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_WIDTH / img.naturalWidth, MAX_HEIGHT / img.naturalHeight);
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#FFFCF2";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to decode image for compression"));
    };

    img.src = objectUrl;
  });
}

// Returns a permanent, non-expiring data:image/jpeg URL for temporary S3 previews (falls back to original src)
export async function makePermanentImageUrl(src) {
  if (isAlreadyPermanent(src)) return src;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(proxiedImage(src), { signal: controller.signal });
    if (!response.ok) return src;
    const blob = await response.blob();
    return await compressBlobToDataUrl(blob);
  } catch (err) {
    console.warn("[persistImage] Falling back to original URL:", err?.message);
    return src;
  } finally {
    clearTimeout(timer);
  }
}
