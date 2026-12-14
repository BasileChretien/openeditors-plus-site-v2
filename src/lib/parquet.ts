// Which columns a Parquet file lacks, read from its footer at build time, so
// a page whose DuckDB queries need a column fails the build instead of the
// visitor's browser. A Parquet file ends with its footer (the schema, in
// Thrift's compact encoding), the footer's length as a 4-byte little-endian
// integer, and the magic bytes "PAR1". The schema stores each column name as
// its byte length (a varint) followed by its UTF-8 bytes, so a name is looked
// up whole, with its length in front: "editor" is not found inside
// "multi_editor_id", nor "multi_editor_id" inside "multi_editor_ids".

const MAGIC = "PAR1";
const TAIL = 8; // footer length + magic

// The columns the /explore page's build requires: its filtered map counts
// editors with multi_editor_id (queryFilteredMapPoints).
export const EXPLORE_PARQUET_COLUMNS: readonly string[] = ["multi_editor_id"];

// One character per byte, so a byte sequence is found as a substring.
const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 0x80);
  }
  out.push(n);
  return out;
}

function stored(name: string): string {
  const utf8 = new TextEncoder().encode(name);
  return latin1(new Uint8Array([...varint(utf8.length), ...utf8]));
}

export function parquetColumnsMissing(bytes: Uint8Array, names: readonly string[]): string[] {
  const n = bytes.length;
  if (n < MAGIC.length + TAIL || latin1(bytes.subarray(0, 4)) !== MAGIC || latin1(bytes.subarray(n - 4)) !== MAGIC) {
    throw new Error("not a Parquet file (no PAR1 magic at both ends)");
  }
  const footerLength = new DataView(bytes.buffer, bytes.byteOffset + n - TAIL, 4).getUint32(0, true);
  if (footerLength > n - TAIL - MAGIC.length) {
    throw new Error(`Parquet footer length ${footerLength} exceeds the file`);
  }
  const footer = latin1(bytes.subarray(n - TAIL - footerLength, n - TAIL));
  return names.filter((name) => !footer.includes(stored(name)));
}
