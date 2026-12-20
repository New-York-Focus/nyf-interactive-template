// New York Focus's style guide for reader-facing text, as code (README › Brand › Editorial style; Decisions, 2026-11-04
// and 2026-11-05). Import what a build needs:   import { number, count, date, time, list, office } from "./style.mjs";
// Tests: scripts/style.test.mjs (part of npm test). Pulled together from the 2026 projects, each of which had its own.

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

// Whole numbers from zero to nine in words, the rest in figures with commas: "six", "12", "1,126".
export const number = (x) => (Number.isInteger(x) && x >= 0 && x < 10 ? WORDS[x] : x.toLocaleString("en-US"));

// A number and its noun: "one bill", "six bills", "1,126 bills"; count(2, "county", "counties").
export const count = (x, one, many = `${one}s`) => `${number(x)} ${x === 1 ? one : many}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November",
  "December"];
// Only where a heading or label must be brief (the style guide's abbreviations; March to July are never shortened).
const SHORT = ["Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const NY = "America/New_York";

// The New York calendar day of a moment, "YYYY-MM-DD" (a UTC timestamp after 7 or 8 pm is already the next day in UTC).
export const nyDay = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" })
  .format(new Date(at));

// A day: "December 4"; { year: true } "December 4, 2026"; { short: true } "Dec. 4". Takes "YYYY-MM-DD" (a calendar
// day, as is) or a moment (a Date or a timestamp, read as its day in New York).
export function date(d, { year = false, short = false } = {}) {
  const day = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : nyDay(d);
  const [y, m, n] = day.split("-").map(Number);
  return `${(short ? SHORT : MONTHS)[m - 1]} ${n}${year ? `, ${y}` : ""}`;
}

// A moment's time in New York: "10:30 pm", "12:50 am", "9 pm" (no ":00" on the hour); never "p.m.".
export function time(at) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: NY, hour: "numeric", minute: "2-digit", hour12: true })
    .formatToParts(new Date(at)).map((p) => [p.type, p.value]));
  return `${parts.hour}${parts.minute === "00" ? "" : `:${parts.minute}`} ${parts.dayPeriod.toLowerCase()}`;
}

// A list with the Oxford comma: "A", "A and B", "A, B, and C"; list(xs, "or").
export function list(xs, and = "and") {
  if (xs.length < 3) return xs.join(` ${and} `);
  return `${xs.slice(0, -1).join(", ")}, ${and} ${xs.at(-1)}`;
}

// A state legislator's title before a name, as New York Focus writes it: "Senator" and "Assemblymember" (one word).
// "State Senator" where the reader might take "Senator" for a US senator (README › Brand › Editorial style).
export function office(chamber, { state = false } = {}) {
  const c = String(chamber).toLowerCase();
  if (/senate/.test(c)) return state ? "State Senator" : "Senator";
  if (/assembly/.test(c)) return "Assemblymember";
  throw new Error(`office: unknown chamber "${chamber}" (Senate or Assembly)`);
}
