// Tests for scripts/style.mjs, run by npm test (node --test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { number, count, date, nyDay, time, list, office } from "./style.mjs";

test("numbers: zero to nine in words, the rest in figures with commas", () => {
  assert.deepEqual([0, 1, 9, 10, 12, 1126, 1000000].map(number), ["zero", "one", "nine", "10", "12", "1,126", "1,000,000"]);
  assert.equal(number(-3), "-3");
  assert.equal(number(2.5), "2.5");
});

test("counts: the number and its noun", () => {
  assert.equal(count(1, "bill"), "one bill");
  assert.equal(count(6, "bill"), "six bills");
  assert.equal(count(1126, "bill"), "1,126 bills");
  assert.equal(count(0, "bill"), "zero bills");
  assert.equal(count(2, "county", "counties"), "two counties");
});

test("dates: months spelled out, abbreviated only when asked", () => {
  assert.equal(date("2026-12-04"), "December 4");
  assert.equal(date("2026-12-04", { year: true }), "December 4, 2026");
  assert.equal(date("2026-09-30", { short: true }), "Sept. 30");
  assert.equal(date("2026-06-01", { short: true }), "June 1");
  assert.equal(date("2026-03-18", { short: true, year: true }), "March 18, 2026");
});

test("dates: a moment is its New York day", () => {
  assert.equal(nyDay("2026-11-04T03:30:00Z"), "2026-11-03");          // 10:30 pm on November 3 in New York
  assert.equal(date("2026-11-04T03:30:00Z"), "November 3");
  assert.equal(date(new Date("2026-07-01T04:30:00Z")), "July 1");     // 12:30 am EDT
});

test("times: am and pm, no :00 on the hour, in New York", () => {
  assert.equal(time("2026-11-04T03:30:00Z"), "10:30 pm");             // EST
  assert.equal(time("2026-11-04T05:50:00Z"), "12:50 am");
  assert.equal(time("2026-11-04T02:00:00Z"), "9 pm");
  assert.equal(time("2026-07-01T16:00:00Z"), "12 pm");                // EDT
  assert.equal(time("2026-07-01T13:05:00Z"), "9:05 am");
});

test("lists: the Oxford comma", () => {
  assert.equal(list([]), "");
  assert.equal(list(["A"]), "A");
  assert.equal(list(["A", "B"]), "A and B");
  assert.equal(list(["A", "B", "C"]), "A, B, and C");
  assert.equal(list(["A", "B", "C"], "or"), "A, B, or C");
});

test("offices: Senator and Assemblymember", () => {
  assert.equal(office("SENATE"), "Senator");
  assert.equal(office("Senate", { state: true }), "State Senator");
  assert.equal(office("ASSEMBLY"), "Assemblymember");
  assert.equal(office("State Assembly"), "Assemblymember");
  assert.throws(() => office("House"), /unknown chamber/);
});
