// Compressed, single-file index for the text-only blog corpus.
const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const {
  searchTerms,
  normalize,
  docFieldTerms,
  IncrementalBm25Index,
} = require("./vendor/ops.cjs");
module.exports = function index(folder) {
  const rows = JSON.parse(
    fs.readFileSync(path.join(folder, "index.json"), "utf8"),
  );
  const n = rows.length,
    parts = 1;
  const qtf = new IncrementalBm25Index(),
    fields = new Map(),
    fl = [];
  let totalF = 0,
    totalE = 0;
  const et = new Map(),
    el = [],
    single = new Map();
  for (const [i, row] of rows.entries()) {
    const text = row.title + "\n" + row.content;
    qtf.add(row.permalink, text);
    const norm = normalize(text);
    const expanded = docFieldTerms(norm.match(/[\p{L}\p{N}_+.#-]+/gu) ?? []);
    el.push(expanded.length);
    totalE += expanded.length;
    for (const t of expanded) {
      if (!et.has(t)) et.set(t, []);
      const a = et.get(t);
      if (a.at(-2) === i) a[a.length - 1]++;
      else a.push(i, 1);
    }
    for (const ch of new Set(
      norm.match(
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3005\u30FC\uFF70]/gu,
      ) ?? [],
    )) {
      if (!single.has(ch)) single.set(ch, []);
      single.get(ch).push(i);
    }
    const terms = searchTerms(normalize(text));
    fl.push(terms.length);
    totalF += terms.length;
    for (const t of terms) {
      let list = fields.get(t);
      if (!list) fields.set(t, (list = []));
      list.push(i);
    }
  }

  const terms = [
    ...new Set([...fields.keys(), ...qtf.post.keys(), ...et.keys()]),
  ];
  const header = Buffer.from(
    JSON.stringify({
      parts,
      el,
      eAvg: Math.max(1, totalE / (n || 1)),
      vocab: [...et.keys()],
      single: Object.fromEntries(single),
      ids: qtf.docIds,
      titles: rows.map((x) => x.title),
      dl: qtf.dl,
      fl,
      fAvg: Math.max(1, totalF / (n || 1)),
      qAvg: Math.max(1e-9, qtf.total / (n || 1)),
    }),
  );
  const out = [];
  function put(v) {
    while (v > 127) {
      out.push((v & 127) | 128);
      v >>>= 7;
    }
    out.push(v);
  }
  for (const t of terms.sort()) {
    const b = Buffer.from(t, "utf8");
    put(b.length);
    for (const x of b) out.push(x);
    const f = fields.get(t) || [],
      q = qtf.post.get(t) || [];
    put(f.length);
    let prev = 0;
    for (const doc of f) {
      put(doc - prev);
      prev = doc;
    }
    put(q.length);
    prev = 0;
    for (const { docIdx, tf } of q) {
      put(docIdx - prev);
      prev = docIdx;
      put(tf);
    }
    const e = et.get(t) || [];
    put(e.length / 2);
    prev = 0;
    for (let k = 0; k < e.length; k += 2) {
      put(e[k] - prev);
      prev = e[k];
      put(e[k + 1]);
    }
  }

  const len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  const bytes = zlib.gzipSync(Buffer.concat([len, header, Buffer.from(out)]));
  const file = path.join(folder, "nmg", "index.bin");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", bytes);
  fs.renameSync(file + ".tmp", file);
  console.log("NMG", n, "documents,", bytes.length, "bytes");
};
