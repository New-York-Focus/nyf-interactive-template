// Live-data kit (kits/live-data/README.md): values entered by hand before their official record, for the night a project
// tracking official outcomes (votes, decisions, calls, rulings) learns of them first. From Veto Watch
// (source/manual.mjs and source/decisions-manual.json there; its December 19: 29 decisions, every one later matching the
// record). The rules:
// - each entry names its source (an official document, or New York Focus's own reporting: the project's Decisions say
//   which sources count) and is added by PR;
// - the official record always wins: once a record has its value, the entry steps aside. If they agree, the rebuild warns
//   that the entry can be removed; if they disagree, it warns about the conflict for a person, and the site shows the
//   record's;
// - an entry that doesn't read (an unknown id, no source, a field that fails the project's own check) fails the build.
//
// The file (`source/<what>-manual.json`) is an object keyed by record id, with "_about" for a note on what it holds:
//   { "_about": "…", "A9349": { "value": …, "source": "the press office's list, from Kyle", "added": "2026-12-20", … } }
// What a value is, where it goes and when two agree are the project's: pass them in.

// The entries' mistakes, as messages. `check(id, entry)` returns the project's own messages for an entry.
export function checkEntries(manual, ids, check = () => []) {
  const errors = [];
  for (const [id, e] of Object.entries(manual)) {
    if (id.startsWith('_')) continue;
    if (!ids.has(id)) errors.push(`${id}: not one of the records (use its id)`);
    if (!e || typeof e !== 'object') { errors.push(`${id}: an entry is an object`); continue; }
    if (!String(e.source || '').trim()) errors.push(`${id}: source is required`);
    if (e.added != null && !/^\d{4}-\d\d-\d\d$/.test(e.added)) errors.push(`${id}: added must read like 2026-12-20`);
    for (const m of check(id, e)) errors.push(`${id}: ${m}`);
  }
  return errors;
}

// Applies the entries to the records, in place: { applied, recorded, conflicts }.
// opts: id(record) → its id (default r.id); recorded(record) → the record's own value, or null while there's none;
// agrees(recordValue, entry) → whether they say the same; apply(record, entry) → fills the record from the entry;
// check(id, entry) → the project's messages for an entry (see checkEntries); file (for error messages).
export function applyManual(records, manual, opts) {
  const { id = (r) => r.id, recorded, agrees, apply, check, file = 'the manual file' } = opts;
  const errors = checkEntries(manual, new Set(records.map(id)), check);
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  const out = { applied: [], recorded: [], conflicts: [] };
  for (const r of records) {
    const key = id(r), e = manual[key];
    if (!e || key.startsWith('_')) continue;
    const own = recorded(r);
    if (own != null) {
      if (agrees(own, e)) out.recorded.push(key);
      else out.conflicts.push(`${key}: the record says ${JSON.stringify(own)}, the entry ${JSON.stringify(e)}`);
      continue;
    }
    apply(r, e);
    out.applied.push(key);
  }
  return out;
}

// The rebuild's log: ::warning:: puts each on the run's summary, where a person sees it.
export function logManual(result, file) {
  if (result.applied.length) console.log(`${file}: shown before their record: ${result.applied.join(', ')}`);
  if (result.recorded.length) console.log(`::warning::now in the record, remove from ${file}: ${result.recorded.join(', ')}`);
  for (const c of result.conflicts) console.log(`::warning::${file} disagrees with the record (the record is shown): ${c}`);
}
