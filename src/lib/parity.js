// A line-by-line port of replica-diff/parity.py (replica-skill 77c9436) for the
// in-page calculator. Same weights, credits, rounding, ordering and messages.

const WEIGHT = { must: 3, should: 2, could: 1, p0: 3, p1: 2, p2: 1 };
const CREDIT = { yes: 1.0, done: 1.0, partial: 0.5, no: 0.0, '': 0.0, todo: 0.0 };
const PRIORITY_NAME = { 3: 'must', 2: 'should', 1: 'could' };

export class MatrixError extends Error {}

// Python's round(x, 1): nearest on the exact binary value, ties to even.
// For a double, an exact tie at one decimal means 4x is an odd integer, so
// the fraction is .25 or .75. toFixed rounds those up; Python rounds .25 down.
export function pyRound1(x) {
  const q = x * 4;
  if (Number.isInteger(q) && Math.abs(q % 2) === 1) {
    const frac = Math.abs(x) - Math.floor(Math.abs(x));
    if (frac === 0.25) return Math.sign(x) * (Math.floor(Math.abs(x) * 10) / 10);
  }
  return Number(x.toFixed(1));
}

// csv.reader with the default dialect: comma, double quote, "" inside quotes.
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', i = 0, quoted = false, inQuotes = false, started = false;
  const endField = () => { row.push(field); field = ''; quoted = false; };
  const endRow = () => { endField(); rows.push(row); row = []; started = false; };
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === '' && !quoted) { inQuotes = true; quoted = true; started = true; i++; continue; }
    if (ch === ',') { endField(); started = true; i++; continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      i++;
      if (started || field !== '' || row.length) endRow(); else rows.push([]);
      continue;
    }
    field += ch; started = true; i++;
  }
  if (started || field !== '' || row.length) endRow();
  return rows;
}

// csv.DictReader + parity.load
export function load(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const all = parseCsv(text);
  let r = 0;
  while (r < all.length && all[r].length === 0) r++; // DictReader skips blank rows
  if (r >= all.length) throw new MatrixError('is empty');
  const header = all[r];
  const fields = header.map((f) => f.trim().toLowerCase());
  for (const need of ['feature', 'priority', 'clone']) {
    if (!fields.includes(need)) {
      throw new MatrixError(`has no '${need}' column. Columns needed: feature, area, priority, original, clone, notes`);
    }
  }
  const rows = [];
  let line = 2;
  for (r = r + 1; r < all.length; r++) {
    const vals = all[r];
    if (vals.length === 0) continue; // blank lines are skipped and not numbered
    const n = line++;
    if (vals.length > header.length) {
      // DictReader puts the extra values in a list, and parity.py calls .strip() on it.
      throw new MatrixError(`line ${n} has more values than the header has columns. parity.py itself stops here with a Python error (AttributeError). Put quotes around any value that contains a comma.`);
    }
    const row = {};
    header.forEach((k, j) => { row[(k || '').trim().toLowerCase()] = (vals[j] ?? '').trim(); });
    if (!row.feature) continue;
    row.line = n;
    rows.push(row);
  }
  return rows;
}

const get = (row, k, d) => (k in row ? row[k] : d);

