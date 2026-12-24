// Run against a local static server. Every note is synthetic, isolated per context.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { resolve, extname } = require("node:path");

const root = resolve(__dirname, "..");
const mime = {".html":"text/html",".css":"text/css",".mjs":"text/javascript",".png":"image/png"};
const server = createServer(async (req,res) => {
  const path = resolve(root, "." + new URL(req.url,"http://localhost").pathname);
  if (!path.startsWith(root + "/")) {res.writeHead(403).end(); return;}
  try {
    const content = await readFile(path);
    res.writeHead(200,{"Content-Type":mime[extname(path)] || "application/octet-stream"}).end(content);
  } catch {res.writeHead(404).end();}
});

(async () => {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror",err=>errors.push(err.message));
    await page.goto("http://127.0.0.1:"+server.address().port+"/desk.html#library");
    await page.getByRole("heading",{name:"Your library"}).waitFor();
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
    await page.locator("#library-sort").selectOption("title");
    assert.equal(await page.locator(".library-card h3").first().innerText(),"Java OOP");
    await page.locator("#library-query").fill("absent");
    await page.getByRole("heading",{name:"No matching notes"}).waitFor();
    await page.locator("#library-reset").click();
    for (const width of [320,360,390,768,1024,1440]) {
      await page.setViewportSize({width,height:844});
      for (const name of ["Overview","Ask notes","Quiz","Flashcards","Planner","Library"]) {
        await page.getByRole("button",{name,exact:true}).first().click();
        const size = await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(size.width<=size.viewport+1,name+" overflows at "+width+": "+JSON.stringify(size));
      }
      console.log("PASS no horizontal overflow at "+width+"px");
    }
    await page.reload();
    await page.getByRole("heading",{name:"Java OOP"}).waitFor();
    assert.equal(await page.locator(".library-card").count(),3);
    assert.deepEqual(errors,[]);
    console.log("PASS import, search, edit, filter, sort and reload");
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1});
