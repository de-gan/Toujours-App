/**
 * File signatures. Pure functions, shared by the server's upload check and
 * the tests. The declared Content-Type comes from the browser, so the server
 * compares it with what the file's first bytes say.
 */

/**
 * What the first bytes of a file say it is. The declared Content-Type comes
 * from the browser, so the server checks it against the file signature.
 */
export function sniffMime(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio/wav";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 3) === "ID3") return "audio/mpeg";
  // MPEG audio frame sync: 11 set bits. Layer bits 00 are AAC (ADTS), anything else MP3.
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return (bytes[1] & 0x06) === 0 ? "audio/aac" : "audio/mpeg";
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (["M4A ", "M4B ", "M4P "].includes(brand)) return "audio/mp4";
    if (["heic", "heix", "hevc", "heim", "heis", "hevm", "hevs"].includes(brand)) return "image/heic";
    if (["mif1", "msf1"].includes(brand)) return "image/heif";
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }
  return null;
}

export function sameFamily(declared: string, sniffed: string): boolean {
  if (declared === sniffed) return true;
  const heif = ["image/heic", "image/heif"];
  if (heif.includes(declared) && heif.includes(sniffed)) return true;
  // The same containers hold sound alone: an .m4a may carry a generic brand, audio WebM is WebM.
  const iso = ["video/mp4", "video/quicktime", "audio/mp4"];
  if (iso.includes(declared) && iso.includes(sniffed)) return true;
  return declared === "audio/webm" && sniffed === "video/webm";
}
