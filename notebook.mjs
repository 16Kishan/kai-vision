// Notebook data is separate from original extracted pages so citations and
// review keys remain stable. All page references are one-based.
export const NOTE_LIMIT = 12000;
export function validPage(doc,page) {
  return Number.isInteger(page) && page>=1 && page<=doc.pages.length;
}
export function bookmarkPages(doc) {
  return [...new Set((Array.isArray(doc.bookmarks)?doc.bookmarks:[]).filter(page=>validPage(doc,page)))].sort((a,b)=>a-b);
}
export function toggleBookmark(doc,page) {
  if(!validPage(doc,page))throw Error("Invalid page");
  const pages=bookmarkPages(doc);
  return pages.includes(page)?pages.filter(p=>p!==page):[...pages,page].sort((a,b)=>a-b);
}
export function annotation(doc,page) {
  return validPage(doc,page)&&typeof doc.annotations?.[page]==="string"?doc.annotations[page]:"";
}
export function updateAnnotation(doc,page,text) {
  if(!validPage(doc,page)||typeof text!=="string"||text.length>NOTE_LIMIT)throw Error("Invalid page note");
  const notes={...doc.annotations};
  if(text.trim())notes[page]=text;
  else delete notes[page];
  return notes;
}
export function notebookEntries(docs) {
  return docs.flatMap((doc,i)=>{
    const marked=bookmarkPages(doc);
    return doc.pages.map((_,j)=>{
      const page=j+1,note=annotation(doc,page);
      return {doc,index:i,page,note,bookmarked:marked.includes(page)};
    }).filter(x=>x.note||x.bookmarked);
  });
}

// Plain text, not HTML, and only aggregate metrics (no source text or notes).
export function revisionReport(plan,activity,now=new Date()) {
  const accuracy=value=>value===null?"Not yet measured":value+"%";
  const clean=value=>String(value).replace(/[\r\n\t]+/g," ").trim();
  const lines=["KAI Vision — Revision report","Generated: "+now.toLocaleString(),"",
    "LIBRARY OVERVIEW","Documents: "+plan.documents.length,"Quiz/exam attempts: "+plan.attempts,
    "Overall practice accuracy: "+accuracy(plan.accuracy),"Cards due now: "+plan.due,
    "Cards reviewed: "+plan.reviewedCards+" / "+plan.cards,"Recall ratings: "+plan.recallRatings,"Previously reviewed cards due: "+plan.returningDue,"New cards due: "+plan.newDue,
    "Latest ratings: "+Object.entries(plan.lastRatings).map(([rating,count])=>rating+" "+count).join(", "),"",
    "LAST 7 DAYS","Questions answered: "+activity.answered,"Accuracy: "+accuracy(activity.accuracy),"Timed exams: "+activity.exams,
    ...activity.days.map(day=>day.date+": "+day.answered+" answered"),"",
    "DOCUMENTS",...plan.documents.map(item=>clean(item.name)+" | "+clean(item.subject)+" | "+item.ready+" due / "+item.total+" cards | accuracy: "+accuracy(item.accuracy)),"",
    "NEXT 7 DAYS",...plan.days.map(day=>day.date.toLocaleDateString()+": "+day.count+" cards"),
    "", "Recall ratings are self-assessments, not exam accuracy. This report excludes source passages and personal annotations."];
  return lines.join("\n")+"\n";
}
