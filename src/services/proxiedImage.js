// Generated images live on S3, which does not send CORS headers, so the browser
// refuses to read them for the export ("blocked by CORS policy").
// Fix: ask our own server for the image instead. In dev, Vite forwards
// /img-proxy/... to S3 (see vite.config.js), so the browser sees a same-origin file.
const S3_HOST = "s3.us-east-1.amazonaws.com";

export function proxiedImage(src) {
  if (!src || typeof src !== "string" || !/^https?:/i.test(src)) return src;  // imports, blob:, data:
  try {
    const u = new URL(src);
    if (u.host !== S3_HOST) return src;
    return `/img-proxy${u.pathname}${u.search}`;
  } catch {
    return src;
  }
}