import {isImage,imageCanvas,pdfCanvas,createLocalOCR,scanLayout,MAX_SCAN_PAGES} from "./ocr.mjs";
import {captureInk,pencilBridge} from "./pad-data.mjs";
import {pdfWriter} from "./pad-export.mjs";

export function pdfInk(root,pencil,download,splitNotes,appendExcerpt){
  const $=id=>root.getElementById(id);
  const view=document.createElement("dialog");
  view.id="pdfStudio";
  view.setAttribute("aria-label","Annotate PDF or photo");
  view.innerHTML=`<style>
  #pdfStudio{width:100%;max-width:none;height:100dvh;max-height:none;margin:0;padding:0;border:none;border-radius:0;overscroll-behavior:none}
  #pdfStudio[open]{display:flex;flex-direction:column}
  #pdfStudio nav{padding:8px;gap:6px;border-bottom:1px solid var(--hair);user-select:none;-webkit-user-select:none;overflow:auto;max-height:45dvh}
  #pdfStudio nav>*{flex:none}
  #pdfStudio button,#pdfStudio select{padding:7px 10px;font-size:14px}
  #pdfStudio input[type=color]{padding:2px;width:34px;height:34px}
  #pJumpForm{display:flex;gap:5px;align-items:center;font-size:14px}
  #pJump{width:66px;padding:7px}
  #pLinks{max-width:138px}
  #pExcerpt{width:min(94%,610px);padding:18px;max-height:88dvh;overflow:auto}
  #pExcerpt h2{margin:0 0 8px}
  #pExcerpt p{font-size:14px;margin:8px 0}
  #pExcerptText{user-select:text;-webkit-user-select:text;-webkit-touch-callout:default;height:32dvh;line-height:1.55}
  #pExcerpt footer{display:flex;gap:8px;flex-wrap:wrap}
  #pExcerpt button{min-height:42px}
  #pNoteBox{padding:6px 10px;border-bottom:1px solid var(--hair);max-height:32dvh;overflow:auto}
  #pNoteBox textarea{margin:4px 0;min-height:48px;height:10dvh;user-select:text;-webkit-user-select:text;resize:vertical}
  #pNoteBox footer{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
  #pNoteBox small{font-size:12px}
  #pNote[aria-expanded=true]{background:var(--ink);color:var(--panel)}
  #pSheet{position:relative;width:100%}
  #pHits{position:absolute;inset:0;overflow:hidden;pointer-events:none}
  #pHits i{position:absolute;transform-origin:0 0;background:#65c6fa60;border-radius:2px}
  #pHits .current{background:#35bf9e66;outline:1px solid #167862}
  #pFindBox:not([hidden]){display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:6px 10px;border-bottom:1px solid var(--hair)}
  #pFindBox input{flex:1 1 110px;min-width:0;font-size:16px}
  #pFindBox select{max-width:145px}
  #pFindBox small{overflow-wrap:anywhere}
  #pFind[aria-expanded=true]{background:var(--ink);color:var(--panel)}
  #pdfStage{flex:1;overflow:auto;background:var(--rail);overscroll-behavior:contain}
  #pdfStage canvas{background:white;border:none;margin:auto;max-width:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
  #pdfMessage{padding:6px 12px;overflow-wrap:anywhere}
  #pdfPane{display:flex;flex-direction:column;min-width:0;min-height:0;flex:1}
  #pdfStudio.split[open]{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
  #pdfStudio.split #pdfPane{border-right:1px solid var(--hair)}
  #pdfStudio.split nav,#splitHead{display:flex;flex-wrap:nowrap;align-items:center;gap:6px;padding:7px;overflow-x:auto;white-space:nowrap;flex:none}
  #pdfStudio.split nav{scrollbar-width:thin}
  #pdfStudio.split #pdfMessage,#splitStatus{display:block;font-size:12px;padding:5px 10px;overflow-wrap:anywhere}
  #splitNotes{overflow:auto;min-width:0;min-height:0;overscroll-behavior:contain}
  #splitHead>*{flex:none}
  #splitHead #subject{flex:1;min-width:0;margin:0;font:18px Georgia,serif}
  #splitHead #pages{max-width:min(32%,135px)}
  #splitNotes{container-type:inline-size}
  @container(max-width:420px){#splitHead>b{display:none}}
  #pdfStudio.split #splitBar{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:2px;padding:4px;max-height:none}
  #splitBar>button{display:grid;place-items:center;min-width:0;min-height:44px;font-size:0;padding:0;border:0}
  #splitBar>button svg{display:block;width:20px;height:20px}
  #splitBar #preferences[aria-expanded=true]{background:var(--ink);color:var(--panel)}
  #splitBar #sizeRail{grid-column:span 5;min-width:0;gap:4px}
  #splitBar #sizeRange{min-width:0;flex:1}
  #splitBar #zoom{grid-column:span 3;min-width:0;width:100%}
  #splitBar #sizeRail[hidden]+#zoom{grid-column:1/-1}
  #splitNotes #splitQuick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-basis:100%}
  #splitNotes #preferencesPanel{margin:0;padding:8px}
  #splitNotes #groupBar{flex-wrap:wrap}
  #splitNotes #groupBar button{padding:8px 5px}
  #splitNotes #favourites button{padding:0}
  #splitNotes #swatches button{padding:0}
  @container(max-width:410px){#splitBar #sizeDot{display:none}}
  #splitNotes #viewport{max-height:64dvh;border-radius:0;margin:0}
  #splitNotes #pad{width:calc(100% * var(--scale,1));max-width:none}
  #splitNotes #notes{margin:6px 3%;width:94%;height:20dvh;user-select:text;-webkit-user-select:text}
  #splitNotes #selection{padding:6px}
  #splitNotes #selection[hidden]{display:none}
  #splitNotes[hidden]{display:none}
  @media(max-width:720px) and (orientation:portrait){
    #pdfStudio.split[open]{grid-template-columns:minmax(0,1fr);grid-template-rows:44% 56%}
    #pdfStudio.split #pdfPane{border-right:none;border-bottom:2px solid var(--hair)}
    #splitNotes #viewport{max-height:34dvh}
  }
  </style>
  <div id=pdfPane><nav aria-label="PDF tools">
  <button id=pSplit aria-pressed=false>Split screen</button><button id=pClose>Close</button><button id=pFind aria-expanded=false aria-controls=pFindBox>Find</button><button id=pSelect>Select text</button>
  <button id=pBack aria-label="Previous PDF page">←</button><form id=pJumpForm><input type=number required min=1 step=1 inputmode=numeric aria-label="PDF page number" id=pJump><span id=pNumber></span><button>Go</button></form><button id=pNext aria-label="Next PDF page">→</button>
  <button id=pNote aria-controls=pNoteBox aria-expanded=false>Quick note</button><button id=pPin>Bookmark</button><select id=pLinks aria-label="PDF quick links"></select>
  <select id=pMode aria-label="PDF drawing tool"><option>Pen</option><option>Highlight</option><option value="Straight">Straight highlight</option><option>Eraser</option><option>Pan</option></select>
  <input type=color value="#213a90" id=pColor aria-label="PDF ink colour">
  <select id=pSize aria-label="PDF thickness"><option value=2>Fine</option><option value=4 selected>Medium</option><option value=8>Bold</option></select>
  <button id=pUndo>Undo</button><button id=pRedo>Redo</button>
  <select id=pZoom aria-label="PDF zoom"><option value=100>Fit width</option><option value=150>150%</option><option value=200>200%</option><option value=300>300%</option></select>
  <label><input type=checkbox id=pOnly> Pen only</label>
  <button id=pExport class=on>Download annotated PDF</button></nav>
  <form id=pFindBox hidden role=search aria-label="Find in PDF">
    <input type=search id=pQuery maxlength=160 aria-label="Search PDF text" placeholder="Word or phrase" autocomplete=off>
    <button id=pSearch>Search</button><button type=button id=pEndFind aria-label="Close search">×</button>
    <select hidden id=pMatches aria-label="PDF search results"></select>
    <button type=button id=pPrevHit aria-label="Previous match">↑</button><button type=button id=pNextHit aria-label="Next match">↓</button>
    <button type=button id=pScan hidden>Scan pages</button>
    <button type=button id=pStop hidden>Stop</button>
    <small role=status id=pFindStatus></small>
  </form>
  <div id=pNoteBox hidden>
    <label for=pNoteText id=pNoteLabel></label>
    <textarea id=pNoteText maxlength=4000 placeholder="Write a thought or question about this page"></textarea>
    <footer><small role=status id=pNoteStatus></small><button id=pNotesDownload>Download notes</button></footer>
  </div>
  <small id=pdfMessage role=status></small>
  <div id=pdfStage><div id=pSheet><canvas id=pSurface aria-label="PDF writing surface"></canvas><div aria-hidden=true id=pHits></div></div></div></div>
  <div id=splitNotes role=region aria-label="Study notes" hidden>
    <div id=splitHead><b>Notepad</b></div>
    <nav id=splitBar aria-label="Notepad tools"></nav><div id=splitStatus></div>
  </div>
  <dialog id=pExcerpt aria-labelledby=pExcerptTitle>
    <h2 id=pExcerptTitle>Select text</h2>
    <p id=pSourceLine></p>
    <textarea id=pExcerptText aria-label="Page text" readonly></textarea>
    <p id=pExcerptStatus role=status></p>
    <footer><button id=pSend class=on>Add to Notepad</button><button id=pSelectAll>Select all</button><button id=pCancel>Close</button></footer>
  </dialog>`;
  const input=document.createElement("input");
  input.type="file";input.accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp";input.hidden=true;input.id="pdfSource";
  root.append(input,view);
  function setSplit(on){
    if(!splitNotes(on))return false;
    view.classList.toggle("split",on);
    $("pSplit").textContent=on?"PDF only":"Split screen";
    $("pSplit").setAttribute("aria-pressed",String(on));
    return true;
  }
  $("pSplit").onclick=()=>{if(!active)setSplit(!view.classList.contains("split"))};
  const surface=$("pSurface"),stage=$("pdfStage"),mode=$("pMode");
  const base=document.createElement("canvas"),ink=document.createElement("canvas");
  const g=surface.getContext("2d"),brush=ink.getContext("2d");
  let doc,file,key,raw,marks,redo,number,busy=false,active=null,dirty=false,ready=false;
  const search=pdfSearch($,()=>({doc,busy,number,ready,active,photo:file&&isImage(file)}),show);
  const excerpt=$("pExcerpt"),pageText=$("pExcerptText"),hint=$("pExcerptStatus");
  let reading=null;
  function closeExcerpt(){
    reading?.abort();reading=null;
    excerpt.close();pageText.value="";$("pSourceLine").textContent="";
  }
  excerpt.oncancel=e=>{e.preventDefault();e.stopPropagation();closeExcerpt()};
  $("pCancel").onclick=closeExcerpt;
  $("pSelectAll").onclick=()=>{pageText.focus();pageText.select()};
  $("pSelect").onclick=async()=>{
    if(!ready||busy||active)return;
    const n=number,source=file.name.replace(/[\r\n]+/g," ")+" · p. "+n;
    const controller=new AbortController(),{signal}=controller;
    reading=controller;
    $("pSourceLine").textContent=source+" → "+($("subject").value||"Untitled");
    $("pSelectAll").disabled=$("pSend").disabled=true;
    hint.textContent="Reading page…";
    excerpt.showModal();
    try{
      const {text,ocr}=await search.pageText(n,signal,()=>{hint.textContent="Reading English on this device…"});
      if(signal.aborted)return;
      if(!text){hint.textContent="No readable text on this page.";return}
      pageText.value=text;
      pageText.setSelectionRange(0,0);pageText.scrollTop=0;
      hint.textContent=(ocr?"Check the scan for errors. ":"")+"Select a passage or choose Select all.";
      $("pSelectAll").disabled=$("pSend").disabled=false;
      $("pSend").onclick=()=>{
        const selection=textFromField();
        if(!selection){hint.textContent="Select some text first.";return}
        const error=appendExcerpt(selection,source);
        if(error){hint.textContent=error;return}
        closeExcerpt();
        message("Added to Notepad · "+($("subject").value||"Untitled")+(dirty?" · PDF ink still unsaved.":""));
      };
    }catch{
      if(!signal.aborted)hint.textContent="Could not read this page. Try again after offline files are ready.";
    }
  };
  function textFromField(){
    return pageText.value.slice(pageText.selectionStart,pageText.selectionEnd).trim();
  }
  const message=text=>$("pdfMessage").textContent=text;
  const strokes=()=>marks[number]??=[];
  let bookmarks=new Set();
  let notes={},notesRaw=null,noteDirty=false,notesAvailable=false;
  const field=$("pNoteText");
  function notePages(){
    return Object.keys(notes).map(Number).filter(validPage).sort((a,b)=>a-b);
  }
  function loadNotes(){
    notesRaw=localStorage.getItem(key+":notes");
    const saved=JSON.parse(notesRaw??"{}");
    if(!saved||Array.isArray(saved)||typeof saved!=="object"||
      !Object.entries(saved).every(([n,text])=>String(+n)===n&&validPage(+n)&&typeof text==="string"))return;
    notes=saved;
    notesAvailable=true;
  }
  function noteInfo(){
    $("pNote").textContent=notes[number]?"View note":"Quick note";
    $("pNoteLabel").textContent="Page "+number+" · "+file.name;
    $("pNotesDownload").disabled=!notePages().length;
    $("pNoteStatus").textContent=noteDirty?"Not saved. Download notes before closing.":notes[number]?"Saved on this device":"Only on this device · Separate from PDF";
  }
  $("pNote").onclick=()=>{
    const box=$("pNoteBox");
    box.hidden=!box.hidden;
    $("pNote").setAttribute("aria-expanded",String(!box.hidden));
    if(!box.hidden)field.focus();
  };
  field.oninput=()=>{
    if(!notesAvailable||busy||!ready)return;
    const had=!!notes[number];
    if(field.value.trim())notes[number]=field.value;else delete notes[number];
    noteDirty=true;
    try{
      if(localStorage.getItem(key+":notes")===notesRaw){
        const value=JSON.stringify(notes);
        localStorage.setItem(key+":notes",value);
        notesRaw=value;noteDirty=false;
      }
    }catch{}
    noteInfo();
    if(had!==!!notes[number])refreshPages();
  };
  $("pNotesDownload").onclick=()=>{
    const entries=notePages().map(n=>"Page "+n+"\n"+notes[n]);
    download(new Blob([[file.name,...entries].join("\n\n")],{type:"text/plain;charset=utf-8"}),".txt",file.name.replace(/\.pdf$/i,"").slice(0,80)+" notes");
  };
  const validPage=n=>Number.isInteger(n)&&n>=1&&n<=doc.numPages;
  function readBookmarks(){
    const saved=JSON.parse(localStorage.getItem(key+":bookmarks")||"[]");
    if(!Array.isArray(saved))throw Error();
    return new Set(saved.filter(validPage));
  }
  function refreshPages(){
    const menu=$("pLinks");
    menu.replaceChildren(new Option("Quick links",""));
    const groups=[
      ["Bookmarks",[...bookmarks]],
      ["Notes",notePages()],
      ["Highlights",Object.keys(marks||{}).map(Number).filter(n=>validPage(n)&&marks[n]?.some(line=>line.tool==="Highlight"))],
      ["Pages with strokes",Object.keys(marks||{}).map(Number).filter(n=>validPage(n)&&marks[n]?.length)]
    ];
    for(const [name,pages] of groups){
      if(!pages.length)continue;
      const group=document.createElement("optgroup");
      group.label=name;
      for(const n of pages.sort((a,b)=>a-b))group.append(new Option("Page "+n,name+":"+n));
      menu.append(group);
    }
    menu.disabled=busy||!doc||menu.options.length===1;
    const pinned=bookmarks.has(number);
    $("pPin").textContent=pinned?"Unbookmark":"Bookmark";
    $("pPin").setAttribute("aria-pressed",String(pinned));
    $("pPin").disabled=busy||!doc;
    $("pJump").max=doc?.numPages||1;
    $("pJump").value=number;
    $("pNumber").textContent=doc?"/ "+doc.numPages:"";
  }
  $("pJumpForm").onsubmit=e=>{
    e.preventDefault();
    const target=$("pJump").valueAsNumber;
    if(!busy&&!active&&doc&&validPage(target))show(target);
  };
  $("pLinks").onchange=e=>{
    const target=Number(e.target.value.split(":")[1]);
    e.target.value="";
    if(!busy&&!active&&doc&&validPage(target))show(target);
  };
  $("pPin").onclick=()=>{
    try{
      const next=readBookmarks();
      if(bookmarks.has(number))next.delete(number);else next.add(number);
      localStorage.setItem(key+":bookmarks",JSON.stringify([...next]));
      bookmarks=next;
      refreshPages();
      if(!dirty)message(bookmarks.has(number)?"Page bookmarked on this device.":"Bookmark removed.");
    }catch{message("Bookmark could not be saved. Check browser storage.")}
  };
  function controls(){
    for(const el of $("pdfPane").querySelectorAll("nav button,nav select,nav input"))el.disabled=busy||!doc;
    $("pClose").disabled=busy;
    $("pBack").disabled=busy||number<=1;
    $("pNext").disabled=busy||!doc||number>=doc?.numPages;
    $("pUndo").disabled=busy||!marks?.[number]?.length;
    $("pRedo").disabled=busy||!redo?.[number]?.length;
    $("pExport").disabled=busy||!ready;
    $("pSelect").disabled=busy||!ready;
    search.refresh();
    $("pNote").disabled=field.disabled=busy||!ready||!notesAvailable;
    refreshPages();
  }
  function save(){
    dirty=true;
    try{
      if(localStorage.getItem(key)!==raw)throw Error();
      const value=JSON.stringify(marks);
      localStorage.setItem(key,value);raw=value;dirty=false;
      message("Ink saved on this device. Reopen the same PDF to resume.");
    }catch{message("Ink unsaved. Storage full or another tab changed it. Download before closing.")}
    controls();
  }
  function paint(line){
    const {points,tool,color,width}=line;
    brush.save();
    brush.globalCompositeOperation=tool==="Eraser"?"destination-out":tool==="Highlight"?"destination-over":"source-over";
    brush.globalAlpha=tool==="Highlight" ? .36 : 1;
    brush.strokeStyle=color;
    brush.lineWidth=width*ink.width/1600;
    brush.lineCap=brush.lineJoin="round";
    brush.beginPath();
    for(const [x,y] of points)brush.lineTo(x*ink.width,y*ink.height);
    const [x,y]=points.at(-1);
    brush.lineTo(x*ink.width+.01,y*ink.height);
    brush.stroke();brush.restore();
  }
  // Copy just the affected pixels. Both layers use the same backing size.
  function paintPatch(line,points){
    paint({...line,points});
    const w=ink.width,h=ink.height,pad=Math.ceil(line.width*w/3200)+3;
    let x=w,y=h,right=0,bottom=0;
    for(const [u,v] of points){
      x=Math.min(x,u*w);y=Math.min(y,v*h);
      right=Math.max(right,u*w);bottom=Math.max(bottom,v*h);
    }
    x=Math.max(0,Math.floor(x)-pad);y=Math.max(0,Math.floor(y)-pad);
    const width=Math.min(w,Math.ceil(right)+pad)-x;
    const height=Math.min(h,Math.ceil(bottom)+pad)-y;
    if(width<=0||height<=0)return;
    for(const layer of [base,ink])g.drawImage(layer,x,y,width,height,x,y,width,height);
  }
  function compose(){
    g.drawImage(base,0,0);g.drawImage(ink,0,0);
  }
  function redraw(n=number){
    brush.clearRect(0,0,ink.width,ink.height);
    for(const line of marks[n]||[])paint(line);
    compose();
  }
  async function render(n){
    const page=await doc.getPage(n);
    const size=page.getViewport({scale:1});
    const scale=Math.min(2400/Math.max(size.width,size.height),3);
    const viewport=page.getViewport({scale});
    for(const c of [base,ink,surface]){
      c.width=Math.max(1,Math.round(viewport.width));c.height=Math.max(1,Math.round(viewport.height));
    }
    await page.render({canvasContext:base.getContext("2d"),viewport}).promise;
    page.cleanup();redraw(n);return size;
  }
  async function show(n){
    if(active)return;
    busy=true;ready=false;number=n;controls();
    try{
      await render(n);stage.scrollTo(0,0);ready=true;
      try{localStorage.setItem(key+":lastPage",String(n))}catch{}
      message(dirty?"Unsaved ink. Download before closing.":"Ink stays on this device. Choose Pan to scroll.");
    }catch{message("Could not render this page. Try another page or PDF.")}
    finally{
      field.value=notes[n]||"";
      noteInfo();
      busy=false;controls();
    }
  }
  $("pdfAnnotate").onclick=()=>{input.value="";input.click()};
  input.onchange=async()=>{
    file=input.files[0];if(!file)return;
    busy=true;ready=false;dirty=false;number=1;marks={};redo={};doc=null;bookmarks=new Set();
    notes={};notesRaw=null;noteDirty=false;notesAvailable=false;
    field.value="";$("pNoteBox").hidden=true;$("pNote").setAttribute("aria-expanded","false");
    $("pOnly").checked=pencil.checked;mode.value="Pen";mode.onchange();
    $("pZoom").value="100";$("pZoom").onchange();
    controls();view.showModal();message("Opening PDF on this device…");
    try{
      const pdf=await import("./pdf.min.mjs");
      pdf.GlobalWorkerOptions.workerSrc="./pdf.worker.min.mjs";
      let data=await file.arrayBuffer();
      key="kaiVisionPdfInk1:"+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).join("-");
      raw=localStorage.getItem(key);marks=JSON.parse(raw)??{};
      if(isImage(file)){
        const photo=await imageCanvas(file);
        const writer=pdfWriter();
        writer.addImage(photo,photo.width/2,photo.height/2);
        photo.width=photo.height=0;
        data=await writer.finish().arrayBuffer();
      }
      doc=await pdf.getDocument({data,isEvalSupported:false}).promise;
      try{bookmarks=readBookmarks()}catch{}
      let last=1;
      try{last=Number(localStorage.getItem(key+":lastPage"))}catch{}
      try{loadNotes()}catch{}
      await show(validPage(last)?last:1);
      if(!notesAvailable)message("Page notes unavailable. Existing notes have been left unchanged.");
    }catch{busy=false;controls();message("Cannot open this PDF. Check browser storage and choose an unlocked file.")}
  };
  const colors={Pen:"#213a90",Highlight:"#35ce91"};
  const currentTool=()=>mode.value==="Straight"?"Highlight":mode.value;
  mode.onchange=()=>{
    surface.style.touchAction=mode.value==="Pan"?"auto":"none";
    $("pColor").hidden=!colors[currentTool()];
    if(colors[currentTool()])$("pColor").value=colors[currentTool()];
  };
  $("pColor").oninput=e=>colors[currentTool()]=e.target.value;
  $("pZoom").onchange=e=>$("pSheet").style.width=$("pZoom").value+"%";
  $("pBack").onclick=()=>show(number-1);
  $("pNext").onclick=()=>show(number+1);
  $("pUndo").onclick=()=>{(redo[number]??=[]).push(strokes().pop());redraw();save()};
  $("pRedo").onclick=()=>{strokes().push(redo[number].pop());redraw();save()};
  surface.oncontextmenu=e=>e.preventDefault();
  function point(e,r=surface.getBoundingClientRect()){
    return [Math.round((e.clientX-r.left)/r.width*100000)/100000,Math.round((e.clientY-r.top)/r.height*100000)/100000];
  }
  pencilBridge(surface,()=>active?.pen);
  surface.onpointerdown=e=>{
    if(active&&e.pointerType==="pen"){
      if(active.pen)commitStroke();
      else{active=null;redraw()}
    }
    if(!ready||busy||active||mode.value==="Pan"||e.button!==0)return;
    if(e.pointerType==="pen")$("pOnly").checked=true;
    if($("pOnly").checked&&e.pointerType!=="pen")return;
    const tool=currentTool();
    active={straight:mode.value==="Straight",id:e.pointerId,pen:e.pointerType==="pen",line:{tool,color:$("pColor").value,width:+$("pSize").value*(tool==="Pen"?1:8),points:[point(e)]}};
    captureInk(surface,e.pointerId);
    paintPatch(active.line,active.line.points);
  };
  surface.onpointermove=e=>{
    if(active?.id!==e.pointerId)return;
    const line=active.line;
    const rect=surface.getBoundingClientRect(),start=line.points.length-1;
    if(active.straight){
      const [x]=point(e,rect),origin=line.points[0];
      line.points=[origin,[x,origin[1]]];
      // Repaint from saved vectors so reversing direction leaves no trailing mark.
      redraw();paintPatch(line,line.points);
      return;
    }
    function append(sample){
      const next=point(sample,rect),last=line.points.at(-1);
      if(last[0]!==next[0]||last[1]!==next[1])line.points.push(next);
    }
    for(const sample of e.getCoalescedEvents?.()||[])append(sample);
    append(e);
    if(line.points.length>start+1)paintPatch(line,line.points.slice(start));
  };
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=e=>{
    if(active?.id!==e.pointerId)return;
    if(e.type==="pointerup")surface.onpointermove(e);
    commitStroke();
  };
  function commitStroke(){
    const line=active.line;
    strokes().push(line);active=null;redo[number]=[];
    // Composite translucent marks once to remove overlaps at sample joins.
    if(line.tool==="Highlight")redraw();
    save();
  }
  $("pExport").onclick=async()=>{
    busy=true;controls();surface.style.visibility="hidden";
    const writer=pdfWriter();
    let result;
    try{
      for(let i=1;i<=doc.numPages;i++){
        message("Preparing page "+i+" of "+doc.numPages);
        const size=await render(i);
        writer.addImage(surface,size.width,size.height);
      }
      download(writer.finish(),".pdf",file.name.replace(/\.pdf$/i,"").slice(0,80)+" annotated");
      result="Image-based PDF prepared. Original file unchanged.";
    }catch{result="Export failed. Try a smaller PDF."}
    finally{await show(number);surface.style.visibility="";if(ready)message(result)}
  };
  view.oncancel=e=>{e.preventDefault();$("pClose").click()};
  $("pClose").onclick=()=>{
    if(busy||active)return;
    if((dirty||noteDirty)&&!confirm("Close without saving the latest "+(dirty&&noteDirty?"ink and notes":dirty?"ink":"notes")+"?"))return;
    if(!setSplit(false))return;
    search.close();view.close();doc?.destroy();doc=null;
    for(const c of [surface,base,ink])c.width=c.height=0;
    marks=redo=raw=file=null;notes={};field.value="";$("pNoteLabel").textContent="";input.value="";
  };
}

