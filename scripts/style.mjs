// New York Focus's style guide for reader-facing text, as code. The source is the newsroom's style guide (the "New York
// Focus Style Guide" Google Doc: Numbers, Commas, Dates, Time, Titles); README › Brand › Editorial style has the rest.
// Running text (deks, sentences, notes) follows the guide's number rules; displays (a featured metric, a table, a chart,
// a hover card) and figures where precision matters (vote totals) take numerals, exact figures and "%" (Decisions,
// 2026-12-20): number, count and percent are for running text, figure and pct for displays.
// Import what a build needs:   import { number, count, percent, figure, pct, date, month, time, list, office, chamber }
//                               from "./style.mjs";
// Tests: scripts/style.test.mjs (part of npm test). Pulled together from the 2026 projects, each of which had its own.
// Not done here, so mind them in the text around these: a sentence never starts with a numeral (spell it out, or
// reword); ages and a noun before a number take numerals ("grade 5", "room 9"); a full date mid-sentence takes a comma
// after its year ("the Jan. 18, 2022, executive budget").

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const SCALES = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"]];

// Whole numbers from zero to nine in words, the rest in figures with commas: "six", "12", "1,308,045". { round: true }
// for a rounded number of a million or more: "1 million", "24.7 billion", "370 million" (one decimal at most).
export function number(x, { round = false } = {}) {
  if (Number.isInteger(x) && x >= 0 && x < 10) return WORDS[x];
  if (round) for (const [size, name] of SCALES) if (Math.abs(x) >= size)
    return `${(Math.round((x / size) * 10) / 10).toLocaleString("en-US")} ${name}`;
  return x.toLocaleString("en-US");
}

// A number and its noun: "one bill", "six bills", "1,126 bills"; count(2, "county", "counties").
export const count = (x, one, many = `${one}s`) => `${number(x)} ${x === 1 ? one : many}`;

const fixed = (x, digits) => x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Running text: a percentage in figures and the word, never "%": "5 percent", "45.2 percent" ({ digits }; 0 by default).
export const percent = (x, { digits = 0 } = {}) => `${fixed(x, digits)} percent`;

// Displays: a number in figures, exactly, whatever its size: "6", "1,308,045".
export const figure = (x) => x.toLocaleString("en-US");

// Displays: a percentage with "%": "45.2%" ({ digits }; 1 by default), "6%" ({ digits: 0 }).
export const pct = (x, { digits = 1 } = {}) => `${fixed(x, digits)}%`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November",
  "December"];
// The style guide's abbreviations, for a full date (month, day and year).
const SHORT = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const NY = "America/New_York";

// The New York calendar day of a moment, "YYYY-MM-DD" (a UTC timestamp after 7 or 8 pm is already the next day in UTC).
export const nyDay = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" })
  .format(new Date(at));
const parts = (d) => (typeof d === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(d) ? d : nyDay(d)).split("-").map(Number);

// A day, as the style guide writes it: "December 4" (spelled out with a day alone); with { year: true }, a full date,
// abbreviated: "Dec. 4, 2026". Headlines avoid abbreviations: { year: true, spell: true } gives "December 4, 2026".
// { short: true }, "Dec. 4", only for a label that must be brief. Takes "YYYY-MM-DD" (a calendar day, as is) or a
// moment (a Date or a timestamp, read as its day in New York).
export function date(d, { year = false, spell = false, short = false } = {}) {
  const [y, m, n] = parts(d);
  const abbr = (year && !spell) || (short && !spell);
  return `${(abbr ? SHORT : MONTHS)[m - 1]} ${n}${year ? `, ${y}` : ""}`;
}

// A month, spelled out alone or with its year: "January", "January 2022" ({ year: true }; no comma between them).
// Takes "YYYY-MM", "YYYY-MM-DD" or a moment.
export function month(d, { year = false } = {}) {
  const [y, m] = parts(d);
  return `${MONTHS[m - 1]}${year ? ` ${y}` : ""}`;
}

// A moment's time in New York: "10:30 pm", "12:50 am", "9 pm" (no ":00" on the hour, which the guide allows before am
// or pm); lowercase, without periods, never "p.m.".
export function time(at) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: NY, hour: "numeric", minute: "2-digit", hour12: true })
    .formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return `${p.hour}${p.minute === "00" ? "" : `:${p.minute}`} ${p.dayPeriod.toLowerCase()}`;
}

// A list with the serial comma: "A", "A and B", "A, B, and C"; list(xs, "or").
export function list(xs, and = "and") {
  if (xs.length < 3) return xs.join(` ${and} `);
  return `${xs.slice(0, -1).join(", ")}, ${and} ${xs.at(-1)}`;
}

const which = (chamber, fn) => {
  const c = String(chamber).toLowerCase();
  if (/senate/.test(c)) return "Senate";
  if (/assembly/.test(c)) return "Assembly";
  throw new Error(`${fn}: unknown chamber "${chamber}" (Senate or Assembly)`);
};

// A state legislator's title before a name, never abbreviated and without "state": "Senator Joe Thornton",
// "Assemblymember Tom Smith". { state: true } gives "state Senator", "state Assemblymember", only where state and
// federal offices are mixed or it would otherwise be unclear (capitalize it at the start of a sentence).
export function office(chamber, { state = false } = {}) {
  const title = which(chamber, "office") === "Senate" ? "Senator" : "Assemblymember";
  return state ? `state ${title}` : title;
}

// A chamber's name: "New York Senate", "New York Assembly"; { state: true } "state Senate", "state Assembly" (as office).
export function chamber(c, { state = false } = {}) {
  return `${state ? "state" : "New York"} ${which(c, "chamber")}`;
}
