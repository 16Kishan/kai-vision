// Synthetic in-memory API + real browser. The live service and database are never used.
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {chromium}=require("playwright");
const {createServer}=require("node:http");
const {readFile}=require("node:fs/promises");
const {resolve,extname}=require("node:path");
const root=resolve(__dirname,"..","backend/public");
const mime={".html":"text/html",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript",".wasm":"application/wasm",".png":"image/png",".webmanifest":"application/manifest+json"};
let pad=null,reads=0,receivedImage;
let row=null, writes=0, serial=0, accounts={a:"fixture",b:"fixture"};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const device=(req.headers.cookie||"").match(/device=([ab])/)?.[1];
  const owner=accounts[device];
  const json=(x,code=200)=>res.writeHead(code,{"Content-Type":"application/json","Cache-Control":"private, no-store"}).end(JSON.stringify(x));
  if(url.pathname==="/api/auth/get-session")return json(owner?{user:{id:owner,email:"fixture@example.test"}}:null);
  if(url.pathname==="/api/auth/sign-out"){accounts[device]=null;return json(true);}
  if(url.pathname==="/api/handwriting"){
    let data="";for await(const buf of req)data+=buf;
    const input=JSON.parse(data);
    assert.deepEqual(Object.keys(input),["image"]);
    assert.ok(input.image.startsWith("data:image/png;base64,"));
    receivedImage=input.image;reads++;
    if(reads===2)await new Promise(resolve=>setTimeout(resolve,1200));
    return json({text:"Synthetic [unclear]"});
  }
  if(url.pathname==="/api/notepad"){
    if(!owner||req.headers["x-kai-sync-owner"]!==owner)return json(null,403);
    const rev=req.headers["if-match"];
    if(req.method==="GET")return json(pad);
    if(rev!==(pad?.revision||"new"))return json(null,409);
    let data="";for await(const buf of req)data+=buf;
    pad={revision:"p"+(++serial),payload:JSON.parse(data)};
    return json({revision:pad.revision});
  }
  if(url.pathname==="/api/backup"){
    if(!owner)return json(null,401);
    if(req.headers["x-kai-sync-owner"]!==owner)return json(null,403);
    const current=row?.owner===owner?row:null;
    if(req.method==="GET"){
      if(req.headers["if-match"]&&req.headers["if-match"]!==current?.revision)return json(null,409);
      return json(current?{revision:current.revision,saved:current.saved,...(url.searchParams.has("download")?{payload:current.payload}:{})}:null);
    }
    if(req.method==="PUT"){
      const rev=req.headers["if-match"];
      if(rev!==(current?.revision||"new"))return json(null,409);
      let data="";for await(const buf of req)data+=buf;
      row={owner,revision:"r"+(++serial),saved:Date.now(),payload:JSON.parse(data)};
      writes++;return json({revision:row.revision,saved:row.saved});
    }
    return json(null,405);
  }
  const path=resolve(root,url.pathname.slice(1)||"index.html");
  if(!path.startsWith(root+"/"))return res.writeHead(403).end();
  try{res.writeHead(200,{"Content-Type":mime[extname(path)]||"application/octet-stream"}).end(await readFile(path));}catch{res.writeHead(404).end();}
});
async function waitFor(predicate, label, seconds=30) {
  const end=Date.now()+seconds*1000;
  while(Date.now()<end){if(predicate())return;await new Promise(r=>setTimeout(r,200));}
  throw new Error("Timed out: "+label);
}
(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const origin="http://127.0.0.1:"+server.address().port;
  let browser;
  try{
    browser=await chromium.launch(process.env.KAI_TEST_CHROMIUM?{executablePath:process.env.KAI_TEST_CHROMIUM}:{});
    const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
    const pages=[];
    for(const [i,device] of ["a","b"].entries()){
      await contexts[i].addCookies([{name:"device",value:device,url:origin}]);
      const page=await contexts[i].newPage();
      page.on("dialog",dialog=>dialog.accept());
      page.on("pageerror",error=>console.error("PAGE ERROR",device,error));
      await page.goto(origin+"/desk.html#profile");
      await page.getByRole("button",{name:"Enable automatic sync",exact:true}).waitFor();
      pages.push(page);
    }
    const [a,b]=pages;
    const profile=async page=>{
      await page.getByRole("button",{name:"Profile",exact:true}).click();
      await page.getByRole("heading",{name:"Automatic sync",exact:true}).waitFor();
    };
    async function importNote(page,name){
      await page.locator("#file").setInputFiles({name,mimeType:"text/plain",buffer:Buffer.from("A process is a running program. Paging is a memory management technique.")});
      await page.getByRole("heading",{name,exact:true}).waitFor();
    }
    const openPad=page=>page.getByRole("button",{name:"Notepad",exact:true}).click();
    await openPad(a);
    await a.locator("#subject").fill("Lecture A");
    await a.locator("#fileToggle").click();
    await a.locator("#folderButton").click();
    await a.locator("#editSemester").fill("Semester 4");
    await a.locator("#editSubject").fill("Algorithms");
    await a.locator("#filePage").click();
    await a.locator("#preferences").click();
    await a.locator("#weight").selectOption("9");
    await a.locator("#pad").click();
    await a.locator("#wide").click();
    await a.locator("#tools").click();
    await a.locator("#quickInk").click();
    await a.locator("#sendInk").click();
    await a.locator("#preview").waitFor();
    assert.equal(await a.locator("#draft").inputValue(),"Synthetic [unclear]");
    assert.equal(await a.locator("#notes").inputValue(),"");
    await a.locator("#nextUnclear").click();
    assert.equal(await a.locator("#draft").evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),"[unclear]");
    await a.locator("#draft").fill("Edited lecture");
    assert.ok(await a.locator("#nextUnclear").isHidden());
    await a.locator("#useScan").click();
    await a.locator("#tools").click();
    await a.locator("#quickInk").click();
    assert.equal(await a.locator("#draft").inputValue(),"Edited lecture");
    assert.equal(reads,1);
    await a.locator("#useScan").click();
    assert.equal(await a.locator("#notes").inputValue(),"Edited lecture");
    await a.locator("#pad").click({position:{x:65,y:190}});
    await a.locator("#tools").click();
    await a.locator("#quickInk").click();
    await a.locator("#sendInk").click();
    await waitFor(()=>reads===2,"second reading");
    await a.locator("#stopReading").click();
    assert.match(await a.locator("#scanStatus").innerText(),/stopped/);
    await a.locator("#hideReading").click();
    await a.locator("#undo").click();
    assert.equal(await a.locator("#notes").inputValue(),"Edited lecture");
    assert.ok(await a.locator("#wideView").isVisible());
    await a.locator("#leave").click();
    await a.locator("#categoryEdit").click();
    await a.locator("#shape").selectOption("lasso");
    await a.locator("#pad").evaluate(canvas=>{
      const rect=canvas.getBoundingClientRect();
      const send=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:123,button:0,
        pointerType:"mouse",clientX:rect.x+x*rect.width,clientY:rect.y+y*rect.height}));
      send("pointerdown",.3,.3);
      for(const [x,y] of [[.7,.3],[.7,.7],[.3,.7],[.3,.3]])send("pointermove",x,y);
      send("pointerup",.3,.3);
    });
    await a.locator("#readSelection").click();
    const previewPng=await a.locator("#selectedPhoto").getAttribute("src");
    assert.ok(previewPng.startsWith("data:image/png"));
    assert.equal(reads,2);
    await a.locator("#sendInk").click();
    await a.locator("#preview").waitFor();
    assert.equal(receivedImage,previewPng);
    assert.equal(reads,3);
    await a.locator("#dismissScan").click();
    await a.locator("#pen").click();
    await a.locator("#notes").fill("Stack = Last in first out");
    await a.locator("#start").click();
    await a.locator("#skip").click();
    await a.locator("#forward").click();
    assert.equal(pad,null);
    await a.locator("#storage summary").click();
    await a.locator("#toggleCloud").click();
    await a.getByText("Notebook synced",{exact:true}).waitFor();
    await openPad(b);
    await b.locator("#storage summary").click();
    await b.locator("#toggleCloud").click();
    await b.waitForFunction(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0].title==="Lecture A");
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.kaiVisionNotepad1).list[0].lines.length),1);
    assert.match(await b.locator("#stats").innerText(),/1 skipped/);
    assert.equal(await b.locator("#folderButton").innerText(),"Semester 4 › Algorithms");
    await contexts[1].setOffline(true);
    await b.locator("#subject").fill("Offline B");
    await a.locator("#subject").fill("Online A");
    await waitFor(()=>pad.payload.list[0].title==="Online A","automatic ink notebook upload");
    await contexts[1].setOffline(false);
    await b.getByText(/Both copies changed/).waitFor();
    await b.locator("#now").click();
    await waitFor(()=>pad.payload.list.length===2,"both editions preserved");
    assert.deepEqual(pad.payload.list.map(p=>p.title),["Offline B","Online A"]);
    for(const page of pages){
      await page.locator("#toggleCloud").click();
      await profile(page);
    }
    const contains=name=>row?.payload.docs.some(d=>d.name===name);
    assert.equal(writes,0,"No data sent before consent");
    await a.getByRole("button",{name:"Enable automatic sync",exact:true}).click();
    await a.getByRole("button",{name:"Turn off sync",exact:true}).waitFor();
    assert.equal(writes,1);
    // Simulate a pre-timetable sync baseline. Legacy consent must never upload exam details.
    delete row.payload.examPlan;
    const legacyDigest=createHash("sha256").update(JSON.stringify(row.payload)).digest("hex");
    await a.evaluate(digest=>{
      const baseline=JSON.parse(localStorage.kaiVisionSyncV1);
      delete baseline.examSync;
      baseline.digest=digest;
      localStorage.kaiVisionSyncV1=JSON.stringify(baseline);
    },legacyDigest);
    await a.getByRole("button",{name:"Planner",exact:true}).click();
    await a.getByRole("button",{name:"Exams",exact:true}).click();
    await a.getByRole("button",{name:"Create timetable",exact:true}).click();
    await a.getByRole("textbox",{name:"Exam name"}).fill("Cloud timetable fixture");
    await a.locator('input[name="date"]').fill("2099-01-01");
    await a.getByRole("textbox",{name:"Topics, one per line"}).fill("Paging\nDeadlocks");
    await a.getByRole("button",{name:"Save timetable"}).click();
    await a.getByLabel("Complete Cloud timetable fixture today").click();
    await importNote(a,"Device A.txt");
    await waitFor(()=>contains("Device A.txt"),"legacy automatic upload");
    assert.equal(row.payload.examPlan,undefined);
    await profile(a);
    await a.getByRole("button",{name:"Include exam timetable",exact:true}).click();
    await waitFor(()=>row.payload.examPlan?.name==="Cloud timetable fixture","consented exam upload");
    console.log("PASS legacy consent remains unchanged until exam sync is enabled");
    console.log("PASS explicit opt-in and automatic saved-note upload");
    await a.getByRole("button",{name:"Flashcards",exact:true}).first().click();
    await a.getByRole("button",{name:"Start review →"}).click();
    await a.getByRole("button",{name:"Reveal answer"}).click();
    await a.getByRole("button",{name:/Good · 2 days/}).click();
    await a.getByRole("button",{name:"End session"}).click();
    await waitFor(()=>Object.values(row?.payload.docs.find(d=>d.name==="Device A.txt")?.reviewDaily??{}).some(counts=>counts[2]===1),"daily review automatic upload");
    await profile(b);
    await Promise.all([b.waitForEvent("load"),b.getByRole("button",{name:"Use cloud copy & enable sync",exact:true}).click()]);
    await b.getByRole("button",{name:"Turn off sync",exact:true}).waitFor();
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.kaiVisionV1).some(d=>d.name==="Device A.txt")),true);
    assert.equal(await b.evaluate(()=>Object.values(JSON.parse(localStorage.kaiVisionV1).find(d=>d.name==="Device A.txt").reviewDaily??{}).some(counts=>counts[2]===1)),true);
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.kaiVisionExamPlan1).name),"Cloud timetable fixture");
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.kaiVisionExamPlan1).done.length),1);
    console.log("PASS second device adoption including exam timetable and review counts");
    await importNote(a,"A later.txt");
    await profile(a);
    await a.getByRole("button",{name:"Sync now",exact:true}).click();
    await waitFor(()=>contains("A later.txt"),"device A sync");
    const remoteRevision=row.revision;
    await importNote(b,"B conflicting.txt");
    await profile(b);
    await b.getByRole("button",{name:"Sync now",exact:true}).click();
    await b.waitForFunction(()=>document.querySelector("#automatic-sync-status")?.textContent.includes("both copies changed"));
    assert.equal(row.revision,remoteRevision);assert.equal(contains("B conflicting.txt"),false);
    assert.equal(await b.evaluate(()=>JSON.parse(localStorage.kaiVisionV1).some(d=>d.name==="B conflicting.txt")),true);
    await Promise.all([b.waitForEvent("load"),b.getByRole("button",{name:"Use cloud copy & keep sync",exact:true}).click()]);
    await b.waitForFunction(()=>JSON.parse(localStorage.kaiVisionV1).some(d=>d.name==="A later.txt"));
    await b.getByRole("button",{name:"Turn off sync",exact:true}).waitFor();
    console.log("PASS conflict keeps both copies and explicit resolution applies cloud version");
    await b.getByRole("button",{name:"Planner",exact:true}).click();
    await b.getByRole("button",{name:"Exams",exact:true}).click();
    await b.getByRole("heading",{name:/Cloud timetable fixture/}).waitFor();
    await b.getByRole("button",{name:"Remove",exact:true}).click();
    await waitFor(()=>row.payload.examPlan===null,"exam removal upload");
    await profile(a);
    await Promise.all([a.waitForEvent("load"),a.getByRole("button",{name:"Use cloud copy & keep sync",exact:true}).click()]);
    await a.getByRole("button",{name:"Turn off sync",exact:true}).waitFor();
    assert.equal(await a.evaluate(()=>localStorage.kaiVisionExamPlan1),"null");
    console.log("PASS explicit removal syncs across devices");
    // Wait for shell to be cached before disconnecting.
    await b.waitForFunction(()=>document.querySelector("#pwa-status").textContent==="Offline ready");
    await contexts[1].setOffline(true);
    await importNote(b,"Offline change.txt");
    assert.equal(contains("Offline change.txt"),false);
    await contexts[1].setOffline(false);
    await waitFor(()=>contains("Offline change.txt"),"upload after reconnect");
    console.log("PASS offline edits upload after reconnect");
    accounts.b="other";
    await importNote(b,"Wrong account.txt");
    await profile(b);
    await b.getByRole("button",{name:"Enable automatic sync",exact:true}).waitFor();
    const before=writes;
    assert.equal(await b.evaluate(()=>localStorage.getItem("kaiVisionSyncV1")),null);
    assert.equal(contains("Wrong account.txt"),false);
    assert.equal(writes,before);
    assert.equal(row.owner,"fixture");
    console.log("PASS changed-account guard");
  }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
