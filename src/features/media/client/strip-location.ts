/**
 * Takes where a photo was taken out of its file, and nothing else: the
 * pixels, the date, the orientation and the colours stay as they were.
 *
 * Values are blanked in place, at the same length, because JPEG and HEIC
 * files point at their parts by position. PNG has checksums instead: its text
 * chunks are left out, and its EXIF gets a new one. Pure: the tests run it directly.
 */
export function stripLocation(source: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (source[0] === 0x89 && source[1] === 0x50) return withoutPngText(source);
  const bytes = source.slice();
  blankGps(bytes);
  blankXmp(bytes);
  blankIptc(bytes);
  return bytes;
}

/* ------------------------------------------------------------------ EXIF */

const GPS_POINTER = 0x8825;
/** Bytes per value, by TIFF type (1 to 13). */
const TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

/** Every EXIF block in the file, wherever its format keeps it (a JPEG can hold several pictures). */
function blankGps(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let star = bytes.indexOf(0x2a); star !== -1; star = bytes.indexOf(0x2a, star + 1)) {
    // "II*\0" or "MM\0*"
    if (star >= 2 && bytes[star - 1] === 0x49 && bytes[star - 2] === 0x49 && bytes[star + 1] === 0) blankTiff(view, star - 2, true);
    else if (star >= 3 && bytes[star - 1] === 0 && bytes[star - 2] === 0x4d && bytes[star - 3] === 0x4d) blankTiff(view, star - 3, false);
  }
}

function blankTiff(view: DataView, start: number, little: boolean) {
  /** Where a directory begins and how many entries it has; null when it can't be one. */
  const directory = (offset: number) => {
    const at = start + offset;
    if (offset < 8 || at + 2 > view.byteLength) return null;
    const count = view.getUint16(at, little);
    return count > 0 && count <= 512 && at + 2 + count * 12 <= view.byteLength ? { at, count } : null;
  };
  if (start + 8 > view.byteLength) return;
  const main = directory(view.getUint32(start + 4, little));
  if (!main) return;
  for (let i = 0; i < main.count; i++) {
    const entry = main.at + 2 + i * 12;
    if (view.getUint16(entry, little) !== GPS_POINTER || view.getUint16(entry + 2, little) !== 4) continue;
    const gps = directory(view.getUint32(entry + 8, little));
    if (!gps) continue;
    const entries = Array.from({ length: gps.count }, (_, n) => gps.at + 2 + n * 12);
    // GPS tags are numbered 0 to 31: anything else isn't a GPS directory.
    if (!entries.every((at) => view.getUint16(at, little) <= 31 && TYPE_SIZE[view.getUint16(at + 2, little)])) continue;
    for (const at of entries) {
      const size = TYPE_SIZE[view.getUint16(at + 2, little)] * view.getUint32(at + 4, little);
      const value = start + view.getUint32(at + 8, little);
      if (size > 4 && value + size <= view.byteLength) fill(view, value, size);
    }
    // An empty directory: no entries, and none after it.
    fill(view, gps.at, 2 + gps.count * 12);
  }
}

const fill = (view: DataView, at: number, length: number) => new Uint8Array(view.buffer, view.byteOffset + at, length).fill(0);

/* ------------------------------------------------------------- XMP, IPTC */

const PLACE = "(?:exif:GPS\\w+|photoshop:(?:City|State|Country)|Iptc4xmpCore:(?:Location|CountryCode)|Iptc4xmpExt:Location(?:Created|Shown))";
const PLACE_ELEMENT = new RegExp(`<(${PLACE})(?=[\\s/>])(?:[^>]*/>|[\\s\\S]*?</\\1>)`, "g");
const PLACE_ATTRIBUTE = new RegExp(`\\s${PLACE}\\s*=\\s*(?:"[^"]*"|'[^']*')`, "g");

function find(bytes: Uint8Array, text: string, from: number): number {
  const wanted = Array.from(text, (c) => c.charCodeAt(0));
  for (let at = bytes.indexOf(wanted[0], from); at !== -1; at = bytes.indexOf(wanted[0], at + 1)) {
    if (wanted.every((code, i) => bytes[at + i] === code)) return at;
  }
  return -1;
}

function blankXmp(bytes: Uint8Array) {
  for (let start = find(bytes, "<rdf:RDF", 0); start !== -1; ) {
    const end = find(bytes, "</rdf:RDF>", start);
    if (end === -1) return;
    // One character per byte, so positions agree.
    let text = "";
    for (let at = start; at < end; at += 8192) text += String.fromCharCode(...bytes.subarray(at, Math.min(end, at + 8192)));
    for (const pattern of [PLACE_ELEMENT, PLACE_ATTRIBUTE]) {
      for (const match of text.matchAll(pattern)) bytes.fill(0x20, start + match.index, start + match.index + match[0].length);
    }
    start = find(bytes, "<rdf:RDF", end);
  }
}

/** City, sublocation, region, country code and country, as photo editors write them. */
const IPTC_PLACES = [90, 92, 95, 100, 101];

function blankIptc(bytes: Uint8Array) {
  for (let block = find(bytes, "8BIM\x04\x04", 0); block !== -1; block = find(bytes, "8BIM\x04\x04", block + 6)) {
    const name = 1 + (bytes[block + 6] ?? 0);
    let at = block + 6 + name + (name % 2) + 4;
    while (bytes[at] === 0x1c && at + 5 <= bytes.length) {
      const length = (bytes[at + 3] << 8) | bytes[at + 4];
      if (length > 0x7fff) break;
      if (bytes[at + 1] === 2 && IPTC_PLACES.includes(bytes[at + 2])) bytes.fill(0x20, at + 5, at + 5 + length);
      at += 5 + length;
    }
  }
}

/* ------------------------------------------------------------------- PNG */

const PNG_TEXT = ["tEXt", "zTXt", "iTXt"];

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function withoutPngText(source: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
  const out = new Uint8Array(source.length);
  out.set(source.subarray(0, 8));
  let length = 8;
  let at = 8;
  while (at + 12 <= source.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > source.length) break;
    const type = String.fromCharCode(...source.subarray(at + 4, at + 8));
    if (!PNG_TEXT.includes(type)) {
      const chunk = source.slice(at, end);
      if (type === "eXIf") {
        blankGps(chunk);
        new DataView(chunk.buffer).setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
      }
      out.set(chunk, length);
      length += end - at;
    }
    at = end;
  }
  // Whatever follows the last whole chunk isn't part of the picture.
  return out.slice(0, length);
}