// Keep search separate from the persistent pen layer and exported PDF.
function pdfSearch($,state,show){
  const box=$("pFindBox"),query=$("pQuery"),list=$("pMatches"),layer=$("pHits");
  const status=text=>$("pFindStatus").textContent=text;
  let hits=[],current=-1,job=0,running=false,controller=null;
  const scans=new Map();
  const scanButton=$("pScan"),stop=$("pStop");
  function refresh(){
    const {busy,number,ready}=state();
    $("pSearch").disabled=busy||running;
    scanButton.disabled=busy||running;
    stop.hidden=!running;
    list.hidden=!hits.length;
    list.disabled=busy;
    for(const id of ["pPrevHit","pNextHit"])$(id).disabled=busy||!hits.length;
    layer.replaceChildren();
    if(!ready||busy)return;
    for(const [i,hit] of hits.entries()){
      if(hit.page!==number)continue;
      for(const rect of hit.rects){
        const el=document.createElement("i");
        if(i===current)el.className="current";
        Object.assign(el.style,rect);
        layer.append(el);
      }
    }
  }
  function reset(){
    controller?.abort();controller=null;
    scanButton.hidden=true;
    job++;running=false;hits=[];current=-1;
    list.replaceChildren();status("");refresh();
  }
  function toggle(open){
    box.hidden=!open;
    $("pFind").setAttribute("aria-expanded",String(open));
    if(open){query.focus();query.select()}
    else{reset();query.value="";$("pFind").focus()}
  }
  async function jump(i){
    if(!hits.length||state().busy||state().active)return;
    current=(i+hits.length)%hits.length;
    const hit=hits[current],token=job;
    list.selectedIndex=current;
    if(hit.page!==state().number||!state().ready)await show(hit.page);
    if(token!==job)return;
    refresh();
    const target=layer.querySelector(".current");
    if(target){
      const stage=$("pdfStage"),a=target.getBoundingClientRect(),b=stage.getBoundingClientRect();
      stage.scrollBy(a.left-b.left+(a.width-stage.clientWidth)/2,a.top-b.top+(a.height-stage.clientHeight)/2);
    }
  }
  $("pFind").onclick=()=>toggle(box.hidden);
  $("pEndFind").onclick=()=>toggle(false);
  query.oninput=reset;
  $("pPrevHit").onclick=()=>jump(current-1);
  $("pNextHit").onclick=()=>jump(current+1);
  list.onchange=()=>jump(list.selectedIndex);
  stop.onclick=()=>{reset();status("Search stopped.")};
  scanButton.onclick=()=>find(true,true);
  box.onsubmit=e=>{e.preventDefault();find(state().photo)};
  async function find(scan,more=false){
    const {doc,busy,active}=state();
    if(!doc||busy||active||running)return;
    if(hits.length&&!more)return jump(current+1);
    const term=query.value.trim().replace(/\s+/g," ");
    if(!term){status("Enter a word or phrase.");return}
    reset();
    controller=new AbortController();
    const {signal}=controller,token=job,results=[];
    let hasText=false,errors=0,pending=0,scanned=0,reader=null,failed=false;
    running=true;refresh();
    try{
      for(let n=1;n<=doc.numPages;n++){
        status("Searching page "+n+" of "+doc.numPages);
        try{
          let layout=scans.get(n);
          if(!layout){
            const page=await doc.getPage(n);
            if(signal.aborted)return;
            const content=await page.getTextContent();
            if(signal.aborted)return;
            if(content.items.some(item=>item.str?.trim())){
              layout={content,viewport:page.getViewport({scale:1})};
            }else{
              if(!scan||scanned>=MAX_SCAN_PAGES||failed){pending++;continue}
              status("Reading English on device · Page "+n+" of "+doc.numPages);
              try{
                reader??=await createLocalOCR(undefined,signal);
              }catch(err){failed=true;throw err}
              if(signal.aborted)return;
              layout=await scanPage(page,n,reader,signal);
              scanned++;
            }
          }
          if(layout.content.items.length)hasText=true;
          results.push(...pageMatches(layout.content,layout.viewport,n,term,500-results.length));
          if(results.length>=500)break;
        }catch{if(signal.aborted)return;errors++}
      }
    }finally{
      if(reader&&!signal.aborted)await reader.close().catch(()=>{});
    }
    if(token!==job)return;
    controller=null;
    scanButton.hidden=!pending&&!failed;
    scanButton.textContent=failed?"Retry OCR":scans.size?"Scan more pages":"Scan pages";
    running=false;hits=results;
    for(const [i,hit] of hits.entries())list.append(new Option((i+1)+" · Page "+hit.page,String(i)));
    const summary=hits.length===500?"First 500 matches":hits.length?hits.length+(hits.length===1?" match":" matches"):
      hasText?"No matches.":scans.size?"No English text detected.":"No searchable text.";
    status((failed?"English reader unavailable. Reopen online to prepare offline files.":summary)+
      (pending&&!failed?" · "+pending+" unscanned · English OCR on device":"")+(errors?" · "+errors+" pages unavailable":""));
    refresh();
    if(hits.length)await jump(0);
  };
  async function scanPage(page,n,reader,signal){
    signal.throwIfAborted();
    const canvas=await pdfCanvas(page);
    try{
      signal.throwIfAborted();
      const {tsv}=await reader.recognize(canvas,true);
      signal.throwIfAborted();
      const layout=scanLayout(tsv,canvas.width,canvas.height);
      scans.set(n,layout);
      return layout;
    }finally{canvas.width=canvas.height=0}
  }
  async function pageText(n,signal,onScan){
    // Stop a pending search so its first result cannot change the source page.
    if(running)reset();
    let layout=scans.get(n);
    if(!layout){
      const page=await state().doc.getPage(n);
      signal.throwIfAborted();
      const {items}=await page.getTextContent();
      signal.throwIfAborted();
      const text=items.map(item=>(item.str||"")+(item.hasEOL?"\n":"")).join("").trim();
      if(text)return {text,ocr:false};
      onScan();
      const reader=await createLocalOCR(undefined,signal);
      try{
        layout=await scanPage(page,n,reader,signal);
      }finally{if(!signal.aborted)await reader.close().catch(()=>{})}
    }
    return {text:layout.content.items.map(item=>item.str).join(" "),ocr:true};
  }
  return {refresh,pageText,close(){if(!box.hidden)toggle(false);scans.clear()}};
}

