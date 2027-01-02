// Run against a local static server. Every note is synthetic, isolated per context.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { resolve, extname } = require("node:path");

const root = resolve(__dirname, "..", process.env.KAI_TEST_ROOT || ".");
const prefix = process.env.KAI_TEST_PREFIX || "/";
const mime = {".html":"text/html",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript",".webmanifest":"application/manifest+json",".png":"image/png",".wasm":"application/wasm"};
const server = createServer(async (req,res) => {
  const url = new URL(req.url,"http://localhost");
  if (url.pathname === prefix + "api/test") {
    res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"private, no-store"}).end('{"private":"synthetic"}'); return;
  }
  if (!url.pathname.startsWith(prefix)) {res.writeHead(404).end();return;}
  const relative = url.pathname.slice(prefix.length) || "index.html";
  if(relative==="legacy.js"){
    res.writeHead(200,{"Content-Type":"text/javascript"}).end(`
      self.addEventListener("fetch",event=>{
        if(new URL(event.request.url).pathname.endsWith("/desk.html"))
          event.respondWith(new Response("Legacy gold desk",{headers:{"Content-Type":"text/html"}}));
      });`);
    return;
  }
  const path = resolve(root, relative);
  if (!path.startsWith(root + "/")) {res.writeHead(403).end(); return;}
  try {
    const content = await readFile(path);
    res.writeHead(200,{"Content-Type":mime[extname(path)] || "application/octet-stream"}).end(content);
  } catch {res.writeHead(404).end();}
});

function rasterPdf(jpeg) {
  const hex = jpeg.toString("hex") + ">";
  const draw = "q 900 0 0 240 0 0 cm /Im0 Do Q";
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 240] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length "+draw.length+" >>\nstream\n"+draw+"\nendstream",
    "<< /Type /XObject /Subtype /Image /Width 900 /Height 240 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length "+hex.length+" >>\nstream\n"+hex+"\nendstream"
  ];
  let pdf="%PDF-1.4\n";const offsets=[0];
  bodies.forEach((body,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+body+"\nendobj\n";});
  const xref=pdf.length;
  pdf+="xref\n0 6\n0000000000 65535 f \n";
  for(const offset of offsets.slice(1)) pdf+=String(offset).padStart(10,"0")+" 00000 n \n";
  pdf+="trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
  return Buffer.from(pdf,"ascii");
}
function syntheticPdf(twoPages=false) {
  const stream = "BT /F1 14 Tf 72 700 Td (Paging is a memory management technique.) Tj ET";
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"
  ];
  if(twoPages){
    bodies[1]="<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>";
    const next="BT /F1 14 Tf 72 600 Td (Virtual memory and memory allocation.) Tj ET";
    bodies.push(bodies[2].replace("5 0 R","7 0 R"),"<< /Length "+next.length+" >>\nstream\n"+next+"\nendstream");
  }
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i=0;i<bodies.length;i++) {
    offsets.push(pdf.length);
    pdf += (i+1)+" 0 obj\n"+bodies[i]+"\nendobj\n";
  }
  const xref = pdf.length;
  pdf += "xref\n0 "+(bodies.length+1)+"\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10,"0")+" 00000 n \n";
  pdf += "trailer\n<< /Size "+(bodies.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
  return Buffer.from(pdf,"ascii");
}

