// Tests for src/lib/parquet.ts: run with `node --test scripts/parquet.test.mjs`
// (Node strips the TypeScript types).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parquetColumnsMissing } from "../src/lib/parquet.ts";

// PAR1, some data, the footer, its length (little-endian), PAR1.
const file = (footer, data = "rows multi_editor_id rows") => {
  const enc = new TextEncoder();
  const f = enc.encode(footer);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, f.length, true);
  return new Uint8Array([...enc.encode("PAR1"), ...enc.encode(data), ...f, ...len, ...enc.encode("PAR1")]);
};

test("a column named in the footer is present", () => {
  assert.deepEqual(parquetColumnsMissing(file("\x15editor\x15multi_editor_id"), ["editor", "multi_editor_id"]), []);
});

test("a column outside the footer is missing, even when its name is in the data", () => {
  assert.deepEqual(parquetColumnsMissing(file("\x15editor\x15journal"), ["multi_editor_id", "editor"]), [
    "multi_editor_id",
  ]);
});

test("a file without the magic bytes or with a footer longer than the file is refused", () => {
  assert.throws(() => parquetColumnsMissing(new TextEncoder().encode("not a parquet file"), ["x"]), /not a Parquet/);
  const bad = file("\x15editor");
  bad[bad.length - 8] = 0xff;
  assert.throws(() => parquetColumnsMissing(bad, ["editor"]), /exceeds the file/);
});

test("the explore page's parquet carries the columns its queries read apart from the table", () => {
  const bytes = readFileSync(new URL("../public/data/editors.parquet", import.meta.url));
  assert.deepEqual(parquetColumnsMissing(bytes, ["editor", "multi_editor_id", "role_is_former"]), []);
});
