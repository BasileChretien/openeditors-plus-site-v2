// Which columns a Parquet file lacks, read from its footer at build time, so
// a page whose DuckDB queries need a column fails the build instead of the
// visitor's browser. A Parquet file ends with its footer (the schema, where
// every column name is stored as text), the footer's length as a 4-byte
// little-endian integer, and the magic bytes "PAR1".

const MAGIC = "PAR1";
const TAIL = 8; // footer length + magic

export function parquetColumnsMissing(bytes: Uint8Array, names: readonly string[]): string[] {
  const n = bytes.length;
  // One byte per character, so a name's bytes are found whatever surrounds them.
  const text = (from: number, to: number) => new TextDecoder("latin1").decode(bytes.subarray(from, to));
  if (n < MAGIC.length + TAIL || text(0, 4) !== MAGIC || text(n - 4, n) !== MAGIC) {
    throw new Error("not a Parquet file (no PAR1 magic at both ends)");
  }
  const footerLength = new DataView(bytes.buffer, bytes.byteOffset + n - TAIL, 4).getUint32(0, true);
  if (footerLength > n - TAIL - MAGIC.length) {
    throw new Error(`Parquet footer length ${footerLength} exceeds the file`);
  }
  const footer = text(n - TAIL - footerLength, n - TAIL);
  return names.filter((name) => !footer.includes(name));
}
