import {topicNeed} from "./integrity.mjs";
import {reviewDayKey,REVIEW_DAYS_LIMIT,REVIEW_DAY_COUNT_LIMIT} from "./backup.mjs";
// Deterministic adaptive intervals for a self-rated study session.
const DAY = 86400000;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
export const ratings = ["Again", "Hard", "Good", "Easy"];
export function scheduleReview(previous = {}, rating, now = Date.now()) {
  if (!ratings.includes(rating)) throw Error("Unknown review rating");
  const oldDays = Math.min(90, count(previous.days));
  const days = rating === "Again" ? 0 : rating === "Hard" ? Math.max(1, Math.round(oldDays * 1.2)) :
    rating === "Good" ? Math.max(2, oldDays * 2) : Math.max(4, oldDays * 3);
  const bounded = Math.min(90, days);
  return {days:bounded, next:now + (bounded ? bounded * DAY : 600000),
    reviews:count(previous.reviews)+1, lapses:count(previous.lapses)+(rating==="Again"?1:0),
    lastRating:rating, reviewedAt:now};
}
export function cardPriority(card, doc, now = Date.now()) {
  const state = doc.due?.[card.question];
  const missed = topicNeed(doc,card.term);
  // Lifetime lapses belong in the report. Only current difficulty drives practice.
  const difficulty = state?.lastRating==="Again" ? 2 : state?.lastRating==="Hard" ? 1 :
    state?.lastRating ? 0 : count(state?.lapses);
  return {card, due:!(state?.next > now), weak:missed + difficulty,
    next:count(state?.next), state};
}
export function reviewQueue(cards, doc, mode="due", limit=10, now=Date.now()) {
  const entries = cards.map(card=>cardPriority(card,doc,now));
  return entries.filter(x=>mode==="all" || (mode==="weak" ? x.weak>0 : mode==="returning" ? x.due && Boolean(x.state) : mode==="new" ? x.due && !x.state : x.due))
    .sort((a,b)=>Number(b.due)-Number(a.due) || (mode==="due" ? Number(Boolean(b.state))-Number(Boolean(a.state)) : 0) || b.weak-a.weak || a.next-b.next || a.card.page-b.card.page)
    .slice(0,limit).map(x=>x.card);
}
export function reviewStats(cards, doc, now=Date.now()) {
  const result={total:cards.length,due:0,scheduled:0,reviewed:0,weak:0,ratings:0,again:0,newDue:0,returningDue:0,weakReturningDue:0,nextReview:null,lastRatings:{Again:0,Hard:0,Good:0,Easy:0}};
  for(const card of cards) {
    const {state,due,weak}=cardPriority(card,doc,now);
    result.due+=Number(due);
    result.scheduled+=Number(!due);
    result.reviewed+=Number(Boolean(state));
    if (due) {
      if (state) { result.returningDue++; result.weakReturningDue+=Number(weak>0); }
      else result.newDue++;
    } else if (result.nextReview === null || state.next < result.nextReview) result.nextReview=state.next;
    result.weak+=Number(weak>0);
    result.ratings+=count(state?.reviews);
    result.again+=count(state?.lapses);
    if(ratings.includes(state?.lastRating))result.lastRatings[state.lastRating]++;
  }
  return result;
}


// Store daily counts, not a list of timestamped prompts or source text.
// Retain the latest 366 recorded dates; do not backfill older review state.
export function recordReviewDay(log={},rating,now=Date.now()) {
  const index=ratings.indexOf(rating);
  if(index<0)throw Error("Unknown review rating");
  const key=reviewDayKey(now);
  const next=[...(log[key]??[0,0,0,0])];
  next[index]=Math.min(REVIEW_DAY_COUNT_LIMIT,count(next[index])+1);
  return Object.fromEntries(Object.entries({...log,[key]:next}).sort(([a],[b])=>a.localeCompare(b)).slice(-REVIEW_DAYS_LIMIT));
}