function pageMatches({items,styles},viewport,page,term,limit){
  const spans=[],out=[];
  let text="";
  for(const item of items){
    if(typeof item.str!=="string")continue;
    const start=text.length;
    text+=item.str.replace(/\s/g," ");
    if(item.str)spans.push({item,start,end:text.length});
    if(item.hasEOL)text+=" ";
  }
  const pattern=term.split(" ").map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(" +");
  const measure=document.createElement("canvas").getContext("2d");
  let cursor=0;
  for(const match of text.matchAll(new RegExp(pattern,"giu"))){
    const from=match.index,to=from+match[0].length,rects=[];
    while(cursor<spans.length&&spans[cursor].end<=from)cursor++;
    for(let k=cursor;k<spans.length&&spans[k].start<to;k++){
      const {item,start,end}=spans[k];
      if(!item.str.trim())continue;
      const style=styles[item.fontName]||{};
      const [a,b,c,d,x,y]=viewport.transform;
      const [u,v,r,s,px,py]=item.transform;
      const theta=Math.atan2(b*u+d*v,a*u+c*v)+(style.vertical?Math.PI/2:0);
      const height=Math.hypot(a*r+c*s,b*r+d*s);
      measure.font="100px "+(style.fontFamily||"sans-serif");
      const total=measure.measureText(item.str).width||1;
      const frac=i=>measure.measureText(item.str.slice(0,i)).width/total;
      let left=frac(Math.max(0,from-start)),right=frac(Math.min(end,to)-start);
      if(item.dir==="rtl")[left,right]=[1-right,1-left];
      const width=(style.vertical?item.height:item.width)*viewport.scale;
      const ascent=height*(style.ascent||.85);
      const X=a*px+c*py+x+Math.cos(theta)*width*left+Math.sin(theta)*ascent;
      const Y=b*px+d*py+y+Math.sin(theta)*width*left-Math.cos(theta)*ascent;
      rects.push({left:100*X/viewport.width+"%",top:100*Y/viewport.height+"%",
        width:100*width*(right-left)/viewport.width+"%",height:110*height/viewport.height+"%",transform:"rotate("+theta+"rad)"});
    }
    if(rects.length)out.push({page,rects});
    if(out.length>=limit)break;
  }
  return out;
}
