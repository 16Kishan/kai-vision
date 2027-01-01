import { mkdirSync, copyFileSync, cpSync } from "node:fs";
mkdirSync("public", { recursive: true });
for (const f of "index.html update.html update.js welcome.css welcome.js desk.html app.mjs notepad.mjs pad-data.mjs pad-export.mjs pdf-ink.mjs desk.css backup.mjs engine.mjs planner.mjs exam.mjs review.mjs notebook.mjs focus.mjs focus-ui.mjs integrity.mjs ocr.mjs sync.mjs sync-client.mjs cloud.mjs supabase.mjs pwa.js sw.js manifest.webmanifest vision-192.png vision-512.png vision-mask.png quick-notepad.png quick-library.png quick-quiz.png kai.png pdf.min.mjs pdf.worker.min.mjs PDFJS-LICENSE".split(
  " ",
))
  copyFileSync("../" + f, "public/" + f);
cpSync("../ocr-assets", "public/ocr-assets", {recursive:true});
copyFileSync("profile.mjs", "public/profile.mjs");
import { appendFileSync } from "node:fs";
appendFileSync(
  "public/app.mjs",
  "\nif(location.hash==='#profile')show('Profile')\n",
);
appendFileSync("public/app.mjs","\ndocument.documentElement.dataset.padCloud=1;\n");
