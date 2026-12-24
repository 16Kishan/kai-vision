const stop = new Set(
  "this that with from what when where which how why does are the and for into can have has its using explain about your these their will also give tell used use".split(
    " ",
  ),
);
const words = (s) =>
  (s.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) || []).filter(
    (w) => (w.length > 2 || ["os", "ip", "io", "ai", "db", "ui", "ux"].includes(w)) && !stop.has(w),
  );
export function index(pages) {
  let rows = [],
    freq = new Map();
  pages.forEach((page, i) => {
    for (let text of page.split(/(?<=[.!?।])\s+|\n+/)) {
      text = text.trim();
      if (text.length < 15) continue;
      const tokens = [...new Set(words(text))];
      for (let w of tokens) freq.set(w, (freq.get(w) || 0) + 1);
      rows.push({ text, page: i + 1, tokens });
    }
  });
  for (let r of rows) {
    r.weight =
      r.tokens.reduce((a, w) => a + Math.log(1 + freq.get(w)), 0) /
      Math.sqrt(1 + r.tokens.length);
    const match = r.text.match(/^(.{2,35}?) (?:is|are|means|refers to) /i);
    r.term =
      match?.[1] ||
      r.text.match(/\b[A-Za-z]{4,}\b/g)?.find((w) => words(w).length);
  }
  return rows;
}
export function search(rows, q) {
  const keys = [...new Set(words(q))];
  if (!keys.length) return [];
  const df = new Map(keys.map(k => [k, rows.filter(r => r.tokens.includes(k)).length]));
  const phrase = keys.join(" ");
  return rows.map(r => {
    const matches = keys.filter(k => r.tokens.includes(k));
    const termMatches = matches.filter(k => words(r.term || "").includes(k)).length;
    const score = matches.reduce((sum,k) => sum + 1 + Math.log((rows.length + 1) / (df.get(k) + 1)), 0);
    return {...r, score: matches.length ? (score + termMatches * 1.2 +
      (keys.length > 1 && words(r.text).join(" ").includes(phrase) ? 2 : 0)) *
      (matches.length / keys.length) / Math.pow(1+r.tokens.length,.2) : 0};
  }).filter(r=>r.score).sort((a,b)=>b.score-a.score || a.page-b.page).slice(0,4);
}
export function deck(rows) {
  const seen = new Set();
  return rows
    .filter((r) => {
      if (!r.term || seen.has(r.term.toLowerCase())) return false;
      seen.add(r.term.toLowerCase());
      return true;
    })
    .map((r) => ({ ...r, question: r.text.replaceAll(r.term, "_____") }));
}

// Select source sentences, never invent facts. Balance importance and coverage.
export function summarize(rows, limit = 5) {
  const chosen = [], candidates = rows.filter(r => r.tokens.length >= 3);
  const remaining = [...candidates];
  while (chosen.length < limit && remaining.length) {
    const similarity = (a, b) => a.tokens.filter(t => b.tokens.includes(t)).length /
      Math.max(1, Math.min(a.tokens.length, b.tokens.length));
    remaining.sort((a,b) => rank(b) - rank(a));
    function rank(r) {
      const overlap = Math.max(0, ...chosen.map(c => similarity(c,r)));
      const samePage = chosen.filter(c => c.page === r.page).length;
      return r.weight / (1 + samePage * .35) * (1 - overlap * .85);
    }
    const best = remaining.shift();
    if (chosen.some(c => similarity(c,best) >= .85)) continue;
    chosen.push(best);
  }
  return chosen.sort((a,b) => a.page - b.page || rows.indexOf(a) - rows.indexOf(b));
}

// Build two question formats, preserving the underlying flashcard key and term.
export function quizQuestions(cards, misses = {}, mode = 'mixed', limit = 10, random = Math.random) {
  const unique = cards.filter((c,i) => cards.findIndex(x => x.term.toLowerCase() === c.term.toLowerCase()) === i);
  if (unique.length < 2) return [];
  const shuffle = items => [...items].map(item => ({item, key:random()})).sort((a,b)=>a.key-b.key).map(x=>x.item);
  const ordered = shuffle(unique);
  if (mode === 'weak') ordered.sort((a,b) => (misses[b.term] || 0) - (misses[a.term] || 0));
  return ordered.slice(0,limit).map((card,i) => {
    const reverse = i % 2 === 1;
    // Reverse questions use the exact original source sentence with its term masked.
    const display = c => reverse ? c.question : c.term;
    const answer = display(card);
    const distractors = shuffle(unique.filter(c => c !== card))
      .map(display).filter((v,j,all)=>v !== answer && all.indexOf(v) === j).slice(0,3);
    return {...card, prompt: reverse ? 'Which description matches “' + card.term + '”?' : card.question,
      answer, options: shuffle([answer, ...distractors])};
  }).filter(q => q.options.length >= 2);
}


// Metadata-only filtering keeps the library quick, even for large PDFs.
// Results retain their original document references; no stored records are mutated.
export function libraryView(docs, {query = "", subject = "", sort = "recent"} = {}) {
  const normalize = value => String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const subjects = [...new Map(docs.map(doc => [normalize(doc.subject), doc.subject])).values()]
    .filter(Boolean).sort((a,b) => a.localeCompare(b));
  const items = docs.map((doc, position) => ({doc, position}))
    .filter(({doc}) => (!subject || normalize(doc.subject) === normalize(subject)) &&
      terms.every(term => normalize(doc.name + " " + doc.subject).includes(term)));
  if (sort === "title") items.sort((a,b) => a.doc.name.localeCompare(b.doc.name) || a.position-b.position);
  if (sort === "pages") items.sort((a,b) => b.doc.pages.length-a.doc.pages.length || a.position-b.position);
  return {subjects, items, pages:docs.reduce((sum,doc)=>sum+doc.pages.length,0)};
}
