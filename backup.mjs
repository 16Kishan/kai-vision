export function validate(data) {
  const str = (x) => typeof x === "string";
  const num = (x) => Number.isSafeInteger(x) && x >= 0;
  const map = (x, test) =>
    x !== null &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.values(x).every(test);
  const valid = (d) =>
    d &&
    str(d.name) &&
    str(d.subject) &&
    Array.isArray(d.pages) &&
    d.pages.length > 0 &&
    d.pages.length <= 200 &&
    d.pages.every(str) &&
    Array.isArray(d.history) &&
    d.history.every(
      (h) =>
        h && str(h.date) && num(h.score) && num(h.total) && h.score <= h.total,
    ) &&
    map(d.misses, num) &&
    map(d.due, (r) => r && num(r.days) && num(r.next));
  if (
    data?.format !== 1 ||
    !str(data.name) ||
    !Array.isArray(data.docs) ||
    !data.docs.length ||
    !data.docs.every(valid)
  )
    throw Error("Invalid KAI Vision backup.");
  return data;
}
