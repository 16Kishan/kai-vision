// Optional, bounded daily flashcard history in format-1 snapshots.
export const REVIEW_DAYS_LIMIT=366;
export const REVIEW_DAY_COUNT_LIMIT=1000000;
export function reviewDayKey(now=new Date()) {
  const date=new Date(now);
  return String(date.getFullYear()).padStart(4,"0")+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function validReviewDay(key) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;
  const date=new Date(key+"T00:00:00.000Z");
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===key;
}
export function validReviewLog(log) {
  return log!==null && typeof log==="object" && !Array.isArray(log) &&
    Object.keys(log).length<=REVIEW_DAYS_LIMIT && Object.entries(log).every(([key,counts])=>
      validReviewDay(key) && Array.isArray(counts) && counts.length===4 &&
      counts.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=REVIEW_DAY_COUNT_LIMIT) &&
      counts.some(n=>n>0));
}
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
    (d.bookmarks === undefined || (Array.isArray(d.bookmarks) && d.bookmarks.every(p => Number.isInteger(p) && p>=1 && p<=d.pages.length) && new Set(d.bookmarks).size===d.bookmarks.length)) &&
    (d.annotations === undefined || (map(d.annotations, x=>str(x)&&x.length<=12000) && Object.keys(d.annotations).every(p=>/^[1-9]\d*$/.test(p)&&Number(p)<=d.pages.length))) &&
    (d.reviewDaily === undefined || validReviewLog(d.reviewDaily)) &&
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
