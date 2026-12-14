// Tests for src/lib/parquet.ts: run with `node --test scripts/parquet.test.mjs`
// (Node strips the TypeScript types).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXPLORE_PARQUET_COLUMNS, parquetColumnsMissing } from "../src/lib/parquet.ts";

// PAR1, some data, the footer, its length (little-endian), PAR1. Strings are
// written one byte per character (char codes below 256), as the footer's bytes.
const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const file = (footer, data = "rows multi_editor_id rows") => {
  const f = bytes(footer);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, f.length, true);
  return new Uint8Array([...bytes("PAR1"), ...bytes(data), ...f, ...len, ...bytes("PAR1")]);
};
// A column name as the footer's Thrift schema stores it: a field header, the
// name's length as a varint (one byte below 128), then the name.
const col = (name) => "\x48" + String.fromCharCode(name.length) + name;

test("a column named in the footer is present", () => {
  assert.deepEqual(parquetColumnsMissing(file(col("editor") + col("multi_editor_id")), ["editor", "multi_editor_id"]), []);
});

test("a column outside the footer is missing, even when its name is in the data", () => {
  assert.deepEqual(parquetColumnsMissing(file(col("editor") + col("journal")), ["multi_editor_id", "editor"]), [
    "multi_editor_id",
  ]);
});

test("a name is matched whole, never as part of another column's name", () => {
  assert.deepEqual(parquetColumnsMissing(file(col("journal") + col("multi_editor_id")), ["editor"]), ["editor"]);
  assert.deepEqual(parquetColumnsMissing(file(col("multi_editor_ids")), ["multi_editor_id"]), ["multi_editor_id"]);
  assert.deepEqual(parquetColumnsMissing(file(col("old_multi_editor_id")), ["multi_editor_id"]), ["multi_editor_id"]);
});

test("a name of 128 bytes or more is found under its two-byte length", () => {
  const long = "x".repeat(130);
  // 130 is the varint 0x82 0x01.
  assert.deepEqual(parquetColumnsMissing(file("\x48\x82\x01" + long), [long]), []);
  assert.deepEqual(parquetColumnsMissing(file("\x48\x82" + long), [long]), [long]);
});

test("a file without the magic bytes or with a footer longer than the file is refused", () => {
  assert.throws(() => parquetColumnsMissing(bytes("not a parquet file"), ["x"]), /not a Parquet/);
  const bad = file(col("editor"));
  bad[bad.length - 8] = 0xff;
  assert.throws(() => parquetColumnsMissing(bad, ["editor"]), /exceeds the file/);
});

test("the served parquet carries the columns the explore page's build requires", () => {
  const served = readFileSync(new URL("../public/data/editors.parquet", import.meta.url));
  assert.deepEqual(parquetColumnsMissing(served, EXPLORE_PARQUET_COLUMNS), []);
});
