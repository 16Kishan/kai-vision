import { deck, index } from "./engine.mjs";
import { reviewStats } from "./review.mjs";

// The planner reads existing study history, without creating synthetic scores
// or changing the backup format. Calendar boundaries follow the device's time zone.
export function studyPlan(docs, now = Date.now()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = Array.from({length: 7}, (_, offset) => {
    const date = new Date(start);
    date.setDate(date.getDate() + offset);
    return {date, count: 0};
  });
  const nextWeek = new Date(start);
  nextWeek.setDate(nextWeek.getDate() + days.length);
  let due = 0, scheduled = 0, cards = 0, attempts = 0, correct = 0, answered = 0, later = 0;
  const weak = new Map();
  let reviewedCards = 0, recallRatings = 0, recallLapses = 0;
  const documents = docs.map((doc, id) => {
    const terms = deck(index(doc.pages));
    const review = reviewStats(terms,doc,now);
    reviewedCards += review.reviewed; recallRatings += review.ratings; recallLapses += review.again;
    let ready = 0, reviewed = 0, docCorrect = 0, docAnswered = 0;
    for (const card of terms) {
      const review = doc.due?.[card.question];
      const next = review?.next;
      if (review && review.days > 0) reviewed++;
      if (!(next > now)) {
        ready++;
        days[0].count++;
      } else {
        const day = days.findIndex((d, i) => next >= +d.date &&
          next < +(days[i + 1]?.date ?? nextWeek));
        if (day >= 0) days[day].count++;
        else later++;
      }
    }
    for (const h of doc.history ?? []) {
      attempts++;
      docCorrect += h.score;
      docAnswered += h.total;
    }
    const misses = Object.entries(doc.misses ?? {}).filter(([, count]) => count > 0);
    for (const [term, count] of misses) {
      const key = term.toLocaleLowerCase();
      const old = weak.get(key);
      weak.set(key, {term: old?.term ?? term, count: (old?.count ?? 0) + count});
    }
    due += ready;
    scheduled += terms.length - ready;
    cards += terms.length;
    correct += docCorrect;
    answered += docAnswered;
    return {id, name: doc.name, subject: doc.subject, ready, total: terms.length,
      reviewed, weak:review.weak, accuracy: docAnswered ? Math.round(docCorrect / docAnswered * 100) : null,
      misses: misses.reduce((sum, [, count]) => sum + count, 0)};
  }).sort((a,b) => b.ready - a.ready || b.misses - a.misses || a.id - b.id);
  return { days, documents, due, scheduled, cards, attempts, correct, answered, later, reviewedCards, recallRatings, recallLapses,
    accuracy: answered ? Math.round(correct / answered * 100) : null,
    weak: [...weak.values()].sort((a,b) => b.count - a.count || a.term.localeCompare(b.term)).slice(0,5) };
}