(async () => {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const base = "http://127.0.0.1:" + server.address().port + prefix;
  let browser;
  try {
    browser = await chromium.launch(process.env.KAI_TEST_CHROMIUM ? {executablePath:process.env.KAI_TEST_CHROMIUM} : {});
    // Even with the entire app module blocked, restore the saved theme before drawing the shell.
    const launch = await browser.newPage({colorScheme:"light"});
    await launch.addInitScript(() => { localStorage.theme = "dark"; });
    await launch.route("**/app.mjs*", route => route.abort());
    await launch.goto(base+"desk.html");
    assert.equal(await launch.evaluate(() => getComputedStyle(document.body).backgroundColor),"rgb(22, 22, 23)");
    const chromeColour = launch.locator('meta[name="theme-color"]');
    assert.equal(await chromeColour.getAttribute("content"),"#161617");
    await launch.evaluate(() => document.body.classList.remove("dark"));
    assert.equal(await chromeColour.getAttribute("content"),"#ffffff");
    const splash = launch.locator("#desk-launch");
    assert.equal(await splash.isVisible(),true);
    assert.equal(await splash.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(9, 10, 12)");
    await splash.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()));
    assert.equal(await splash.getByRole("link",{name:"Retry"}).isVisible(),true);
    await launch.close();
    const interrupted = await browser.newPage({viewport:{width:320,height:568}});
    await interrupted.addInitScript(() => {
      Object.defineProperty(navigator,"serviceWorker",{value:{register:async()=>{throw Error("Offline")}}});
    });
    await interrupted.goto(base+"update.html");
    await interrupted.getByRole("button",{name:"Try again"}).waitFor();
    assert.equal(await interrupted.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
    assert.equal(await interrupted.getByRole("link",{name:"Open study desk"}).getAttribute("href"),"./desk.html");
    await interrupted.close();
    const upgradeContext = await browser.newContext({viewport:{width:1366,height:900}});
    const legacy = await upgradeContext.newPage();
    await legacy.goto(base+"api/test");
    await legacy.evaluate(async()=>{
      localStorage.setItem("upgradeMarker","keep");
      await navigator.serviceWorker.register("../legacy.js");
      await navigator.serviceWorker.ready;
    });
    await legacy.goto(base+"desk.html");
    await legacy.getByText("Legacy gold desk").waitFor();
    const fresh = await legacy.context().newPage();
    await fresh.goto(base+"update.html");
    await fresh.getByRole("heading",{name:"Study summary"}).waitFor();
    assert.equal(await fresh.evaluate(()=>localStorage.getItem("upgradeMarker")),"keep");
    assert.equal(await fresh.locator("#desk-launch").count(),0);
    await fresh.getByRole("button",{name:"Read sample"}).click();
    await fresh.getByRole("button",{name:"Next page →"}).click();
    await fresh.reload();
    await fresh.getByRole("button",{name:"Read sample"}).click();
    await fresh.getByLabel("Personal notes for page 2").waitFor();
    await fresh.getByRole("button",{name:"Home",exact:true}).click();
    await fresh.getByRole("button",{name:"Start quiz",exact:true}).click();
    assert.ok(await fresh.getByRole("button",{name:"Focus on weak topics"}).isDisabled());
    const expected=await fresh.locator("#quiz-count").inputValue();
    const reportPage=await browser.newPage({viewport:{width:360,height:800}});
    await reportPage.goto(base+"desk.html?tool=quiz");
    const pressQuiz=name=>reportPage.getByRole("button",{name,exact:true}).click();
    await reportPage.locator("#quiz-count").selectOption("5");
    await pressQuiz("Mixed practice");
    for(let i=0;i<5;i++){
      await pressQuiz("Skip question");
      if(i<4)await pressQuiz("Continue →");
    }
    await reportPage.reload();
    await pressQuiz("Quiz");
    await pressQuiz("View last report");
    await reportPage.getByText("0 answered · 0 incorrect · 5 skipped").waitFor();
    assert.equal(await reportPage.locator(".report-items summary").count(),5);
    await reportPage.locator(".report-items summary").first().click();
    assert.ok(await reportPage.locator(".report-items blockquote").first().isVisible());
    assert.ok(await reportPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await pressQuiz("Retry missed & skipped (5)");
    await reportPage.getByText("QUIZ • 1 / 5").waitFor();
    assert.equal(await reportPage.evaluate(()=>JSON.parse(localStorage.kaiVisionV1)[0].history.length),1);
    await pressQuiz("Home");
    const historyPanel=reportPage.locator("#progress");
    assert.ok(await historyPanel.locator("progress").first().isHidden());
    await historyPanel.locator("summary").click();
    assert.match(await historyPanel.innerText(),/No questions answered/);
    await reportPage.locator("#subject-progress summary").click();
    assert.ok(await reportPage.locator("#subject-progress progress").first().isVisible());
    const topics=reportPage.locator("#student-weak button");
    assert.equal(await topics.count(),5);
    await pressQuiz("Retry quiz");
    await reportPage.getByText("QUIZ • 1 / 5").waitFor();
    await pressQuiz("Home");
    const firstTopic=(await topics.first().innerText()).split(" · ")[0];
    await topics.first().click();
    await reportPage.getByText("QUIZ • 1 / 1").waitFor();
    await reportPage.locator(".practice-panel").getByRole("button",{name:firstTopic,exact:true}).click();
    await reportPage.getByText("Correct! Removed from weak topics.").waitFor();
    await reportPage.reload();
    await pressQuiz("Home");
    assert.equal(await topics.count(),4);
    assert.equal(await topics.filter({hasText:firstTopic+" · "}).count(),0);
    await reportPage.evaluate(()=>localStorage.setItem("kaiVisionNotepad1",JSON.stringify({i:0,list:[1,2,3].map(i=>({
      title:"Lecture "+i,text:"Cache = Fast storage",lines:[],log:[{term:"Cache",time:Date.now(),skip:false,ok:false}]
    }))})));
    await reportPage.getByRole("button",{name:"Home",exact:true}).click();
    const tasks=reportPage.locator("#revision-tasks");
    assert.equal(await tasks.locator(".revision-task:visible").count(),2);
    await tasks.locator("summary").click();
    assert.ok(await tasks.locator(".revision-task:visible").count()>=3);
    await tasks.locator("summary").click();
    for(const width of [320,390,768,1280]){
      await reportPage.setViewportSize({width,height:844});
      await reportPage.evaluate(()=>window.scrollTo(0,0));
      assert.ok(await reportPage.locator(".home").evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Home overflow at "+width);
      const box=await tasks.locator("button").first().boundingBox();
      assert.ok(box.y+box.height<=844,"First revision action below viewport at "+width);
    }
    await reportPage.close();
    await fresh.getByRole("button",{name:"Mixed practice"}).click();
    assert.equal(await fresh.locator(".practice-panel progress").getAttribute("max"),expected);
    await fresh.getByRole("button",{name:"Home",exact:true}).click();
    await fresh.locator("#theme").click();
    assert.equal(await fresh.locator("#upload").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(245, 245, 245)");
    assert.equal(await fresh.locator("nav").evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    await legacy.reload();
    await legacy.getByRole("heading",{name:"Study summary"}).waitFor();
    await fresh.getByRole("button",{name:"Planner",exact:true}).click();
    await fresh.getByRole("button",{name:"Exams",exact:true}).click();
    await fresh.setViewportSize({width:320,height:844});
    await fresh.getByRole("button",{name:"Create timetable"}).click();
    await fresh.getByLabel("Exam name",{exact:true}).fill("OS final");
    const examDate=await fresh.evaluate(()=>{
      const d=new Date();d.setDate(d.getDate()+4);
      return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
    });
    await fresh.getByLabel("Exam date",{exact:true}).fill(examDate);
    await fresh.getByLabel("Topics, one per line").fill("Deadlocks\nPaging");
    assert.ok(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await fresh.getByRole("button",{name:"Save timetable"}).click();
    await fresh.getByRole("heading",{name:"OS final · 4 days left"}).waitFor();
    await fresh.reload();
    await fresh.getByRole("button",{name:"Planner",exact:true}).click();
    await fresh.getByRole("button",{name:"Exams",exact:true}).click();
    await fresh.locator(".prep-row").first().waitFor();
    assert.equal(await fresh.locator(".prep-row").count(),4);
    assert.match(await fresh.locator(".prep-row").last().innerText(),/Review · Paging/);
    await fresh.getByRole("button",{name:"Edit plan"}).click();
    await fresh.getByLabel("Minutes per day").fill("45");
    await fresh.getByRole("button",{name:"Save timetable"}).click();
    assert.match(await fresh.locator(".prep-row").first().innerText(),/18:45/);
    await fresh.getByRole("button",{name:/Add another exam/}).click();
    await fresh.getByLabel("Exam name",{exact:true}).fill("DBMS");
    await fresh.getByLabel("Exam date",{exact:true}).fill(examDate);
    await fresh.getByLabel("Topics, one per line").fill("Indexes");
    await fresh.getByRole("button",{name:"Save timetable"}).click();
    await fresh.getByText(/Time clash with OS final/).waitFor();
    await fresh.getByLabel("Complete DBMS today").click();
    await fresh.reload();
    await fresh.getByRole("button",{name:"Planner",exact:true}).click();
    await fresh.getByRole("button",{name:"Exams",exact:true}).click();
    await fresh.getByText("Today · 1 of 2 complete").waitFor();
    assert.ok(await fresh.getByLabel("Complete DBMS today").isChecked());
    assert.ok(!await fresh.getByLabel("Complete OS final today").isChecked());
    await fresh.getByLabel("Exam timetable",{exact:true}).selectOption("1");
    await fresh.getByRole("heading",{name:/DBMS ·/}).waitFor();
    await fresh.getByRole("button",{name:"Move daily session to 17:30"}).click();
    assert.equal(await fresh.getByText(/Time clash with/).count(),0);
    assert.ok(await fresh.getByLabel("Complete DBMS today").isChecked());
    await fresh.getByRole("button",{name:"Export calendar"}).click();
    const calendar=fresh.getByRole("dialog");
    await calendar.getByText("7 sessions",{exact:true}).waitFor();
    await calendar.getByLabel("Export period").selectOption("1");
    await calendar.getByText("1 session",{exact:true}).waitFor();
    await calendar.getByLabel(/OS final/).uncheck();
    assert.ok(await calendar.getByRole("button",{name:"Download .ics"}).isDisabled());
    await calendar.getByLabel(/OS final/).check();
    await calendar.getByLabel("Export period").selectOption("7");
    const exporting=fresh.waitForEvent("download");
    await calendar.getByRole("button",{name:"Download .ics"}).click();
    const ics=await readFile(await (await exporting).path(),"utf8");
    assert.equal(ics.match(/BEGIN:VEVENT/g).length,7);
    assert.match(ics,/T173000/);
    assert.ok(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    fresh.once("dialog",dialog=>dialog.accept());
    await fresh.locator("#prep-controls").getByRole("button",{name:"Remove"}).click();
    await fresh.getByRole("heading",{name:/OS final ·/}).waitFor();
    assert.equal(await fresh.getByText(/Time clash with/).count(),0);
    fresh.once("dialog",dialog=>dialog.accept());
    await fresh.locator("#prep-controls").getByRole("button",{name:"Remove"}).click();
    await fresh.getByRole("button",{name:"Create timetable"}).waitFor();
    await fresh.evaluate(()=>localStorage.setItem("kaiVisionNotepad1",JSON.stringify({i:0,list:[
      {title:"Week 1",folder:["Semester 4","Systems","Processes"],text:"",lines:[],log:[]},
      {title:"Week 2",folder:["Semester 4","Systems","Paging"],text:"",lines:[],log:[{term:"Frame",ok:false,skip:true,time:1}]}
    ]})));
    await fresh.getByRole("button",{name:"Create timetable",exact:true}).click();
    await fresh.locator("#prep-source").selectOption("0");
    await fresh.getByLabel("Exam date",{exact:true}).fill(examDate);
    assert.match(await fresh.locator("#prep-preview").innerText(),/1 priority/);
    assert.equal(await fresh.getByLabel("Exam name",{exact:true}).inputValue(),"Systems");
    await fresh.getByLabel("Paging",{exact:true}).uncheck();
    assert.match(await fresh.locator("#prep-preview").innerText(),/0 priority/);
    await fresh.getByLabel("Paging",{exact:true}).check();
    await fresh.getByRole("button",{name:"Save timetable"}).click();
    assert.match(await fresh.locator(".prep-row").first().innerText(),/★ Paging · 30 min/);
    await legacy.context().close();
    console.log("PASS legacy offline upgrade with another tab open, graphite theme and retained storage");
    const tablet=await browser.newPage({deviceScaleFactor:2,hasTouch:true,userAgent:"Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)",viewport:{width:1024,height:768}});
    await tablet.goto(base+"desk.html");
    const openWriting=()=>tablet.getByRole("button",{name:"Notepad",exact:true}).click();
    await openWriting();
    assert.ok(await tablet.locator("#pencil").isChecked());
    const pad=tablet.locator("#pad");
    assert.ok((await pad.boundingBox()).y<340,"Writing surface starts near the top");
    assert.ok((await pad.boundingBox()).width>640,"Writing surface uses the tablet width");
    assert.ok(await tablet.locator("#preferencesPanel").isHidden());
    assert.ok(await tablet.locator("#filePanel").isHidden());
    assert.ok(await tablet.locator("#appendPage").isHidden());
    assert.ok(await pad.evaluate(c=>c.parentElement.scrollHeight<=c.offsetHeight+1),"No blank scroll below sheet");
    const selectionGuard=await tablet.locator("#pencil").evaluate(input=>{
      const label=input.parentElement,root=input.getRootNode();
      const check=(node,event)=>node.dispatchEvent(new Event(event,{bubbles:true,cancelable:true}));
      return [getComputedStyle(label).userSelect,check(label,"selectstart"),
        check(root.querySelector("#pad"),"contextmenu"),check(root.querySelector("#notes"),"selectstart"),
        getComputedStyle(root.querySelector("#notes")).userSelect];
    });
    assert.deepEqual(selectionGuard,["none",false,false,true,"text"]);
    await pad.tap();
    const strokeCount=()=>tablet.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.length);
    assert.equal(await strokeCount(),0);
    const penSession=await tablet.context().newCDPSession(tablet);
    // Simulate a missing lift, a short stroke with no move, and a Safari
    // stylus-only contact. An ordinary finger must not trigger the fallback.
    const penRecovery=await pad.evaluate(canvas=>{
      const box=canvas.getBoundingClientRect();
      const point=x=>({clientX:box.left+x,clientY:box.top+20});
      const pointer=(type,id,x)=>canvas.dispatchEvent(new PointerEvent(type,{...point(x),pointerId:id,pointerType:"pen",pressure:.6}));
      pointer("pointerdown",991,10);
      pointer("pointerdown",992,20);
      pointer("pointerup",992,60);
      for(const touchType of ["direct","stylus"]){
        for(const type of ["touchstart","touchend"]){
          const event=new Event(type,{cancelable:true});
          Object.defineProperty(event,"changedTouches",{value:[{identifier:10,touchType,...point(type==="touchstart"?20:90)}]});
          canvas.dispatchEvent(event);
        }
      }
      return JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.map(l=>l.points.length);
    });
    assert.deepEqual(penRecovery,[1,2,2]);
    for(let n=0;n<3;n++)await tablet.locator("#undo").click();
    assert.equal(await strokeCount(),0);
    // One physical contact reported through both Safari event streams must
    // create one stroke, even with finger drawing explicitly enabled.
    await tablet.locator("#pencil").uncheck();
    const handoff=await pad.evaluate(canvas=>{
      const box=canvas.getBoundingClientRect();
      const emit=(type,id,x,pressure,pointerType="pen",width=1)=>{
        const event=new PointerEvent(type,{pointerId:id,pointerType,width,height:width,pressure,
          clientX:box.left+x,clientY:box.top+65,cancelable:true});
        if(type==="pointermove")Object.defineProperty(event,"getCoalescedEvents",{value:()=>{throw Error("unavailable")}});
        canvas.dispatchEvent(event);
      };
      const touch=(id,width)=>{
        emit("pointerdown",id,50,.5,"touch",width);
        emit("pointerup",id,90,0,"touch",width);
      };
      const start=new Event("touchstart",{cancelable:true});
      Object.defineProperty(start,"changedTouches",{value:[{identifier:18,touchType:"stylus",force:.2,clientX:box.left+10,clientY:box.top+65}]});
      canvas.dispatchEvent(start);
      emit("pointerdown",777,10,.2);
      touch(801,52);
      emit("pointermove",777,46,.2);
      emit("pointerup",777,60,0);
      touch(802,8);
      return JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.map(l=>l.points.map(p=>p[2]));
    });
    assert.deepEqual(handoff,[[.2,.2,.2]]);
    await tablet.locator("#undo").click();
    await tablet.locator("#pencil").check();
    const burst=await pad.evaluate(canvas=>{
      const box=canvas.getBoundingClientRect();
      const event=(type,x,id)=>new PointerEvent(type,{pointerId:id,pointerType:"pen",pressure:.5,
        clientX:box.left+x,clientY:box.top+45});
      let reads=0;
      const measure=canvas.getBoundingClientRect.bind(canvas);
      canvas.getBoundingClientRect=()=>{reads++;return measure()};
      try{
        for(let i=1;i<=12;i++){
          canvas.dispatchEvent(event("pointerdown",10,i));
          const move=event("pointermove",76,i);
          Object.defineProperty(move,"getCoalescedEvents",{value:()=>Array.from({length:64},(_,j)=>event("pointermove",11+j,i))});
          canvas.dispatchEvent(move);
          canvas.dispatchEvent(event("pointerup",80,i));
        }
        const saved=JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines;
        return {reads,points:saved.map(l=>l.points.length)};
      }finally{delete canvas.getBoundingClientRect}
    });
    assert.deepEqual(burst.points,Array(12).fill(67));
    assert.equal(burst.reads,36);
    for(let i=0;i<12;i++)await tablet.locator("#undo").click();
    const latestInk=()=>tablet.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.at(-1));
    await pad.evaluate(canvas=>{
      const r=canvas.getBoundingClientRect();
      for(const [type,x,y] of [["pointerdown",15,55],["pointermove",45,57],["pointermove",75,54],["pointerup",105,55]]){
        canvas.dispatchEvent(new PointerEvent(type,{pointerId:444,pointerType:"pen",pressure:.7,clientX:r.left+x,clientY:r.top+y}));
      }
    });
    const rough=await latestInk();
    await tablet.locator("#preferences").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#cleanup").selectOption("smooth");
    assert.notDeepEqual(await latestInk(),rough);
    await tablet.locator("#undo").click();
    assert.deepEqual(await latestInk(),rough);
    await tablet.locator("#cleanup").selectOption("shape");
    assert.equal((await latestInk()).points.length,2);
    await tablet.locator("#undo").click();
    assert.deepEqual(await latestInk(),rough);
    await tablet.locator("#undo").click();
    assert.equal(await strokeCount(),0);
    await pad.scrollIntoViewIfNeeded();
    // Exercise the full-screen toolbar with standalone-style pen events.
    await tablet.locator("#wide").click();
    const writeStroke=async(points)=>pad.evaluate((canvas,points)=>{
      const r=canvas.getBoundingClientRect();
      for(const [i,[x,y]] of points.entries()){
        canvas.dispatchEvent(new PointerEvent(i===0?"pointerdown":i===points.length-1?"pointerup":"pointermove",{
          pointerId:884,pointerType:"pen",pressure:.5,clientX:r.x+x*r.width/1600,clientY:r.y+y*r.height/960}));
      }
    },points);
    const layer=tablet.locator("#sharpInk");
    await layer.waitFor();
    assert.deepEqual(await layer.evaluate(el=>[el.width,el.height]),[2048,1536]);
    const slider=tablet.locator("#sizeRange");
    await slider.press("End");
    await tablet.locator("#foldBar").click();
    assert.ok(await tablet.locator("#pen").isHidden());
    assert.ok(await tablet.locator("#sizeRange").isHidden());
    await writeStroke([[560,480],[840,480]]);
    await tablet.getByRole("button",{name:"Show writing tools"}).click();
    assert.equal(await slider.inputValue(),"12");
    assert.equal((await latestInk()).width,12);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryLayout").click();
    await tablet.locator("#zoom").selectOption("300");
    const detailCheck=await layer.evaluate(el=>{
      const g=el.getContext("2d"),m=g.getTransform();
      const p=m.transformPoint(new DOMPoint(650,480));
      return [el.width,el.height,m.a,g.getImageData(p.x,p.y,1,1).data[3]];
    });
    assert.ok(detailCheck[2]>4&&detailCheck[3]>240,JSON.stringify(detailCheck));
    await tablet.locator("#marker").click();
    await slider.press("Home");
    await writeStroke([[560,480],[840,480]]);
    assert.equal((await latestInk()).width,1);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEraser").click();
    await tablet.locator("#autoReturn").check();
    await tablet.locator("#eraseType").selectOption("highlights");
    await slider.press("End");
    await writeStroke([[650,430],[650,530]]);
    assert.equal(await strokeCount(),1);
    assert.equal((await latestInk()).marker,false);
    assert.equal(await tablet.locator("#marker").getAttribute("class"),"on");
    await tablet.locator("#pen").click();
    assert.equal(await slider.inputValue(),"12");
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEraser").click();
    await tablet.locator("#autoReturn").uncheck();
    await tablet.locator("#categoryBrushes").click();
    await tablet.locator("#weight").selectOption("5");
    await tablet.locator("#categoryLayout").click();
    await tablet.locator("#zoom").selectOption("100");
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#clearInk").click();
    await writeStroke([[100,200],[300,200]]);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#allInk").click();
    await tablet.locator("#copyInk").click();
    await writeStroke([[200,200],[200,320],[200,350]]);
    assert.equal((await latestInk()).points[0][1],350);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#pasteInk").click();
    assert.equal(await strokeCount(),2);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#clearInk").click();
    assert.equal(await strokeCount(),0);
    await tablet.locator("#undo").click();
    assert.equal(await strokeCount(),2);
    await tablet.locator("#tools").click();
    await tablet.locator("#redo").click();
    assert.equal(await strokeCount(),0);
    await tablet.locator("#undo").click();
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEraser").click();
    await tablet.locator("#eraseType").selectOption("object");
    await writeStroke([[180,295],[180,410]]);
    assert.equal(await strokeCount(),1);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEraser").click();
    await tablet.locator("#eraseType").selectOption("pixel");
    await writeStroke([[150,220],[150,250]]);
    assert.equal((await latestInk()).erase,true);
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryBrushes").click();
    await tablet.getByRole("button",{name:"Rose highlighter"}).click();
    await writeStroke([[400,400],[480,400]]);
    assert.equal((await latestInk()).color,"#ffbdd5");
    await tablet.locator("#tools").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#clearInk").click();
    await tablet.locator("#pen").click();
    await tablet.locator("#leave").click();
    await tablet.waitForFunction(()=>!document.fullscreenElement);
    await pad.scrollIntoViewIfNeeded();
    const pos=await pad.boundingBox();
    const penEvent=(type,offset)=>penSession.send("Input.dispatchMouseEvent",{type,pointerType:"pen",x:pos.x+offset,y:pos.y+60,button:"left",buttons:type==="mouseReleased"?0:1,force:.6});
    await penEvent("mousePressed",30);
    await penEvent("mouseMoved",90);
    await penEvent("mouseReleased",90);
    await pad.tap();
    assert.equal(await strokeCount(),1);
    await tablet.locator("#categoryBrushes").click();
    await tablet.locator("#weight").selectOption("7");
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#shape").selectOption("box");
    await pad.scrollIntoViewIfNeeded();
    const area=await pad.boundingBox();
    const stylus=(type,x,y)=>penSession.send("Input.dispatchMouseEvent",{type,pointerType:"pen",x:area.x+x,y:area.y+y,button:"left",buttons:type==="mouseReleased"?0:1,force:.6});
    await stylus("mousePressed",140,40);
    await stylus("mouseMoved",200,80);
    await stylus("mouseReleased",200,80);
    assert.deepEqual(await tablet.evaluate(()=>{const l=JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.at(-1);return [l.width,l.points.length]}),[7,5]);
    await tablet.locator("#shape").selectOption("lasso");
    await stylus("mousePressed",120,20);
    for(const [x,y] of [[220,20],[220,110],[120,110],[120,20]])await stylus("mouseMoved",x,y);
    await stylus("mouseReleased",120,20);
    await tablet.locator("#readSelection").click();
    const region=await tablet.locator("#selectedPhoto").evaluate(async image=>{
      await image.decode();return image.naturalWidth/image.naturalHeight;
    });
    // Only the 60 x 40 box belongs in the preview, not the stroke on its left.
    assert.ok(region>1 && region<2);
    assert.ok(await tablet.locator("#readHere").isVisible());
    await tablet.locator("#hideReading").click();
    await tablet.locator("#removeInk").click();
    assert.equal(await strokeCount(),1);
    await tablet.locator("#undo").click();
    assert.equal(await strokeCount(),2);
    await tablet.locator("#undo").click();
    await tablet.locator("#categoryPages").click();
    await tablet.locator("#extend").click();
    await tablet.locator("#categoryEdit").click();
    await tablet.locator("#pasteInk").click();
    assert.equal(await tablet.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[1].lines.length),1);
    await tablet.locator("#clearInk").click();
    await tablet.locator("#notes").fill("First\nSecond");
    await tablet.locator("#notes").evaluate(el=>el.setSelectionRange(0,5));
    await tablet.locator("#textDown").click();
    assert.equal(await tablet.locator("#notes").inputValue(),"Second\nFirst");
    assert.equal(await tablet.locator("#pages").inputValue(),"1");
    await tablet.locator("#categoryPages").click();
    await tablet.locator("#previousSheet").click();
    assert.equal(await strokeCount(),1);
    await tablet.locator("#pen").click();
    // Exercise the production reader choice without sending any ink.
    await tablet.locator("#vision").evaluate(el=>el.hidden=false);
    await tablet.locator("#vision").click();
    assert.ok(await tablet.locator("#selectedPhoto").isVisible());
    assert.ok(await tablet.locator("#sendInk").isVisible());
    assert.ok(await tablet.locator("#readHere").isVisible());
    const previewSize=()=>tablet.locator("#selectedPhoto").evaluate(async img=>{
      await img.decode();return [img.naturalWidth,img.naturalHeight];
    });
    const cleanSize=await previewSize();
    await tablet.locator("#hideReading").click();
    await tablet.locator("#marker").click();
    await pad.scrollIntoViewIfNeeded();
    const bounds=await pad.boundingBox();
    for(const [type,x] of [["mousePressed",180],["mouseMoved",280],["mouseReleased",280]]){
      await penSession.send("Input.dispatchMouseEvent",{type,pointerType:"pen",x:bounds.x+x,y:bounds.y+80,button:"left",buttons:type==="mouseReleased"?0:1,force:.6});
    }
    assert.equal(await strokeCount(),2);
    await tablet.locator("#vision").click();
    assert.deepEqual(await previewSize(),cleanSize);
    await tablet.locator("#hideReading").click();
    assert.equal(await strokeCount(),2);
    await tablet.locator("#undo").click();
    await tablet.locator("#pen").click();
    assert.equal(await tablet.locator("#selectedPhoto").getAttribute("src"),null);
    await tablet.locator("#vision").evaluate(el=>el.hidden=true);
    await pad.evaluate(canvas=>{
      const g=canvas.getContext("2d");
      g.clearRect(0,0,canvas.width,canvas.height);
      g.save();g.translate(300,600);g.rotate(-Math.PI/6);
      g.fillStyle="#222";g.font="64px Arial";g.fillText("Memory paging",0,0);g.restore();
    });
    assert.equal(await tablet.evaluate(async()=>{
      const {inkRows}=await import("./ocr.mjs");
      const image=document.createElement("canvas");
      image.width=600;image.height=240;
      const ctx=image.getContext("2d");
      ctx.fillStyle="white";ctx.fillRect(0,0,600,240);
      ctx.fillStyle="black";ctx.font="40px Arial";
      ctx.fillText("Lecture notes",20,70);ctx.fillText("Second line",30,180);
      return inkRows(image).length;
    }),2);
    // Keep real OCR text and boxes, forcing low word confidence only so
    // the same tablet interaction runs even on very clean printed samples.
    await tablet.evaluate(async()=>{
      const {default:ocr}=await import("./ocr-assets/tesseract.mjs");
      const create=ocr.createWorker;
      ocr.createWorker=async(...args)=>{
        ocr.createWorker=create;
        const worker=await create(...args),recognize=worker.recognize;
        worker.recognize=async(...params)=>{
          const result=await recognize(...params);
          result.data.tsv=result.data.tsv.split("\n").map(row=>{
            const cols=row.split("\t");
            if(cols[0]==="5")cols[10]="40";
            return cols.join("\t");
          }).join("\n");
          return result;
        };
        return worker;
      };
    });
    await tablet.locator("#scan").click();
    await tablet.waitForFunction(()=>!document.querySelector("main > div").shadowRoot.querySelector("#scan").disabled,null,{timeout:60000});
    assert.match(await tablet.locator("#draft").inputValue(),/memory/i,await tablet.locator("#scanStatus").innerText());
    assert.equal(await tablet.locator("#notes").inputValue(),"");
    const inkDraft=tablet.locator("#draft");
    const scanned=await inkDraft.inputValue();
    await tablet.locator("#nextUnclear").click();
    const zoom=tablet.locator("#wordPhoto");
    assert.ok(await zoom.isVisible());
    assert.ok(await zoom.evaluate(async img=>{
      await img.decode();
      return img.naturalWidth>10&&img.naturalWidth<=960&&img.naturalHeight<=200;
    }));
    assert.ok(await tablet.locator("#inkPhoto").isHidden());
    await tablet.locator("#fullInk").click();
    assert.ok(await tablet.locator("#inkPhoto").isVisible());
    assert.equal(await zoom.getAttribute("src"),null);
    const keep=tablet.locator("#keepWord"),undoKeep=tablet.locator("#undoKeep");
    const wordSelection=()=>inkDraft.evaluate(el=>[el.selectionStart,el.selectionEnd]);
    const firstWord=await wordSelection();
    await keep.click();
    assert.equal(await inkDraft.inputValue(),scanned);
    assert.ok(await undoKeep.isVisible());
    assert.notDeepEqual(await wordSelection(),firstWord);
    await undoKeep.click();
    assert.deepEqual(await wordSelection(),firstWord);
    assert.ok(await zoom.isVisible());
    for(let i=0;i<10&&await keep.isVisible();i++)await keep.click();
    assert.ok(await tablet.locator("#nextUnclear").isHidden());
    assert.ok(await zoom.isHidden());
    assert.equal(await inkDraft.inputValue(),scanned);
    assert.equal(await tablet.locator("#notes").inputValue(),"");
    await inkDraft.fill("[unclear] paging and [unclear]");
    assert.ok(await undoKeep.isHidden());
    const checkWord=tablet.locator("#nextUnclear");
    await checkWord.click();
    assert.ok(await keep.isHidden());
    assert.deepEqual(await inkDraft.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,9]);
    await tablet.keyboard.insertText("Memory");
    assert.match(await checkWord.innerText(),/\(1\)/);
    await checkWord.click();
    assert.equal(await inkDraft.evaluate(el=>el.selectionStart),18);
    await tablet.keyboard.insertText("storage");
    assert.ok(await checkWord.isHidden());
    await inkDraft.fill(scanned);
    await tablet.locator("#draft").press("Control+Enter");
    const reviewed=await tablet.locator("#notes").inputValue();
    await tablet.locator("#quickInk").evaluate(el=>el.click());
    assert.match(await tablet.locator("#scanStatus").innerText(),/No new scan/);
    await tablet.locator("#useScan").click();
    assert.equal(await tablet.locator("#notes").inputValue(),reviewed);
    assert.match(await tablet.locator("#notes").inputValue(),/memory/i);
    await tablet.locator("#pencil").uncheck();
    await tablet.reload();
    await openWriting();
    assert.ok(!await tablet.locator("#pencil").isChecked());
    await tablet.close();
    const phone = await browser.newContext({viewport:{width:390,height:844}});
    const page = await phone.newPage();
    const errors = [];
    page.on("pageerror",err=>errors.push(err.message));
    await page.goto(base+"desk.html#library");
    await page.getByRole("heading",{name:"Your library"}).waitFor();
    assert.equal(await page.locator("nav button svg").count(),11);
    await page.getByRole("button",{name:"Notepad",exact:true}).click();
    assert.ok((await page.locator("#pad").boundingBox()).y<435);
    const noteBar=page.locator("#editor nav");
    for(const width of [320,390]){
      await page.setViewportSize({width,height:844});
      assert.ok(await noteBar.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const row=await noteBar.locator(":scope > button:visible").evaluateAll(nodes=>nodes.map(n=>n.offsetTop));
      assert.equal(row.length,8);
      assert.equal(new Set(row).size,1);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.locator("#subject").fill("Lecture test");
    await page.locator("#pad").click();
    await page.locator("#fileToggle").click();
    await page.locator("#lectureMode").click();
    await page.locator("#lectureText").fill("Paging = Divides virtual memory into pages");
    await page.locator("#lectureFinish").click();
    assert.match(await page.locator("#lectureSummary").innerText(),/virtual memory/);
    assert.equal(await page.locator("#lectureConcepts summary").innerText(),"Paging");
    await page.locator("#lectureQuiz").click();
    assert.equal(await page.locator("#notes").inputValue(),"Paging = Divides virtual memory into pages");
    await page.locator("#answer").fill("Paging");
    await page.getByRole("button",{name:"Check",exact:true}).click();
    await page.locator("#forward").click();
    await page.getByRole("button",{name:"Home",exact:true}).click();
    await page.getByRole("button",{name:"Notepad",exact:true}).click();
    await page.locator("#notes").fill("Paging = Pages\nStack = Last in first out");
    await page.locator("#start").click();
    await page.locator("#skip").click();
    await page.locator("#forward").click();
    await page.locator("#answer").fill("Queue");
    await page.locator("#form button").first().click();
    assert.match(await page.locator("#roundStats").innerText(),/0 \/ 2 correct · 1 incorrect · 1 skipped/);
    assert.match(await page.locator("#roundStats").innerText(),/Incorrect · Stack/);
    assert.match(await page.locator("#roundStats").innerText(),/Skipped · Paging/);
    await page.locator("#retryRound").click();
    assert.ok(await page.locator("#roundReport").isHidden());
    assert.equal(await page.locator("#promptText").innerText(),"Pages");
    await page.locator("#closeQuiz").click();
    assert.match(await page.locator("#stats").innerText(),/Skipped · Paging/);
    await page.locator("#retry").click();
    await page.locator("#closeQuiz").click();
    await page.getByRole("button",{name:"Home",exact:true}).click();
    await page.locator("#student-weak button").filter({hasText:"Stack"}).click();
    assert.equal(await page.locator("#promptText").innerText(),"Last in first out");
    assert.match(await page.locator("#count").innerText(),/1 \/ 1/);
    await page.locator("#closeQuiz").click();
    await page.getByRole("button",{name:"Home",exact:true}).click();
    await page.locator("#revision-budget").selectOption("15");
    assert.match(await page.locator("#pad-revision-progress").innerText(),/2 left to retry/);
    await page.locator("#revision-tasks").getByRole("button",{name:"Practice now"}).click();
    assert.match(await page.locator("#count").innerText(),/1 \/ 2/);
    for (const term of ["Paging","Stack"]) {
      await page.locator("#answer").fill(term);
      await page.locator("#form button").first().click();
      if(term==="Stack"){
        assert.ok(await page.locator("#retryRound").isHidden());
        assert.match(await page.locator("#roundStats").innerText(),/2 \/ 2 correct/);
      }
      await page.locator("#forward").click();
    }
    assert.equal(await page.locator("#revision-budget").inputValue(),"15");
    assert.match(await page.locator("#pad-revision-progress").innerText(),/2 resolved today · 0 left to retry/);
    await page.getByRole("button",{name:"Notepad",exact:true}).click();
    assert.ok(await page.locator("#retry").isHidden());
    await page.locator("#fileToggle").click();
    await page.locator("#report").click();
    assert.match(await page.locator("#total").innerText(),/75% accuracy/);
    await page.locator("#lectures button").first().click();
    assert.match(await page.locator("#stats").innerText(),/3 correct · 1 incorrect · 1 skipped/);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.length),1);
    // Test the native transition independently. Chromium disallows resizing
    // a native fullscreen window, so exercise the viewport fallback below.
    await page.locator("#wide").click();
    await page.locator("#leave").waitFor();
    await page.locator("#leave").click();
    await page.waitForFunction(()=>!document.fullscreenElement);
    await page.evaluate(()=>Object.defineProperty(document,"fullscreenEnabled",{value:false,configurable:true}));
    await page.locator("#zoom").selectOption("125");
    for(const width of [1440,1024,768,701,390,320]){
      await page.setViewportSize({width,height:844});
      const box=await page.locator("#viewport").boundingBox();
      assert.ok(box.width>width*.9 && box.width<=width);
      assert.ok(box.height>=840);
      const dock=page.locator("#wideView nav");
      assert.equal(await dock.locator("button:visible").count(),8);
      assert.ok(await dock.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Toolbar overflow at "+width);
      await page.locator("#foldBar").click();
      assert.equal(await dock.locator("button:visible").count(),1);
      assert.ok((await dock.boundingBox()).width<60);
      assert.deepEqual(await page.locator("#viewport").boundingBox(),box);
      await page.locator("#foldBar").click();
      assert.ok(await page.locator("#subject").isHidden());
      assert.ok(await page.locator("#notes").isHidden());
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator("#tools").click();
    for(const tool of ["lassoTool","appendPage","quickInk","redo","favourites"]){
      assert.ok(await page.locator("#quickTools #"+tool).isVisible(),tool);
    }
    await page.locator("#categoryPages").click();
    await page.locator("#paper").selectOption("ruled");
    await page.locator("#categoryBrushes").click();
    await page.locator("#weight").selectOption("9");
    await page.locator("#categoryLayout").click();
    await page.locator("#zoom").selectOption("150");
    await page.locator("#marker").click();
    await page.locator("#pad").click({position:{x:65,y:180}});
    await page.locator("#tools").click();
    await page.locator("#categoryLayout").click();
    await page.locator("#save").click();
    assert.match(await page.locator("#statusLine").innerText(),/Saved locally/);
    const saved=await page.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0]);
    assert.equal(saved.paper,"ruled");
    assert.equal(saved.lines.at(-1).width,9);
    assert.equal(saved.lines.at(-1).marker,true);
    const downloading=page.waitForEvent("download");
    await page.locator("#tools").click();
    await page.locator("#categoryLayout").click();
    await page.locator("#pdf").click();
    const bytes=await readFile(await (await downloading).path());
    assert.equal(bytes.subarray(0,4).toString(),"%PDF");
    const pdfPages=bytes=>page.evaluate(async encoded=>{
      const pdf=await import("./pdf.min.mjs");
      pdf.GlobalWorkerOptions.workerSrc="./pdf.worker.min.mjs";
      const doc=await pdf.getDocument({data:Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))}).promise;
      const n=doc.numPages;
      await doc.destroy();
      return n;
    },bytes.toString("base64"));
    assert.equal(await pdfPages(bytes),2);
    await page.locator("#leave").click();
    await page.evaluate(()=>delete document.fullscreenEnabled);
    await page.locator("#more").selectOption("copy");
    assert.equal(await page.locator("#subject").inputValue(),"Lecture test (copy)");
    assert.equal(await page.locator("#paper").inputValue(),"ruled");
    await page.locator("#bookOpen").click();
    await page.locator("#noSheets").click();
    assert.ok(await page.locator("#bookSave").isDisabled());
    await page.locator("#sheetList input").nth(0).check();
    await page.locator("#sheetList input").nth(1).check();
    const combined=page.waitForEvent("download");
    await page.locator("#bookSave").click();
    assert.equal(await pdfPages(await readFile(await (await combined).path())),4);
    assert.equal(await page.locator("#subject").inputValue(),"Lecture test (copy)");
    const source={name:"Lecture.pdf",mimeType:"application/pdf",buffer:bytes};
    const openPdfInk=async()=>{
      await page.locator("#pdfSource").setInputFiles(source);
      await page.locator("#pExport:enabled").waitFor({timeout:10000});
    };
    await openPdfInk();
    const surface=page.locator("#pSurface");
    const findText=async term=>{
      await page.locator("#pQuery").fill(term);
      await page.locator("#pQuery").press("Enter");
    };
    await page.locator("#pFind").click();
    await findText("memory");
    await page.locator("#pFindStatus").filter({hasText:"No searchable text"}).waitFor({timeout:7000});
    await page.locator("#pEndFind").click();
    const note=page.locator("#pNoteText");
    await page.locator("#pNote").click();
    await note.fill("First page insight");
    assert.match(await page.locator("#pNoteStatus").innerText(),/Saved on this device/);
    await page.locator("#pNote").click();
    await page.locator("#pSize").selectOption("8");
    await surface.click({position:{x:100,y:80}});
    const pixel=()=>surface.evaluate(c=>c.getContext("2d").getImageData(0,0,c.width,c.height).data.reduce((sum,x)=>sum+x,0));
    assert.ok(!(await page.locator("#pUndo").isDisabled()));
    await page.locator("#pSplit").click();
    const splitPane=page.locator("#splitNotes");
    const pdfPane=page.locator("#pdfPane");
    const splitTools=page.locator("#splitBar");
    for(const width of [320,768,1024,390]){
      await page.setViewportSize({width,height:844});
      assert.ok(await splitTools.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Split toolbar overflow at "+width);
      assert.ok((await splitTools.boundingBox()).height<110);
    }
    assert.ok(await splitPane.locator("#preferencesPanel").isHidden());
    await splitTools.locator("#preferences").click();
    for(const id of ["pencil","quickInk","appendPage","favourites"])assert.ok(await splitPane.locator("#"+id).isVisible(),id);
    await splitPane.locator("#categoryEraser").click();
    assert.ok(await splitPane.locator("#eraseType").isVisible());
    assert.ok(await splitPane.locator("#weight").isHidden());
    await splitTools.locator("#pen").click();
    assert.ok(await splitPane.locator("#preferencesPanel").isHidden());
    const mobilePane=await splitPane.boundingBox(),mobilePdf=await pdfPane.boundingBox();
    assert.ok(mobilePane.y>=mobilePdf.y+mobilePdf.height-1);
    await page.setViewportSize({width:1024,height:768});
    const tabletPane=await splitPane.boundingBox(),tabletPdf=await pdfPane.boundingBox();
    assert.ok(tabletPane.x>=tabletPdf.x+tabletPdf.width-1);
    const noteLines=()=>page.evaluate(()=>{const db=JSON.parse(localStorage.kaiVisionNotepad1);return db.list[db.i].lines.length});
    const beforeSplit=await noteLines();
    await page.locator("#splitBar #pen").click();
    await page.locator("#splitBar #zoom").selectOption("150");
    await page.locator("#splitNotes #pad").click({position:{x:50,y:60}});
    assert.equal(await noteLines(),beforeSplit+1);
    await page.locator("#pNext").click();
    await page.locator("#pPin").click();
    await page.locator("#pNote").click();
    assert.equal(await note.inputValue(),"");
    await note.fill("Second page question");
    const notesDownload=page.waitForEvent("download");
    await page.locator("#pNotesDownload").click();
    const notesText=await readFile(await (await notesDownload).path(),"utf8");
    assert.equal(notesText,"Lecture.pdf\n\nPage 1\nFirst page insight\n\nPage 2\nSecond page question");
    await page.locator("#pNote").click();
    await page.locator("#pMode").selectOption("Highlight");
    await surface.click({position:{x:120,y:95}});
    await page.locator("#pUndo").click();
    await page.locator("#pRedo").click();
    assert.equal(await noteLines(),beforeSplit+1);
    await page.locator("#splitBar #undo").click();
    assert.equal(await noteLines(),beforeSplit);
    assert.equal(await page.locator("#pUndo").isDisabled(),false);
    await page.locator("#pSplit").click();
    assert.ok(await splitPane.isHidden());
    await page.locator("#pSplit").click();
    await page.setViewportSize({width:390,height:844});
    await page.locator("#pClose").click();
    await openPdfInk();
    assert.equal(await page.locator("#pJump").inputValue(),"2");
    await page.locator("#pNote").click();
    assert.equal(await note.inputValue(),"Second page question");
    await page.locator("#pLinks").selectOption("Notes:1");
    await page.locator("#pPin:enabled").waitFor();
    assert.equal(await note.inputValue(),"First page insight");
    await page.locator("#pNote").click();
    await page.locator("#pMode").selectOption("Straight");
    await surface.evaluate(canvas=>{
      const r=canvas.getBoundingClientRect();
      for(const [type,x,y] of [["pointerdown",10,25],["pointermove",60,42],["pointerup",90,65]]){
        canvas.dispatchEvent(new PointerEvent(type,{pointerId:123,pointerType:"pen",clientX:r.left+x,clientY:r.top+y}));
      }
    });
    const straight=await page.evaluate(()=>{
      const key=Object.keys(localStorage).find(k=>/^kaiVisionPdfInk1:[0-9-]+$/.test(k));
      return JSON.parse(localStorage[key])[1].at(-1);
    });
    assert.equal(straight.tool,"Highlight");
    assert.equal(straight.points[0][1],straight.points[1][1]);
    assert.notEqual(straight.points[0][0],straight.points[1][0]);
    assert.equal(await page.locator("#pLinks option[value='Highlights:1']").count(),1);
    await page.locator("#pUndo").click();
    assert.equal(await page.locator("#pLinks option[value='Highlights:1']").count(),0);
    await page.locator("#pLinks").selectOption("Bookmarks:2");
    await page.locator("#pPin:enabled").waitFor();
    assert.equal(await page.locator("#pJump").inputValue(),"2");
    assert.equal(await page.locator("#pPin").getAttribute("aria-pressed"),"true");
    await page.locator("#pPin").click();
    assert.equal(await page.locator("#pLinks option[value='Bookmarks:2']").count(),0);
    await page.locator("#pJump").fill("1");
    await page.locator("#pJump").press("Enter");
    await page.locator("#pUndo:enabled").waitFor();
    assert.equal(await page.locator("#pBack").isDisabled(),true);
    assert.equal(await page.locator("#pLinks optgroup[label='Pages with strokes'] option").count(),2);
    const marked=await pixel();
    await page.locator("#pUndo").click();
    assert.notDeepEqual(await pixel(),marked);
    await page.locator("#pRedo").click();
    const inkDownload=page.waitForEvent("download");
    await page.locator("#pExport").click();
    const annotated=await readFile(await (await inkDownload).path());
    assert.equal(await pdfPages(annotated),2);
    await page.locator("#pClose").click();
    await page.locator("#pdfSource").setInputFiles({...source,buffer:syntheticPdf(true)});
    await page.locator("#pFind:enabled").click();
    await findText("MEMORY");
    const match=page.locator("#pHits .current").first();
    await match.waitFor({timeout:7000});
    assert.equal(await page.locator("#pMatches option").count(),3);
    await page.locator("#pNextHit").click();
    await page.locator("#pFind:enabled").waitFor();
    assert.equal(await page.locator("#pJump").inputValue(),"2");
    const readPad=()=>page.evaluate(()=>{
      const db=JSON.parse(localStorage.kaiVisionNotepad1);
      return db.list[db.i].text;
    });
    const beforeClip=await readPad();
    const clip=page.locator("#pExcerptText");
    await page.locator("#pSelect").click();
    await page.locator("#pSend:enabled").waitFor();
    assert.match(await clip.inputValue(),/^Virtual memory/);
    await page.locator("#pSend").click();
    assert.match(await page.locator("#pExcerptStatus").innerText(),/Select some text/);
    await clip.evaluate(el=>el.setSelectionRange(0,14));
    await page.locator("#pSend").click();
    const savedClip=await readPad();
    assert.equal(savedClip,[beforeClip,"Virtual memory\n[Source · Lecture.pdf · p. 2]"].filter(Boolean).join("\n\n"));
    await page.locator("#pSelect").click();
    await page.locator("#pSend:enabled").waitFor();
    await clip.evaluate(el=>el.setSelectionRange(0,14));
    await page.locator("#pSend").click();
    assert.match(await page.locator("#pExcerptStatus").innerText(),/Already/);
    await page.locator("#pCancel").click();
    assert.equal(await readPad(),savedClip);
    const firstRect=await match.boundingBox();
    assert.ok(firstRect.width>5&&firstRect.height>3);
    await page.locator("#pNextHit").click();
    assert.ok((await match.boundingBox()).x>firstRect.x);
    await page.locator("#pZoom").selectOption("200");
    assert.ok(Math.abs((await match.boundingBox()).width-2*firstRect.width)<2);
    await page.locator("#pMatches").selectOption("0");
    await page.locator("#pFind:enabled").waitFor();
    assert.equal(await page.locator("#pJump").inputValue(),"1");
    await page.locator("#pPrevHit").click();
    await page.locator("#pFind:enabled").waitFor();
    assert.equal(await page.locator("#pMatches").inputValue(),"2");
    await findText("memory   management");
    await page.locator("#pFindStatus").filter({hasText:"1 match"}).waitFor();
    await page.locator("#pFind:enabled").waitFor();
    assert.equal(await page.locator("#pJump").inputValue(),"1");
    assert.ok(await page.locator("#pUndo").isDisabled());
    await findText(".*");
    await page.locator("#pFindStatus").filter({hasText:"No matches"}).waitFor();
    assert.equal(await page.locator("#pHits i").count(),0);
    await page.locator("#pClose").click();
    await page.locator("#wide").click();
    for(const n of [1,2]){
      await page.locator("#tools").click();
    await page.locator("#categoryPages").click();
      await page.locator("#widePages").click();
      await page.locator("#savedPages.preview[open]").waitFor();
      assert.ok(await page.locator("#pageResults canvas").count()>=2);
      await page.locator("#jumpNumber").fill(String(n));
      await page.locator("#jumpNumber").press("Enter");
      await page.locator("#savedPages").waitFor({state:"hidden"});
      assert.ok(await page.locator("#wideView").isVisible());
      assert.match(await page.locator("#pagePosition").textContent(),new RegExp("^"+n+" /"));
    }
    await page.locator("#leave").click();
    await page.locator("#browse").click();
    await page.locator("#pageQuery").fill("no such lecture");
    assert.match(await page.locator("#pageCount").innerText(),/No matching/);
    await page.locator("#pageQuery").fill("LAST IN FIRST");
    assert.equal(await page.locator("#pageResults canvas").count(),2);
    await page.locator("#pageFilter").selectOption("practice");
    assert.equal(await page.locator("#pageResults button").count(),1);
    await page.locator("#pageResults button").click();
    assert.equal(await page.locator("#subject").inputValue(),"Lecture test");
    assert.match(await page.locator("#stats").innerText(),/3 correct/);
    await page.locator("#folderButton").click();
    await page.locator("#editSemester").fill("Semester 4");
    await page.locator("#editSubject").fill("Operating Systems");
    await page.locator("#editChapter").fill("Memory management");
    await page.locator("#filePage").click();
    await page.locator("#add").click();
    assert.match(await page.locator("#folderButton").innerText(),/Memory management/);
    await page.locator("#folderButton").click();
    await page.locator("#editChapter").fill("Scheduling");
    await page.locator("#filePage").click();
    await page.locator("#browse").click();
    await page.locator("#filterSemester").selectOption("Semester 4");
    await page.locator("#filterSubject").selectOption("Operating Systems");
    assert.equal(await page.locator("#pageResults button").count(),2);
    await page.locator("#filterChapter").selectOption("Memory management");
    assert.equal(await page.locator("#pageResults button").count(),1);
    await page.locator("#pageResults button").click();
    assert.match(await page.locator("#stats").innerText(),/3 correct/);
    await page.locator("#folderButton").click();
    await page.locator("#unfile").click();
    await page.locator("#browse").click();
    await page.locator("#pageFilter").selectOption("unfiled");
    assert.equal(await page.locator("#pageResults button").count(),2);
    await page.locator("#pageResults button").first().click();
    await page.context().setOffline(true);
    await page.getByRole("button",{name:"Ask notes",exact:true}).click();
    await page.getByLabel("Search in").selectOption("lectures");
    await page.getByLabel("Answer style").selectOption("exam");
    await page.getByRole("textbox",{name:"Question"}).fill("What is Stack?");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.locator(".doubt-check summary").click();
    assert.match(await page.locator(".doubt-check").innerText(),/Stack/);
    await page.getByRole("button",{name:"Open Notepad page →"}).click();
    assert.equal(await page.locator("#subject").inputValue(),"Lecture test");
    await page.getByRole("button",{name:"Home",exact:true}).click();
    await page.locator(".home-write").filter({hasText:"Lecture test"}).click();
    assert.equal(await page.locator("#subject").inputValue(),"Lecture test");
    await page.getByRole("button",{name:"Home",exact:true}).click();
    assert.equal(await page.locator("#weekly-bars div").count(),7);
    await page.locator("#revision-budget").selectOption("15");
    assert.match(await page.locator("#revision-summary").innerText(),/About|Nothing due/);
    await page.locator("#weekly-metric").selectOption("answered");
    assert.match(await page.locator("#weekly-total").innerText(),/questions answered/);
    assert.ok(await page.locator(".student").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.context().setOffline(false);
    await page.getByRole("button",{name:"Home",exact:true}).click();
    await page.locator("#extracts .ref").first().click();
    assert.ok(await page.locator(".source-sheet aside").isVisible());
    await page.getByRole("button",{name:"Library",exact:true}).click();
    await page.locator("#theme").click();
    assert.equal(await page.locator("body.dark").count(),1);
    await page.locator("#theme").click();
    const policy=await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    assert.match(policy,/script-src 'self'/);
    const recovery=await browser.newPage({viewport:{width:390,height:844}});
    await recovery.addInitScript(()=>localStorage.setItem("kaiVisionV1","{malformed fixture"));
    await recovery.goto(base+"desk.html");
    await recovery.getByText("Library recovery mode",{exact:true}).waitFor();
    await recovery.getByRole("button",{name:"Export original data"}).waitFor();
    assert.equal(await recovery.evaluate(()=>localStorage.getItem("kaiVisionV1")),"{malformed fixture");
    await recovery.close();
    console.log("PASS malformed library recovery and restrictive script policy");

    for (const [name,text] of [
      ["Java.txt","Java is an object-oriented programming language. Inheritance allows a class to reuse behavior."],
      ["Math.txt","Algebra studies symbols. Matrices represent rectangular arrays."]
    ]) {
      await page.locator("#file").setInputFiles({name,mimeType:"text/plain",buffer:Buffer.from(text)});
      await page.getByRole("heading",{name,exact:true}).waitFor();
    }
    await page.getByRole("button",{name:"Library",exact:true}).click();
    assert.equal(await page.locator(".library-card").count(),3);
    await page.locator("#library-query").fill("java");
    assert.equal(await page.locator(".library-card").count(),1);
    await page.getByRole("button",{name:"Edit details"}).click();
    await page.getByLabel("Title",{exact:true}).fill("Java OOP");
    await page.getByLabel("Subject",{exact:true}).fill("Programming");
    await page.getByRole("button",{name:"Save details"}).click();
    await page.getByRole("heading",{name:"Java OOP"}).waitFor();
    await page.locator("#library-reset").click();
    await page.locator("#library-subject").selectOption("Programming");
    assert.equal(await page.locator(".library-card").count(),1);
    await page.locator("#library-reset").click();
    await page.locator("#library-sort").selectOption("subject");
    await page.locator(".subject-heading").filter({hasText:"Programming"}).waitFor();
    assert.equal(await page.locator(".library-card").count(),3);
    await page.locator("#library-sort").selectOption("title");
    assert.equal(await page.locator(".library-card h3").first().innerText(),"Java OOP");
    await page.locator("#library-query").fill("absent");
    await page.getByRole("heading",{name:"No matching notes"}).waitFor();
    await page.locator("#library-reset").click();
    for (const width of [320,360,390,768,1024,1440]) {
      await page.setViewportSize({width,height:844});
      for (const name of ["Home","Ask notes","Quiz","Exam","Flashcards","Notebook","Study space","Planner","Library"]) {
        await page.getByRole("button",{name,exact:true}).first().click();
        const size = await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(size.width<=size.viewport+1,name+" overflows at "+width+": "+JSON.stringify(size));
      }
      console.log("PASS no horizontal overflow at "+width+"px");
    }
    await page.reload();
    await page.getByRole("heading",{name:"Java OOP"}).waitFor();
    assert.equal(await page.locator(".library-card").count(),3);
    console.log("PASS import, search, edit, filter, sort and reload");
    await page.locator(".library-card").filter({hasText:"Operating Systems"}).getByRole("button",{name:"Open notes →"}).click();
    await page.getByRole("button",{name:"Exam",exact:true}).click();
    await page.locator("#exam-goal").fill("15");
    await page.locator("#exam-goal-save").click();
    await page.getByText("0 / 15",{exact:true}).waitFor();
    await page.locator("#exam-count").selectOption("5");
    await page.getByRole("button",{name:"Start timed exam →"}).click();
    await page.locator("#exam-timer").waitFor();
    await page.locator("#exam-options button").first().click();
    assert.equal(await page.locator("#exam-options button[aria-pressed=true]").count(),1);
    await page.getByRole("button",{name:"Next →"}).click();
    await page.getByRole("button",{name:"← Previous"}).click();
    assert.equal(await page.locator("#exam-options button[aria-pressed=true]").count(),1);
    page.once("dialog",dialog=>dialog.accept());
    await page.getByRole("button",{name:"Submit exam"}).click();
    await page.getByRole("heading",{name:/Score •/}).waitFor();
    assert.ok(await page.locator("#exam-review article").count()>=2);
    await page.getByRole("button",{name:"Back to exam & progress"}).click();
    await page.getByText("1 / 15",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Library",exact:true}).click();
    console.log("PASS timed exam, answer retention, review and daily goal");
    await page.locator(".library-card").filter({hasText:"Operating Systems"}).getByRole("button",{name:"Open notes →"}).click();
    await page.getByRole("button",{name:"Flashcards",exact:true}).first().click();
    const beforeBrowse=await page.evaluate(()=>localStorage.kaiVisionV1);
    const flashAction=name=>page.getByRole("button",{name,exact:true}).click();
    await flashAction("Browse all cards");
    assert.ok(await page.locator(".flash-nav button").first().isDisabled());
    await flashAction("Next card");
    assert.match(await page.locator(".flash-question h2").innerText(),/^_____ assigns/);
    await flashAction("Reveal answer");
    assert.equal(await page.locator(".flash-reveal h3").innerText(),"Round robin");
    assert.equal(await page.locator(".flash-ratings").count(),0);
    await flashAction("Hide answer");
    assert.equal(await page.locator(".flash-reveal").count(),0);
    await flashAction("Previous");
    for(let i=1;i<9;i++)await flashAction("Next card");
    assert.ok(await page.locator(".flash-nav button").last().isDisabled());
    await flashAction("Back to flashcards");
    assert.equal(await page.evaluate(()=>localStorage.kaiVisionV1),beforeBrowse);
    await page.locator("#flash-count").selectOption("5");
    await page.getByRole("button",{name:"Start review →"}).click();
    await page.getByRole("button",{name:"Reveal answer"}).click();
    await page.getByRole("button",{name:/Good · 2 days/}).click();
    await page.getByRole("button",{name:"Reveal answer"}).click();
    await page.getByRole("button",{name:/Again · 10 min/}).click();
    await page.getByRole("button",{name:"End session"}).click();
    await page.getByText("2 ratings saved · 1 recall lapse since this upgrade.").waitFor();
    await page.getByRole("button",{name:"Planner",exact:true}).click();
    await page.getByRole("button",{name:"Progress",exact:true}).click();
    await page.getByRole("heading",{name:"Flashcard analytics"}).waitFor();
    await page.getByRole("heading",{name:"Practice consistency"}).waitFor();
    await page.getByRole("heading",{name:"Subject performance"}).waitFor();
    assert.equal(await page.locator(".consistency-day").count(),30);
    assert.equal(await page.locator(".consistency-day.practiced").count(),1);
    await page.getByLabel("Activity",{exact:true}).selectOption("flashcards");
    assert.equal(await page.locator(".consistency-day.current strong").innerText(),"2");
    await page.getByLabel("Activity",{exact:true}).selectOption("combined");
    assert.equal(await page.locator(".consistency-day.current strong").innerText(),"1Q · 2R");
    await page.getByLabel("Activity",{exact:true}).selectOption("practice");
    assert.ok(await page.locator("#subject-performance .subject-entry").count()>=2);
    const sampleSubject=page.locator(".subject-entry").filter({hasText:"Sample notes"});
    assert.equal(await sampleSubject.locator(".subject-numbers strong").nth(1).innerText(),"1");
    assert.equal(await page.getByLabel("Library latest Good ratings").getAttribute("value"),"1");
    assert.equal(await page.getByLabel("Library latest Again ratings").getAttribute("value"),"1");
    await page.getByRole("button",{name:"Revision",exact:true}).click();
    await page.locator(".revision-next").getByRole("heading",{name:"Learn new flashcards"}).waitFor();
    await page.locator("[data-target-card]").filter({hasText:"Review early"}).first().click();
    await page.getByText("FLASHCARD • 1 / 1",{exact:true}).waitFor();
    await page.getByRole("button",{name:"End session"}).click();
    await page.getByRole("button",{name:"Planner",exact:true}).click();
    await page.getByRole("button",{name:"Start recommended review →"}).click();
    await page.getByText(/FLASHCARD • 1 \/ /).waitFor();
    await page.getByRole("button",{name:"End session"}).click();
    await page.getByRole("button",{name:"Library",exact:true}).click();
    console.log("PASS adaptive flashcard rating, saved progress, and planner analytics");
    await page.locator(".library-card").filter({hasText:"Operating Systems"}).getByRole("button",{name:"Open notes →"}).click();
    await page.getByRole("button",{name:"Notebook",exact:true}).click();
    await page.locator("#note-page").selectOption("2");
    await page.getByRole("button",{name:"Open page editor →"}).click();
    await page.getByText("PAGE 2 / 3",{exact:true}).waitFor();
    await page.locator("#note-editor").fill("Synthetic revision annotation");
    await page.getByRole("button",{name:"Save notes",exact:true}).click();
    await page.getByRole("button",{name:"Bookmark page"}).click();
    await page.getByRole("button",{name:"← Notebook"}).click();
    assert.equal(await page.locator("#note-page").inputValue(),"2");
    await page.locator("#saved-kind").selectOption("bookmarks");
    await page.locator("#saved-query").fill("not present");
    await page.getByText("No matching passages.").waitFor();
    await page.locator("#saved-query").fill("revision");
    await page.getByText("Synthetic revision annotation",{exact:true}).waitFor();
    await page.locator(".saved-passage").getByRole("button",{name:"Open",exact:true}).click();
    assert.equal(await page.locator("#note-editor").inputValue(),"Synthetic revision annotation");
    await page.getByRole("button",{name:"Next page →"}).click();
    assert.equal(await page.locator("#note-editor").inputValue(),"");
    await page.locator("#jump-page").fill("1");
    await page.locator("#jump-page").press("Enter");
    await page.getByText("PAGE 1 / 3",{exact:true}).waitFor();
    await page.locator("#find-text").fill("process");
    await page.locator("#find-text").press("Enter");
    await page.getByRole("button",{name:"Next match"}).click();
    await page.getByText("PAGE 2 / 3",{exact:true}).waitFor();
    assert.match(await page.locator(".note-source mark").innerText(),/process/i);
    await page.getByRole("button",{name:"Library",exact:true}).click();
    await page.locator(".library-card").filter({hasText:"Operating Systems"}).getByRole("button",{name:"Open notes →"}).click();
    assert.equal(await page.locator("#note-editor").inputValue(),"Synthetic revision annotation");
    for(const width of [320,768,1440]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Reader overflow at "+width);
    }
    await page.getByRole("button",{name:"Planner",exact:true}).click();
    await page.getByRole("button",{name:"Progress",exact:true}).click();
    const downloadPromise=page.waitForEvent("download");
    await page.getByRole("button",{name:"Download report ↓"}).click();
    const reportFile=await downloadPromise;
    assert.equal(reportFile.suggestedFilename(),"kai-vision-revision-report.txt");
    const reportText=await readFile(await reportFile.path(),"utf8");
    assert.match(reportText,/KAI Vision — Revision report/);
    assert.match(reportText,/Latest ratings: Again 1, Hard 0, Good 1, Easy 0/);
    assert.match(reportText,/Active days: 1\/30/);
    assert.match(reportText,/SUBJECT PERFORMANCE/);
    assert.match(reportText,/Flashcard ratings: 2/);
    assert.doesNotMatch(reportText,/Synthetic revision annotation/);
    await page.getByRole("button",{name:"Library",exact:true}).click();
    console.log("PASS notebook annotations, bookmarks, page navigation, and report download");
    await page.getByRole("button",{name:"Study space",exact:true}).click();
    assert.ok(await page.locator("#task-title").isHidden());
    await page.locator("#add-task summary").click();
    await page.locator("#task-title").fill("Synthetic lab assignment");
    await page.locator("#task-subject").fill("CSE");
    await page.getByRole("button",{name:"Add assignment"}).click();
    await page.locator("#assignment-list").getByText("Synthetic lab assignment").waitFor();
    assert.equal(await page.getByText("Synthetic lab assignment",{exact:true}).count(),1);
    await page.locator("#add-task summary").click();
    await page.locator("#task-title").fill("Draft for later");
    await page.locator("#calendar-next").click();
    await page.locator("#calendar-today").click();
    await page.locator("#focus-minutes").fill("1");
    await page.getByRole("button",{name:"Start focus",exact:true}).click();
    await page.getByRole("button",{name:"Pause",exact:true}).click();
    await page.getByText("Paused",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Planner",exact:true}).click();
    await page.getByRole("button",{name:"Study space",exact:true}).click();
    await page.getByRole("button",{name:"Resume",exact:true}).click();
    await page.getByRole("button",{name:"Reset timer",exact:true}).click();
    assert.equal(await page.locator("#task-title").inputValue(),"Draft for later");
    assert.equal(await page.locator("#focus-minutes").inputValue(),"1");
    await page.locator("#assignment-list").getByRole("button",{name:"Complete",exact:true}).click();
    await page.locator("#assignment-list").getByRole("button",{name:"Reopen",exact:true}).waitFor();
    await page.getByRole("button",{name:"Library",exact:true}).click();
    console.log("PASS assignment tracker, calendar, focus pause/resume and completion");




    await page.waitForFunction(()=>navigator.serviceWorker.controller && document.querySelector("#pwa-status").textContent==="Offline ready");
    const manifest = await page.evaluate(async()=> (await fetch("manifest.webmanifest")).json());
    assert.equal(manifest.display,"standalone");
    assert.deepEqual(manifest.icons.map(x=>x.sizes),["192x192","512x512","512x512"]);
    assert.equal(manifest.icons[2].purpose,"maskable");
    assert.equal(manifest.background_color,"#090a0c");
    const cacheUrls = await page.evaluate(async()=> {
      const names = await caches.keys();
      const matching = names.filter(x=>x.startsWith("kai-vision-shell:"));
      return (await Promise.all(matching.map(async name=>(await (await caches.open(name)).keys()).map(req=>req.url)))).flat();
    });
    assert.ok(cacheUrls.some(url=>url.endsWith("/pdf.worker.min.mjs")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/desk.html")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/exam.mjs")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/review.mjs")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/notebook.mjs")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/focus-ui.mjs")));
    assert.ok(cacheUrls.some(url=>url.endsWith("/integrity.mjs")));
    await page.evaluate(async()=>{const r=await fetch("./api/test"); if(!r.ok) throw Error("Synthetic API fixture failed");});
    // Remove the actual origin as well as emulating a network outage.
    // This excludes any HTTP-cache or network fallback from the test.
    await new Promise(resolve => {server.close(resolve);server.closeAllConnections();});
    await page.context().setOffline(true);
    assert.deepEqual(manifest.shortcuts.map(item=>item.name),["Notepad","Library","Quiz"]);
    const prefs = await phone.newPage();
    await prefs.goto(base+"desk.html");
    const setStart = async name => {
      await prefs.locator("nav").getByRole("button",{name:"Profile",exact:true}).click();
      await prefs.getByLabel("Start screen",{exact:true}).selectOption(name);
    };
    await setStart("Notepad");
    await prefs.reload();
    await prefs.waitForFunction(()=>document.querySelector("#view-title")?.textContent==="Notepad");
    await prefs.locator("#favourites button").nth(1).click();
    assert.equal(await prefs.locator("#weight").inputValue(),"7");
    await prefs.locator("#preferences").click();
    await prefs.locator("#brushSlot").selectOption("3");
    await prefs.locator("#categoryBrushes").click();
    await prefs.locator("#saveBrush").click();
    const lastTitle = await prefs.locator("#subject").inputValue();
    await setStart("Resume writing");
    await prefs.reload();
    await prefs.locator("#leave").waitFor();
    assert.equal(await prefs.locator("#toolColour").inputValue(),"#2457ad");
    assert.equal(await prefs.locator("#sizeRange").inputValue(),"7");
    await prefs.locator("#tools").click();
    await prefs.locator("#favourites button").first().click();
    await prefs.locator("#marker").click();
    await prefs.locator("#sizeRange").press("End");
    await prefs.locator("#erase").click();
    await prefs.locator("#tools").click();
    await prefs.locator("#categoryLayout").click();
    await prefs.locator("#dock").click();
    await prefs.locator("#tools").click();
    await prefs.locator("#categoryLayout").click();
    await prefs.locator("#zoom").selectOption("150");
    await prefs.waitForFunction(()=>JSON.parse(localStorage.getItem("kaiVisionWritingLayout"))?.zoom==="150");
    const writingArea = prefs.locator("#viewport");
    await writingArea.evaluate(el=>el.scrollTo(360,260));
    await prefs.waitForFunction(()=>JSON.parse(localStorage.kaiVisionWritingLayout).y>0);
    await prefs.reload();
    await prefs.locator("#wideView.bottom[open]").waitFor();
    assert.equal(await prefs.locator("#marker").getAttribute("class"),"on");
    assert.equal(await prefs.locator("#sizeRange").inputValue(),"12");
    await prefs.locator("#pen").click();
    assert.equal(await prefs.locator("#penStyle").inputValue(),"mono");
    assert.equal(await prefs.locator("#sizeRange").inputValue(),"3");
    await prefs.locator("#tools").click();
    await prefs.locator("#favourites button").nth(2).click();
    assert.equal(await prefs.locator("#toolColour").inputValue(),"#2457ad");
    assert.equal(await prefs.locator("#sizeRange").inputValue(),"7");
    assert.equal(await prefs.locator("#zoom").inputValue(),"150");
    assert.equal(await prefs.locator("#subject").inputValue(),lastTitle);
    const [left,top] = await writingArea.evaluate(el=>[el.scrollLeft,el.scrollTop]);
    assert.ok(Math.abs(left-360)<=1 && Math.abs(top-260)<=1);
    await prefs.locator("#tools").click();
    await prefs.locator("#categoryLayout").click();
    await prefs.locator("#pageStart").click();
    assert.deepEqual(await writingArea.evaluate(el=>[el.scrollLeft,el.scrollTop]),[0,0]);
    await prefs.locator("#leave").click();
    for (const shortcut of manifest.shortcuts) {
      const quick = await page.context().newPage();
      await quick.goto(new URL(shortcut.url,base).href);
      await quick.waitForFunction(name=>document.querySelector("#view-title")?.textContent===name,shortcut.name);
      await quick.close();
    }
    await setStart("Home");
    await prefs.reload();
    await prefs.waitForFunction(()=>document.querySelector("#view-title")?.textContent==="Home");
    await prefs.close();
    await page.reload();
    await page.getByRole("heading",{name:"Java OOP"}).waitFor();
    assert.equal(await page.locator(".library-card").count(),3);
    // Chromium network emulation may leave navigator.onLine true after a
    // service-worker navigation. Either ready label is valid; a real failed
    // network request below is the independent offline check.
    await page.waitForFunction(()=>["Offline ready","Offline · Local study available"].includes(document.querySelector("#pwa-status").textContent));
    assert.equal(await page.evaluate(async()=>{try{await fetch("./api/test");return false;}catch{return true;}}),true);
    await page.getByRole("button",{name:"Planner",exact:true}).click();
    await page.getByRole("button",{name:"Progress",exact:true}).click();
    await page.getByRole("heading",{name:"Practice consistency"}).waitFor();
    assert.equal(await page.locator(".consistency-day.practiced").count(),1);
    await page.getByLabel("Activity",{exact:true}).selectOption("flashcards");
    assert.equal(await page.locator(".consistency-day.current strong").innerText(),"2");
    await page.getByLabel("Activity",{exact:true}).selectOption("combined");
    assert.equal(await page.locator(".consistency-day.current strong").innerText(),"1Q · 2R");
    await page.getByLabel("Activity",{exact:true}).selectOption("practice");
    assert.ok(await page.locator("#subject-performance .subject-entry").count()>=2);
    await page.getByRole("button",{name:"Study space",exact:true}).click();
    await page.locator("#assignment-list").getByRole("button",{name:"Reopen",exact:true}).waitFor();
    await page.locator("#assignment-list").getByRole("button",{name:"Reopen",exact:true}).click();
    await page.locator("#assignment-list").getByRole("button",{name:"Complete",exact:true}).waitFor();
    await page.getByRole("button",{name:"5-minute break",exact:true}).click();
    await page.getByRole("button",{name:"Pause",exact:true}).click();
    await page.getByRole("button",{name:"Reset timer",exact:true}).click();
    await page.getByRole("button",{name:"Notebook",exact:true}).click();
    await page.getByText("Synthetic revision annotation",{exact:true}).waitFor();
    await page.locator(".saved-passage").getByRole("button",{name:"Open",exact:true}).click();
    assert.equal(await page.locator("#note-editor").inputValue(),"Synthetic revision annotation");
    await page.locator("#note-editor").fill("Updated offline annotation");
    await page.getByRole("button",{name:"← Notebook"}).click();
    await page.getByText("Updated offline annotation",{exact:true}).waitFor();
    await page.getByRole("button",{name:"＋ Create text notes"}).click();
    await page.getByLabel("Title",{exact:true}).fill("Typed offline note");
    await page.getByLabel("Source text",{exact:true}).fill("A compiler translates source code. An interpreter executes statements.");
    await page.getByRole("button",{name:"Create document"}).click();
    await page.getByRole("heading",{name:"Typed offline note",exact:true}).waitFor();
    await page.locator("#file").setInputFiles({name:"Offline.txt",mimeType:"text/plain",buffer:Buffer.from("Offline study is available without networking. Revision is the practice of recalling learned information.")});
    await page.getByRole("heading",{name:"Offline.txt",exact:true}).waitFor();
    await page.getByRole("button",{name:"Ask notes",exact:true}).first().click();
    const askOffline=async question=>{
      await page.getByRole("textbox",{name:"Question"}).fill(question);
      await page.getByRole("button",{name:"Ask ↑"}).click();
    };
    await askOffline("Revision vs offline study");
    const pair=page.locator("#answers section").first();
    assert.equal(await pair.locator(".best-answer button").count(),2);
    await pair.locator(".best-answer button").last().click();
    assert.match(await page.locator("aside mark").innerText(),/^Offline study/);
    await askOffline("Revision vs thermodynamics");
    await page.getByText(/scope for thermodynamics/).waitFor();
    await page.getByRole("button",{name:"New chat"}).click();
    await page.getByRole("textbox",{name:"Question"}).fill("What is revision?");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.getByText(/Revision is the practice of recalling learned information/).first().waitFor();
    await page.evaluate(()=>Object.defineProperty(window,"LanguageModel",{configurable:true,value:{
      availability:async()=>"available",create:async()=>({
        prompt:async input=>input.includes("What is revision?")&&input.includes("Explain it simply")?"Fixture answer [1]":"Missing context",
        destroy(){}
      })
    }}));
    await page.getByLabel("Local AI",{exact:true}).check();
    await page.getByRole("textbox",{name:"Question"}).fill("Explain it simply");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.getByText("Fixture answer [1]").waitFor();
    await page.locator(".note-draft button").first().click();
    assert.match(await page.locator("aside mark").innerText(),/^Revision is/);
    await page.getByText(/Following up on/).waitFor();
    await page.getByRole("button",{name:"New chat"}).click();
    assert.equal(await page.locator("#answers section").count(),0);
    await page.getByLabel("Local AI",{exact:true}).uncheck();
    await page.getByRole("textbox",{name:"Question"}).fill("compiler");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.getByText(/No matching passage in this search scope/).waitFor();
    await page.getByLabel("Search in").selectOption("all");
    await page.getByRole("textbox",{name:"Question"}).fill("compiler");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.getByRole("button",{name:"Typed offline note · p. 1",exact:true}).first().click();
    await page.locator("aside").getByRole("heading",{name:"Typed offline note",exact:true}).waitFor();
    await page.getByRole("button",{name:"Open source page →",exact:true}).click();
    await page.locator(".note-source mark").filter({hasText:"A compiler translates source code."}).waitFor();
    await page.getByRole("button",{name:"← Notebook",exact:true}).click();
    await page.getByRole("button",{name:"Library",exact:true}).click();
    await page.locator(".library-card").filter({hasText:"Offline.txt"}).getByRole("button",{name:"Open notes →"}).click();
    await page.getByRole("button",{name:"Quiz",exact:true}).click();
    await page.getByRole("button",{name:"Mixed practice"}).click();
    await page.getByText(/QUIZ • 1/).waitFor();
    await page.locator(".option").first().click();
    await page.getByRole("button",{name:"Continue →"}).click();
    await page.getByRole("button",{name:"Flashcards",exact:true}).click();
    await page.getByRole("button",{name:"Start review →"}).click();
    await page.getByRole("button",{name:"Reveal answer"}).click();
    await page.getByRole("button",{name:/Easy · 4 days/}).click();
    await page.getByRole("button",{name:"End session"}).click();
    await page.getByText("1 rating saved · 0 recall lapses since this upgrade.").waitFor();

    await page.locator("#file").setInputFiles({name:"Offline.pdf",mimeType:"application/pdf",buffer:syntheticPdf()});
    await page.getByRole("heading",{name:"Offline.pdf",exact:true}).waitFor();
    await page.getByText(/Paging is a memory management technique/).first().waitFor();
    const raster = await page.evaluate(()=>{
      const canvas=document.createElement("canvas"); canvas.width=900;canvas.height=240;
      const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,900,240);
      ctx.fillStyle="#000";ctx.font="34px Arial";
      ctx.fillText("A compiler translates source code.",30,80);
      ctx.fillText("Memory management uses paging.",30,145);
      return [canvas.toDataURL("image/png"),canvas.toDataURL("image/jpeg",0.95)];
    });
    const png=Buffer.from(raster[0].split(",")[1],"base64");
    const jpeg=Buffer.from(raster[1].split(",")[1],"base64");
    await page.locator("#file").setInputFiles({name:"Scan.png",mimeType:"image/png",buffer:png});
    try { await page.getByRole("heading",{name:"Scan.png",exact:true}).waitFor({timeout:60000}); } catch (error) { console.error("OCR image status:", await page.locator("#status").innerText(),errors);throw error; }
    await page.getByText(/A compiler translates source code/i).first().waitFor();
    await page.getByText(/OCR complete/).waitFor();
    await page.locator("#file").setInputFiles({name:"Scan.pdf",mimeType:"application/pdf",buffer:rasterPdf(jpeg)});
    await page.getByRole("heading",{name:"Scan.pdf",exact:true}).waitFor({timeout:60000});
    await page.getByText(/Memory management uses paging/i).first().waitFor();
    await page.getByText(/OCR complete/).waitFor();
    const beforeCancel = await page.evaluate(()=>localStorage.getItem("kaiVisionV1"));
    await page.locator("#file").setInputFiles({name:"Cancelled.png",mimeType:"image/png",buffer:png});
    await page.getByRole("button",{name:"Cancel import"}).click();
    await page.getByText("Import cancelled. No notes added.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem("kaiVisionV1")),beforeCancel);
    console.log("PASS offline local OCR on image and raster-only PDF, and cancellation");
    await page.getByRole("button",{name:"Notepad",exact:true}).click();
    for(const file of [{name:"Scan.pdf",mimeType:"application/pdf",buffer:rasterPdf(jpeg)},{name:"Scan.png",mimeType:"image/png",buffer:png}]){
      await page.locator("#pdfSource").setInputFiles(file);
      await page.locator("#pFind:enabled").click();
      await findText("memory management");
      if(file.name.endsWith(".pdf")){
        await page.locator("#pScan").click();
      }
      await page.locator("#pHits .current").first().waitFor({timeout:60000});
      assert.equal(await page.locator("#pHits .current").count(),2);
      assert.equal(await page.locator("#pMatches option").count(),1);
      assert.ok(await page.locator("#pUndo").isDisabled());
      await findText("compiler");
      await page.locator("#pHits .current").first().waitFor({timeout:5000});
      assert.equal(await page.locator("#pHits .current").count(),1);
      assert.ok(await page.locator("#pScan").isHidden());
      await page.locator("#pSelect").click();
      await page.locator("#pSelectAll:enabled").click();
      assert.match(await clip.inputValue(),/compiler translates/i);
      await page.locator("#pSend").click();
      assert.ok((await readPad()).endsWith("[Source · "+file.name+" · p. 1]"));
      await page.locator("#pClose").click();
    }
    console.log("PASS offline PDF and photo search, page-local OCR highlights and repeat queries");
    const urlsAfter = await page.evaluate(async()=> (await Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(r=>r.url)))).flat());
    assert.ok(!urlsAfter.some(url=>url.includes("/api/") || url.includes("Offline.txt") || url.includes("Offline.pdf") || url.includes("Scan.png") || url.includes("Scan.pdf")));
    await page.goto(base);
    await page.getByRole("heading",{name:"Your notes, in practice."}).waitFor();
    await page.getByRole("button",{name:"Quiz",exact:true}).click();
    await page.getByRole("button",{name:"Resource ordering"}).click();
    await page.getByText(/Correct. If both/).waitFor();
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Landing overflow at "+width);
    }
    await page.getByRole("button",{name:"Flashcard",exact:true}).click();
    await page.getByRole("button",{name:"Reveal answer"}).click();
    await page.getByRole("button",{name:"Show question"}).waitFor();
    await page.getByRole("link",{name:"Write notes"}).click();
    await page.getByRole("dialog",{name:"Create text notes"}).waitFor();
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.deepEqual(errors,[]);
    console.log("PASS manifest, offline reload, offline import and practice, private API bypass, and offline landing page");
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1});
