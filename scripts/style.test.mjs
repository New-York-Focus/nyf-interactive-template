// Tests for scripts/style.mjs, run by npm test (node --test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { number, count, percent, figure, pct, date, month, nyDay, time, list, office, chamber } from "./style.mjs";

test("numbers: zero to nine in words, the rest in figures with commas (style guide › Numbers)", () => {
  assert.deepEqual([0, 1, 9, 10, 12, 999999, 1308045].map((x) => number(x)), ["zero", "one", "nine", "10", "12", "999,999", "1,308,045"]);
  assert.equal(number(-3), "-3");
  assert.equal(number(2.5), "2.5");
});

test("numbers: rounded millions and billions in a numeral and the word", () => {
  assert.equal(number(1000000, { round: true }), "1 million");
  assert.equal(number(24700000000, { round: true }), "24.7 billion");
  assert.equal(number(370000000, { round: true }), "370 million");
  assert.equal(number(1308045, { round: true }), "1.3 million");
  assert.equal(number(999999, { round: true }), "999,999");
  assert.equal(number(7, { round: true }), "seven");
});

test("percentages: figures and the word, never %", () => {
  assert.equal(percent(5), "5 percent");
  assert.equal(percent(45.24, { digits: 1 }), "45.2 percent");
  assert.equal(percent(45.6), "46 percent");
});

test("counts: the number and its noun", () => {
  assert.equal(count(1, "bill"), "one bill");
  assert.equal(count(6, "bill"), "six bills");
  assert.equal(count(1126, "bill"), "1,126 bills");
  assert.equal(count(0, "bill"), "zero bills");
  assert.equal(count(2, "county", "counties"), "two counties");
});

test("dates: spelled out with a day, abbreviated in a full date (style guide › Dates)", () => {
  assert.equal(date("2026-12-04"), "December 4");
  assert.equal(date("2022-01-01", { year: true }), "Jan. 1, 2022");
  assert.deepEqual(["2022-03-01", "2022-04-01", "2022-05-01", "2022-06-01", "2022-07-01", "2022-09-01"].map((d) => date(d, { year: true })),
    ["Mar. 1, 2022", "Apr. 1, 2022", "May 1, 2022", "June 1, 2022", "July 1, 2022", "Sept. 1, 2022"]);
  assert.equal(date("2026-12-04", { year: true, spell: true }), "December 4, 2026");   // a headline
  assert.equal(date("2026-11-03", { short: true }), "Nov. 3");                          // a brief label
});

test("months: spelled out, with a year and no comma", () => {
  assert.equal(month("2022-01"), "January");
  assert.equal(month("2021-11", { year: true }), "November 2021");
  assert.equal(month("2026-03-18", { year: true }), "March 2026");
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

test("displays: exact figures and %", () => {
  assert.deepEqual([6, 0, 1308045, 2359473].map(figure), ["6", "0", "1,308,045", "2,359,473"]);
  assert.equal(pct(45.24), "45.2%");
  assert.equal(pct(6, { digits: 0 }), "6%");
  assert.equal(pct(50), "50.0%");
});

test("offices and chambers: without state, unless asked", () => {
  assert.equal(office("SENATE"), "Senator");
  assert.equal(office("ASSEMBLY"), "Assemblymember");
  assert.equal(office("State Assembly"), "Assemblymember");
  assert.equal(office("Senate", { state: true }), "state Senator");
  assert.equal(office("assembly", { state: true }), "state Assemblymember");
  assert.equal(chamber("SENATE"), "New York Senate");
  assert.equal(chamber("Assembly"), "New York Assembly");
  assert.equal(chamber("Senate", { state: true }), "state Senate");
  assert.throws(() => office("House"), /unknown chamber/);
  assert.throws(() => chamber("House"), /unknown chamber/);
});
