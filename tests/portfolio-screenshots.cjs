// Capture real frontend screenshots from a throwaway static origin; fixture data only.
const { chromium } = require("playwright");
const { createServer } = require("node:http");
const { readFile, mkdir } = require("node:fs/promises");
const { resolve, extname } = require("node:path");
const root = resolve(__dirname,"..");
const output = resolve(process.env.KAI_SCREENSHOTS_DIR || "portfolio-screenshots");
const mime={".html":"text/html",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript",".png":"image/png",".webp":"image/webp",".webmanifest":"application/manifest+json",".wasm":"application/wasm"};
const server=createServer(async(req,res)=>{
  try {
    const path=resolve(root,new URL(req.url,"http://localhost").pathname.slice(1)||"index.html");
    if(!path.startsWith(root+"/"))return res.writeHead(403).end();
    const content=await readFile(path);
    res.writeHead(200,{"Content-Type":mime[extname(path)]||"application/octet-stream"}).end(content);
  }catch{res.writeHead(404).end();}
});
(async()=>{
  await mkdir(output,{recursive:true});
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const base="http://127.0.0.1:"+server.address().port+"/";
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({ viewport:{width:1440,height:1000},deviceScaleFactor:1 });
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    const capture=(name,opts={})=>page.screenshot({path:resolve(output,name+".jpg"),type:"jpeg",quality:85,animations:"disabled",...opts});
    await page.goto(base,{waitUntil:"networkidle"});
    await capture("landing");
    await page.goto(base+"desk.html",{waitUntil:"networkidle"});
    await page.getByRole("button",{name:"Ask notes",exact:true}).click();
    await page.getByRole("textbox",{name:"Question"}).fill("What is deadlock?");
    await page.getByRole("button",{name:"Ask ↑"}).click();
    await page.getByRole("button",{name:"Operating Systems · p. 2",exact:true}).waitFor();
    await capture("cited-search");
    await page.evaluate(()=>{
      // Entire fixture is synthetic, intentionally not derived from actual learner data.
      const day=(offset)=>{const d=new Date();d.setDate(d.getDate()-offset);return d;};
      const entry=(offset,score,total)=>({date:day(offset).toLocaleDateString(),timestamp:+day(offset),score,total,answered:total,mode:"practice"});
      const deck=(name,subject,pages,history,misses)=>({name,subject,pages,history,misses,due:{}});
      const docs=[
        deck("Operating Systems","Operating Systems",["Deadlock is a circular wait for resources. Paging is a technique for memory management. Round robin is a scheduling algorithm."],[entry(0,4,5),entry(1,3,5),entry(2,4,5),entry(5,5,5),entry(8,3,5)],{Deadlock:2,Paging:1}),
        deck("Database Systems","DBMS",["Normalization is a technique for reducing data redundancy. A transaction is a logical unit of database operations. Indexing is a method of accelerating database queries."],[entry(0,3,4),entry(3,4,4),entry(7,2,4)],{Normalization:2}),
        deck("Algorithms","Data Structures",["A stack is a last in first out data structure. A queue is a first in first out data structure. Binary search is a technique for locating an item in a sorted collection."],[entry(1,3,3),entry(5,2,3)],{})
      ];
      localStorage.setItem("kaiVisionV1",JSON.stringify(docs));
    });
    await page.goto(base+"desk.html?portfolio=1#planner",{waitUntil:"networkidle"});
    await page.getByRole("button",{name:"Progress",exact:true}).click();
    await page.getByRole("heading",{name:"Subject performance"}).waitFor();
    await page.locator(".performance-grid").screenshot({path:resolve(output,"performance.jpg"),type:"jpeg",quality:85,animations:"disabled"});
    if(errors.length) throw Error(errors.join("\n"));
    console.log("Captured 3 screenshots from the running app with synthetic demo notes.");
  }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exit(1)});
