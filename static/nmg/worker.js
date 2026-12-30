// Only the text field is present in this benchmark. No marker/date fields.
importScripts("ops.js");
const {
  searchTerms,
  normalize,
  tokenizeForIncrementalBm25,
  bm25Idf,
  bm25TfFraction,
} = Ops;
let M,
  N,
  field,
  qtf,
  seen,
  docs,
  stamp = 0;
let expanded, vocab;
const grams = new Map(),
  letters = new Map();
function candidates(t) {
  if (t.length < 2)
    return Ops.isCjkChar(t) ? vocab : letters.get(t) || new Set();
  let shortest;
  for (let j = 1; j < t.length; j++) {
    const list = grams.get(t.slice(j - 1, j + 1)) || [];
    if (!shortest || list.length < shortest.length) shortest = list;
  }
  const matches = new Set(shortest.filter((w) => w.includes(t)));
  if (
    !vocab.has(t) &&
    Ops.allowedOsaDistance(t) &&
    ![...matches].some((w) => w.startsWith(t))
  )
    return vocab;
  return matches;
}
const postings = new Map();
const dec = new TextDecoder();

async function init() {
  const res = await fetch("index.bin", { cache: "no-cache" });
  if (!res.ok) throw Error("Index unavailable");
  const bytes = await new Response(
    res.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const len = new DataView(bytes).getUint32(0, true);
  M = JSON.parse(dec.decode(new Uint8Array(bytes, 4, len)));
  N = M.ids.length;
  expanded = new Float64Array(N);
  vocab = new Set(M.vocab);
  grams.clear();
  letters.clear();
  for (const w of vocab) {
    const first = w[0];
    if (!letters.has(first)) letters.set(first, new Set());
    letters.get(first).add(w);
  }
  for (const w of vocab)
    for (let j = 1; j < w.length; j++) {
      const g = w.slice(j - 1, j + 1);
      if (!grams.has(g)) grams.set(g, []);
      const list = grams.get(g);
      if (list.at(-1) !== w) list.push(w);
    }
  field = new Float64Array(N);
  qtf = new Float64Array(N);
  seen = new Int32Array(N);
  docs = new Uint32Array(N);

  const b = new Uint8Array(bytes, 4 + len);
  let p = 0;
  function get() {
    let v = 0,
      shift = 0;
    for (;;) {
      if (p >= b.length || shift > 28) throw Error("bad varint");
      const x = b[p++];
      v |= (x & 127) << shift;
      if (x < 128) return v;
      shift += 7;
    }
  }
  while (p < b.length) {
    const len = get(),
      term = dec.decode(b.subarray(p, p + len));
    p += len;
    const nf = get(),
      f = new Uint32Array(nf);
    let d = 0;
    for (let j = 0; j < nf; j++) f[j] = d += get();
    const nq = get(),
      q = new Uint32Array(nq),
      tf = new Uint32Array(nq);
    d = 0;
    for (let j = 0; j < nq; j++) {
      q[j] = d += get();
      tf[j] = get();
    }
    const ne = get(),
      e = new Uint32Array(ne),
      freq = new Uint32Array(ne);
    d = 0;
    for (let j = 0; j < ne; j++) {
      e[j] = d += get();
      freq[j] = get();
    }
    postings.set(term, { f, q, tf, e, freq });
  }
}
function tokens(s) {
  const f = searchTerms(normalize(s)),
    q = new Map();
  for (const w of tokenizeForIncrementalBm25(s)) q.set(w, (q.get(w) || 0) + 1);
  const { regular, singleChars } = Ops.extractQueryTokensWithSingleChar(s),
    weights = new Map();
  const terms = [...new Set([...regular, ...singleChars])];
  for (const t of terms) {
    const xs = Ops.expandQueryTermsAgainstVocab([t], candidates(t), {
      prefix: true,
      substring: true,
      fuzzy: true,
      singleChar: true,
    });
    for (const x of xs)
      weights.set(
        x.matchedTerm,
        Math.max(weights.get(x.matchedTerm) || 0, x.weight),
      );
  }
  return {
    f,
    q,
    weights,
    singles: terms.filter((t) => t.length === 1 && Ops.isCjkChar(t)),
  };
}
function rank({ f, q, weights, singles }) {
  let count = 0,
    fmax = 0,
    qmax = 0;
  stamp++;
  function touch(i) {
    if (seen[i] === stamp) return;
    seen[i] = stamp;
    docs[count++] = i;
    field[i] = 0;
    qtf[i] = 0;
    expanded[i] = 0;
  }
  for (const t of f) {
    const ids = postings.get(t)?.f;
    if (!ids?.length) continue;
    const idf = bm25Idf(N, ids.length);
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j];
      touch(i);
      const tf = 1 / Math.max(0.25, 0.25 + 0.75 * (M.fl[i] / M.fAvg));
      field[i] += idf * bm25TfFraction(tf, 1.2);
      if (field[i] > fmax) fmax = field[i];
    }
  }
  for (const [t, k] of q) {
    const list = postings.get(t);
    if (!list?.q.length) continue;
    const idf = bm25Idf(N, list.q.length) * ((9 * k) / (8 + k));
    for (let j = 0; j < list.q.length; j++) {
      const i = list.q[j];
      touch(i);
      qtf[i] +=
        idf *
        bm25TfFraction(list.tf[j], 1.5 * (0.25 + 0.75 * (M.dl[i] / M.qAvg)));
      if (qtf[i] > qmax) qmax = qtf[i];
    }
  }
  let peak = 0;
  for (const [t, w] of weights) {
    const { e, freq } = postings.get(t);
    const weight = w * bm25Idf(N, e.length);
    for (let j = 0; j < e.length; j++) {
      const i = e[j];
      touch(i);
      expanded[i] +=
        weight *
        bm25TfFraction(freq[j], 1.2 * (0.25 + 0.75 * (M.el[i] / M.eAvg)));
      peak = Math.max(peak, expanded[i]);
    }
  }
  const counts = new Map();
  for (const ch of singles)
    for (const i of M.single[ch] || []) counts.set(i, (counts.get(i) || 0) + 1);
  for (const [i, h] of counts) {
    touch(i);
    expanded[i] += 0.55 * h;
    peak = Math.max(peak, expanded[i]);
  }
  const scale = fmax || qmax ? 0.35 * (0.465 + 0.693) : 1;
  const ew = peak ? 1 / peak : 0;
  const fw = fmax ? 0.465 / fmax : 0,
    qw = qmax ? 0.693 / qmax : 0;
  const top = [];
  for (let c = 0; c < count; c++) {
    const i = docs[c],
      score = fw * field[i] + qw * qtf[i] + scale * (ew * expanded[i]),
      id = M.ids[i];
    if (top.length === 10 && score < top[9].score) continue;
    let j = top.length;
    while (
      j &&
      (score > top[j - 1].score ||
        (score === top[j - 1].score && id < top[j - 1].id))
    )
      j--;
    if (j < 10) {
      top.splice(j, 0, { id, score, i });
      if (top.length > 10) top.length = 10;
    }
  }
  return top.map((x) => ({ url: x.id, title: M.titles[x.i] }));
}

let ready;
self.onmessage = async ({ data: { id, query } }) => {
  try {
    await (ready ??= init());
    const hits = query
      ? rank(tokens(query))
      : M.ids.slice(0, 5).map((url, i) => ({ url, title: M.titles[i] }));
    postMessage({ id, hits });
  } catch (err) {
    ready = null;
    postMessage({ id, error: String(err) });
  }
};
