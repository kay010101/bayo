import { inflateSync } from "node:zlib";

/**
 * WOFF 1.0 → raw sfnt (TTF/OTF) bytes. WOFF is just the sfnt tables, each optionally zlib-compressed,
 * behind a 44-byte header, so node's zlib is all we need (HarfBuzz wants the raw font).
 * Throws on anything that is not WOFF 1.0.
 */
export function woffToSfnt(woff: Uint8Array): Buffer {
  const buf = Buffer.from(woff.buffer, woff.byteOffset, woff.byteLength);
  if (buf.length < 44 || buf.readUInt32BE(0) !== 0x774f4646 /* "wOFF" */) throw new Error("not a WOFF 1.0 file");
  const flavor = buf.readUInt32BE(4);
  const count = buf.readUInt16BE(12);

  const tables: { tag: number; checksum: number; data: Buffer }[] = [];
  for (let i = 0; i < count; i++) {
    const o = 44 + i * 20;
    const tag = buf.readUInt32BE(o);
    const offset = buf.readUInt32BE(o + 4);
    const compLength = buf.readUInt32BE(o + 8);
    const origLength = buf.readUInt32BE(o + 12);
    const checksum = buf.readUInt32BE(o + 16);
    const raw = buf.subarray(offset, offset + compLength);
    const data = compLength < origLength ? inflateSync(raw) : raw;
    if (data.length !== origLength) throw new Error("bad WOFF table length");
    tables.push({ tag, checksum, data });
  }

  // sfnt header + table directory (tables keep WOFF's order, which the spec requires to be sorted by tag).
  const pad = (n: number) => (n + 3) & ~3;
  let size = 12 + 16 * count;
  for (const t of tables) size += pad(t.data.length);
  const out = Buffer.alloc(size);
  let entrySelector = 0;
  while (1 << (entrySelector + 1) <= count) entrySelector++;
  const searchRange = (1 << entrySelector) * 16;
  out.writeUInt32BE(flavor, 0);
  out.writeUInt16BE(count, 4);
  out.writeUInt16BE(searchRange, 6);
  out.writeUInt16BE(entrySelector, 8);
  out.writeUInt16BE(count * 16 - searchRange, 10);

  let offset = 12 + 16 * count;
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    out.writeUInt32BE(t.tag, o);
    out.writeUInt32BE(t.checksum, o + 4);
    out.writeUInt32BE(offset, o + 8);
    out.writeUInt32BE(t.data.length, o + 12);
    t.data.copy(out, offset);
    offset += pad(t.data.length);
  });
  return out;
}
