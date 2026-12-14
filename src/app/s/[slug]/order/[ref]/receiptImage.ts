// Client-side downscale before uploading a receipt. Same approach as src/components/ImageUploader.tsx (prepareImage),
// copied here because that file doesn't export it. Hosting functions take ~6 MB per request and phone screenshots
// can be bigger; the server re-encodes anyway, so 2000px on the long side loses nothing it would keep.

const MAX_SIDE = 2000;
const SKIP_UNDER = 1.5 * 1024 * 1024;
const TARGET = 4.5 * 1024 * 1024;

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** A smaller file ready to upload, or the original when it is fine as is (or can't be decoded here, e.g. HEIC). */
export async function prepareReceipt(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  let img: Awaited<ReturnType<typeof decode>>;
  try {
    img = await decode(file);
  } catch {
    return file;
  }
  try {
    const long = Math.max(img.w, img.h);
    if (file.size <= SKIP_UNDER && long <= MAX_SIDE) return file;
    let side = Math.min(long, MAX_SIDE);
    for (const quality of [0.88, 0.8, 0.72]) {
      const scale = side / long;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.w * scale));
      canvas.height = Math.max(1, Math.round(img.h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img.src, 0, 0, canvas.width, canvas.height);
      let blob = await toBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
      if (!blob) return file;
      if (blob.size <= TARGET) {
        if (long <= MAX_SIDE && blob.size >= file.size) return file;
        const ext = blob.type === "image/webp" ? "webp" : "jpg";
        return new File([blob], `receipt.${ext}`, { type: blob.type, lastModified: file.lastModified });
      }
      side = Math.round(side * 0.8);
    }
    return file;
  } finally {
    img.close();
  }
}
