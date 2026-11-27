import assert from "node:assert/strict";
import test from "node:test";
import { begin, advance, edit, cancelEdit, chapters } from "../app/book.mjs";

test("third answer stops at review, editing preserves other chapters", () => {
  assert.deepEqual(chapters.map(c => c.id), ["narrative","styles","placement"]);
  let book = begin();
  assert.equal(advance(book, "   "), book);
  for (const value of ["New chapter", "Minimal", "Wrist"]) book = advance(book, value);
  assert.equal(book.page, "review");
  const original = book.answers;
  const editing = edit(book, 1);
  assert.deepEqual(cancelEdit(editing).answers, original);
  book = advance(editing, "  Botanical  ");
  assert.equal(book.page, "review");
  assert.deepEqual(book.answers, {...original, styles: "Botanical"});
});
