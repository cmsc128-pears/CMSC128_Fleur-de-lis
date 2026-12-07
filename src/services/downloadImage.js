import { proxiedImage } from "./proxiedImage";

// Downloads an image URL as a file
// Some servers (S3 included) answer with a generic type such as "binary/octet-stream",
// which saves as a "stream" file. So the real image type is read from the file itself.
async function imageTypeOf(blob) {
  if (blob.type.startsWith("image/")) return blob.type;
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const is = (...bytes) => bytes.every((v, i) => b[i] === v);
  if (is(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (is(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (is(0x47, 0x49, 0x46)) return "image/gif";
  return "image/png";
}

export async function downloadImage(src, baseName = "fleur-bouquet") {
  try {
    const res = await fetch(proxiedImage(src));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.blob();
    const type = await imageTypeOf(raw);
    const blob = raw.type === type ? raw : new Blob([raw], { type });   // fix the type
    const ext = type.split("/")[1].replace("jpeg", "jpg");

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    console.error("Download failed, opening the image instead:", err);
    window.open(src, "_blank", "noopener");
    return false;
  }
}