/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Decode an uploaded or camera photo, respecting EXIF orientation. The pixels
// stay in memory; nothing is uploaded or stored.

/**
 * @param {Blob & { name?: string, type: string }} file
 * @returns {Promise<ImageBitmap>}
 */
export async function decodeImageFile(file) {
  const name = file.name ?? "";
  if (RAW.test(name)) throw new Error(RAW_HELP);
  return decodeBlob(file).catch(() => {
    throw new Error(isHeic(file.type, name) ? HEIC_HELP : "That file couldn't be opened as an image. Try a JPG or PNG.");
  });
}

const RAW = /\.(cr[23w]|nef|arw|dng|raf|orf|rw[2l])$/i;
const RAW_HELP = "That's a camera RAW file, which browsers can't open. Save or export it as JPEG first.";
const HEIC_HELP =
  "This browser can't open HEIC photos. Open this page in Safari, or on an iPhone set Settings › Camera › Formats to Most Compatible.";

/** @param {string} type @param {string} name */
function isHeic(type, name) {
  return /hei[cf]/i.test(type) || /\.hei[cf]$/i.test(name);
}

/**
 * Decode with EXIF orientation applied. Falls back to an <img>, which applies
 * orientation by default, for browsers without the imageOrientation option.
 * @param {Blob} blob
 * @returns {Promise<ImageBitmap>}
 */
async function decodeBlob(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
