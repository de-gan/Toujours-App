/** Where a photo was taken leaves the file; everything else in it stays, at the same place. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { stripLocation } from "../../src/features/media/client/strip-location.ts";

const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const join = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));
const has = (bytes, s) => Buffer.from(bytes).includes(Buffer.from(s, "latin1"));

/** A TIFF block: the camera's make, orientation 6, and 48° 51′ N in a GPS directory. */
function exif(little) {
  const out = new DataView(new ArrayBuffer(128));
  const u16 = (at, v) => out.setUint16(at, v, little);
  const u32 = (at, v) => out.setUint32(at, v, little);
  const entry = (at, tag, type, count, value) => { u16(at, tag); u16(at + 2, type); u32(at + 4, count); if (type === 3) u16(at + 8, value); else u32(at + 8, value); };
  u16(0, little ? 0x4949 : 0x4d4d); u16(2, 42); u32(4, 8);
  u16(8, 3);
  entry(10, 0x010f, 2, 6, 50);
  entry(22, 0x0112, 3, 1, 6);
  entry(34, 0x8825, 4, 1, 56);
  new Uint8Array(out.buffer).set(text("Apple\0"), 50);
  u16(56, 2);
  entry(58, 1, 2, 2, 0); out.setUint8(66, 0x4e);
  entry(70, 2, 5, 3, 90);
  [48, 1, 51, 1, 2377, 100].forEach((v, i) => u32(90 + i * 4, v));
  return new Uint8Array(out.buffer);
}
const jpeg = (...segments) => join([0xff, 0xd8], ...segments.map(([marker, body]) => join([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255], body)), [0xff, 0xda, 1, 2, 3, 0xff, 0xd9]);

for (const little of [true, false]) {
  test(`EXIF, ${little ? "little" : "big"}-endian: the GPS directory is emptied, the rest is untouched`, () => {
    const block = exif(little);
    const source = jpeg([0xe1, join(text("Exif\0\0"), block)]);
    const out = stripLocation(source);
    const start = 12;
    assert.equal(out.length, source.length);
    assert.deepEqual(out.subarray(0, start + 56), source.subarray(0, start + 56));
    assert.ok(out.subarray(start + 56, start + 114).every((b) => b === 0));
    assert.deepEqual(out.subarray(start + 114), source.subarray(start + 114));
    assert.notDeepEqual(out, source);
    assert.deepEqual(stripLocation(out), out);
  });
}

test("the same block inside a HEIC or WebP file is found too", () => {
  for (const head of [join([0, 0, 0, 24], text("ftypheic"), new Uint8Array(40)), join(text("RIFF"), [0, 0, 0, 0], text("WEBPEXIF"), [128, 0, 0, 0])]) {
    const out = stripLocation(join(head, exif(false), [9, 9]));
    assert.ok(out.subarray(head.length + 56, head.length + 114).every((b) => b === 0));
    assert.ok(has(out, "Apple"));
  }
});

test("XMP and IPTC: places go, other words stay, and no length changes", () => {
  const xmp = `<x:xmpmeta><rdf:RDF><rdf:Description exif:GPSLatitude="48,51.4N" photoshop:City='Paris' xmp:Rating="5"><exif:GPSLongitude>2,21.1E</exif:GPSLongitude><Iptc4xmpExt:LocationShown><rdf:Bag><rdf:li>Montmartre</rdf:li></rdf:Bag></Iptc4xmpExt:LocationShown><dc:title>Us</dc:title></rdf:Description></rdf:RDF></x:xmpmeta>`;
  const field = (id, value) => join([0x1c, 2, id, 0, value.length], text(value));
  const iptc = join(text("Photoshop 3.0\0"), text("8BIM\x04\x04"), [0, 0, 0, 0, 0, 30], field(90, "Lyon"), field(5, "Holiday"), field(101, "France"));
  const source = jpeg([0xe1, join(text("http://ns.adobe.com/xap/1.0/\0"), text(xmp))], [0xed, iptc]);
  const out = stripLocation(source);
  assert.equal(out.length, source.length);
  for (const gone of ["48,51", "Paris", "2,21", "Montmartre", "Lyon", "France"]) assert.ok(!has(out, gone), gone);
  for (const kept of ['xmp:Rating="5"', "<dc:title>Us</dc:title>", "Holiday", "</x:xmpmeta>"]) assert.ok(has(out, kept), kept);
});

test("PNG: text is left out, EXIF loses only its GPS, the picture's own chunks are kept whole", () => {
  const chunk = (type, body) => join([0, 0, 0, body.length], text(type), body, [1, 2, 3, 4]);
  const head = [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10];
  const [ihdr, idat, iend] = [chunk("IHDR", [1, 2]), chunk("IDAT", [7, 7, 7]), chunk("IEND", [])];
  const out = stripLocation(join(head, ihdr, chunk("eXIf", exif(false)), chunk("iTXt", text("48.85")), idat, iend));
  const start = 8 + ihdr.length;
  const kept = out.subarray(start, start + 12 + 128);
  assert.ok(has(kept, "Apple") && kept.subarray(8 + 56, 8 + 114).every((b) => b === 0));
  assert.equal(Buffer.from(kept).readUInt32BE(8 + 128), crc32(kept.subarray(4, 8 + 128)));
  assert.deepEqual(join(out.subarray(0, start), out.subarray(start + kept.length)), join(head, ihdr, idat, iend));
});

test("a photo without a place, a broken one and an empty one come back as they were", () => {
  const plain = jpeg([0xe0, text("JFIF\0")]);
  const cut = jpeg([0xe1, join(text("Exif\0\0"), exif(true).subarray(0, 30))]);
  for (const source of [plain, cut, new Uint8Array(0), text("II*\0")]) assert.deepEqual(stripLocation(source), source);
});