export function score(rows) {
  const counted = [], skipped = [], extras = [], problems = [];
  for (const row of rows) {
    const original = get(row, 'original', 'yes').toLowerCase() || 'yes';
    const clone = get(row, 'clone', '').toLowerCase();
    const prio = get(row, 'priority', '').toLowerCase();
    if (['no', 'n', 'false'].includes(original)) { extras.push(row); continue; }
    if (clone === 'skip') { skipped.push(row); continue; }
    if (!(prio in WEIGHT)) problems.push(`line ${row.line}: priority '${get(row, 'priority', '')}' is not must/should/could, counted as could`);
    if (!(clone in CREDIT)) problems.push(`line ${row.line}: clone '${get(row, 'clone', '')}' is not yes/partial/no/skip, counted as no`);
    counted.push({ ...row, weight: WEIGHT[prio] ?? 1, credit: CREDIT[clone] ?? 0.0 });
  }
  const total = counted.reduce((s, r) => s + r.weight, 0);
  const got = counted.reduce((s, r) => s + r.weight * r.credit, 0);
  const featureScore = total ? (100.0 * got) / total : 0.0;

  const areas = new Map();
  for (const r of counted) {
    const a = get(r, 'area', '') || '(no area)';
    if (!areas.has(a)) areas.set(a, [0.0, 0.0, 0]);
    const t = areas.get(a);
    t[0] += r.weight * r.credit; t[1] += r.weight; t[2] += 1;
  }
  const byArea = [...areas].map(([a, [g, t, n]]) => ({ area: a, score: t ? pyRound1((100.0 * g) / t) : 0.0, features: n }))
    .sort((x, y) => x.score - y.score);

  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  const missing = counted.filter((r) => r.credit < 1.0).sort((x, y) =>
    cmp(-x.weight, -y.weight) || cmp(x.credit, y.credit) || cmp(get(x, 'area', ''), get(y, 'area', '')) || cmp(x.feature, y.feature));

  const brief = (r) => ({
    feature: r.feature,
    area: get(r, 'area', ''),
    priority: PRIORITY_NAME[get(r, 'weight', WEIGHT[get(r, 'priority', '').toLowerCase()] ?? 1)] ?? 'could',
    clone: get(r, 'clone', '') || 'no',
    notes: get(r, 'notes', ''),
  });
  const musts = counted.filter((r) => r.weight === 3);
  return {
    feature_score: pyRound1(featureScore),
    counted: counted.length,
    must_have_done: musts.filter((r) => r.credit === 1.0).length,
    must_have_total: musts.length,
    by_area: byArea,
    missing: missing.map(brief),
    skipped: skipped.map(brief),
    extras: extras.map(brief),
    problems,
  };
}

export function combine(result, visuals) {
  if (visuals.length) {
    const layout = visuals.reduce((s, v) => s + v.score, 0) / visuals.length;
    result.visual = visuals;
    result.layout_score = pyRound1(layout);
    result.overall = pyRound1(0.8 * result.feature_score + 0.2 * layout);
  } else {
    result.overall = result.feature_score;
  }
  return result;
}

const f1 = (x) => pyRound1(x).toFixed(1);
const padR = (s, n) => (s.length >= n ? s : s + ' '.repeat(n - s.length));
const padL = (s, n) => (s.length >= n ? s : ' '.repeat(n - s.length) + s);

export function render(result) {
  const out = [];
  out.push(`Parity: ${f1(result.overall)} / 100`, '');
  out.push(`features ${f1(result.feature_score)}  (${result.counted} counted, must-haves ${result.must_have_done} of ${result.must_have_total} done)`);
  if ('layout_score' in result) out.push(`layout   ${f1(result.layout_score)}  (${result.visual.length} screens compared)`);
  if (result.must_have_done < result.must_have_total) {
    out.push('', `Not shippable yet: ${result.must_have_total - result.must_have_done} must-have features are not done.`);
  }
  out.push('', 'By area, weakest first');
  for (const a of result.by_area) out.push(`- ${padR(a.area, 28)} ${padL(f1(a.score), 5)}  (${a.features} features)`);
  out.push('', 'Missing, in build order');
  if (!result.missing.length) out.push('- nothing. Every counted feature is done.');
  for (const m of result.missing) {
    const note = m.notes ? `  (${m.notes})` : '';
    out.push(`- [${m.priority}] ${m.area || '-'}: ${m.feature}, ${m.clone}${note}`);
  }
  if (result.skipped.length) {
    out.push('', 'Left out on purpose (not scored)');
    for (const m of result.skipped) out.push(`- ${m.feature}: ${m.notes || 'no reason given, add one'}`);
  }
  if (result.extras.length) {
    out.push('', 'Yours, not in the original (not scored)');
    for (const m of result.extras) out.push(`- ${m.feature}`);
  }
  if (result.visual && result.visual.length) {
    out.push('', 'Screens');
    for (const v of [...result.visual].sort((x, y) => x.score - y.score)) out.push(`- ${padR(v.file, 40)} ${padL(f1(v.score), 5)}`);
  }
  if (result.problems.length) {
    out.push('', 'Fix in the matrix');
    for (const p of result.problems) out.push(`- ${p}`);
  }
  return out.join('\n');
}
