const stop = new Set(
  "this that with from what when where which how why does are the and for into can have has its using explain about your these their will also give tell used use".split(
    " ",
  ),
);
const words = (s) =>
  (s.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) || []).filter(
    (w) => w.length > 2 && !stop.has(w),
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
  const keys = new Set(words(q));
  return rows
    .map((r) => ({
      ...r,
      score:
        r.tokens.filter((w) => keys.has(w)).length /
        Math.pow(1 + r.tokens.length, 0.2),
    }))
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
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
