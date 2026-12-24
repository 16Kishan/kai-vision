// Pure helpers shared by the exam UI and unit tests.
export function dailyGoal(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 200 ? n : 20;
}
export function remainingSeconds(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
export function examScore(questions, answers) {
  return questions.reduce((result, q, i) => {
    const answered = typeof answers[i] === "string" && q.options.includes(answers[i]);
    result.answered += Number(answered);
    result.score += Number(answered && answers[i] === q.answer);
    return result;
  }, {score:0, answered:0, total:questions.length});
}
export function studyActivity(docs, now = new Date()) {
  const days = Array.from({length:7}, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - (6-i));
    return {date:date.toLocaleDateString(), label:date.toLocaleDateString(undefined,{weekday:"short"}), answered:0, score:0, total:0, exams:0};
  });
  for (const doc of docs) for (const h of doc.history ?? []) {
    const date = Number.isFinite(h.timestamp) ? new Date(h.timestamp).toLocaleDateString() : h.date;
    const day = days.find(d => d.date === date);
    if (!day) continue;
    day.total += h.total;
    day.score += h.score;
    day.answered += Number.isSafeInteger(h.answered) && h.answered >= 0 && h.answered <= h.total ? h.answered : h.total;
    day.exams += Number(h.mode === "exam");
  }
  const sum = key => days.reduce((n, d) => n + d[key], 0);
  return {days, today:days[6].answered, answered:sum("answered"), exams:sum("exams"),
    accuracy:sum("total") ? Math.round(100 * sum("score") / sum("total")) : null};
}
