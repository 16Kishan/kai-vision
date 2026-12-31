import {sheet,pagePDF} from "./pad-export.mjs";
import {cloudRequest} from "./sync-client.mjs";
import {parseSync,digest,snapshotFits} from "./sync.mjs";
import {validatePad} from "./pad-data.mjs";
import {index as buildIndex,summarize,deck} from "./engine.mjs";
import {createLocalOCR} from "./ocr.mjs";

export function notepad(main,publish){
const host=document.createElement("div");
main.replaceChildren(host);
const root=host.attachShadow({mode:"open"});
root.innerHTML=`<style>
:host{display:block;color:var(--ink);font:15px/1.5 system-ui}
*{box-sizing:border-box}
header,nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
header{padding-bottom:20px;border-bottom:1px solid var(--hair);margin-bottom:20px}
strong{font:36px Georgia,serif;margin-right:auto}
button,input,select,textarea{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--hair);border-radius:7px;padding:9px 12px;max-width:100%}
button,select{cursor:pointer}
button:hover,.on{background:var(--ink);color:var(--panel)}
button:disabled{opacity:.55;cursor:default}
main{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(220px,1fr);gap:24px}
article,aside{min-width:0}
section{padding:18px;border:1px solid var(--hair);border-radius:12px;margin-bottom:12px}
h2{font:24px Georgia,serif;margin:16px 0 8px}
section h2{margin-top:0}
#subject{display:block;width:100%;font:30px Georgia,serif;border:0;padding:8px 0;margin-bottom:12px;background:transparent}
small,label{font-size:13px;color:var(--sub)}
canvas{width:100%;height:auto;touch-action:none;background:radial-gradient(#d7d9de 1px,transparent 1px) 0 0/20px 20px white;display:block;margin:12px 0;border:1px solid #ddd;border-radius:8px;cursor:crosshair}
input[type=color]{width:40px;height:40px;padding:4px}
textarea{display:block;width:100%;font-size:16px;line-height:1.75;margin:10px 0;resize:vertical}
p,h2{overflow-wrap:anywhere}
dialog{width:min(92%,480px);border:1px solid var(--hair);border-radius:14px;background:var(--panel);padding:24px;color:inherit}
dialog::backdrop{background:#0008}
#total{white-space:pre-line} #lectures button{display:block;width:100%;text-align:left;margin:12px 0;white-space:pre-line;overflow-wrap:anywhere} #stats{white-space:pre-line}
@media(max-width:980px){main{display:block}article{margin-bottom:18px}}
#wideView{width:100%;max-width:none;height:100dvh;max-height:none;margin:0;padding:12px clamp(10px,2vw,32px);border:0;border-radius:0;overscroll-behavior:contain;background:var(--bg)}
#wideView main{display:block}
#wideView aside,#wideView strong,#wideView #report,#wideView article>small:first-child{display:none}
#wideView #subject{font-size:22px;margin:0}
#wideView header{padding-bottom:10px;margin-bottom:0}
#wideView nav{position:sticky;top:-12px;z-index:1;background:var(--bg)}
#wideView #viewport{max-height:calc(100dvh - 195px)}
#pages{max-width:min(100%,240px)}
#viewport{overflow:auto;margin:12px 0;max-height:75dvh;border:1px solid var(--hair);border-radius:8px;background:white}
canvas{margin:0;border:0;border-radius:0;background-size:2.5% 4.16666667%;background-position:-1.25% -2.083333%;background-color:white}
canvas[data-paper=plain]{background:white}
canvas[data-paper=ruled],canvas[data-paper=grid]{background:white linear-gradient(to bottom,#d6dbe3 1px,transparent 1px) 0 0/100% 4.16666667%}
canvas[data-paper=grid]{background-image:linear-gradient(to bottom,#d6dbe3 1px,transparent 1px),linear-gradient(to right,#d6dbe3 1px,transparent 1px);background-size:2.5% 4.16666667%}
nav{gap:5px;padding:7px 0;border-block:1px solid var(--hair)}
nav button,nav select{font-size:14px;padding:8px 10px}
#save{font-weight:600}
#statusLine{display:block;overflow-wrap:anywhere}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:10px}
#wideView .actions{margin-bottom:4px}
#wideView #viewport{margin-top:5px}
@media(max-width:650px){
strong{font-size:26px}
header{margin-bottom:10px;padding-bottom:10px}
nav{flex-wrap:nowrap;overflow-x:auto;white-space:nowrap}
nav>*{flex:none}
button,select{font-size:14px;padding:9px}
#wideView #viewport{max-height:65dvh}
}
</style>
<dialog id=wideView aria-label="Wide writing mode"></dialog>
<div id=editor>
<header><strong>Notepad</strong><button id=wide>Wide screen</button><button id=save class=on>Save</button><button id=pdf>Save PDF</button><button id=report>Progress report</button></header>
<div class=actions><select id=pages aria-label="Notepad pages"></select><button id=add>＋ New page</button>
<select id=more aria-label="Page actions"><option value="">Page options</option><option value=copy>Duplicate page</option><option value=png>Save ink as PNG</option><option value=clear>Clear ink</option><option value=remove>Delete page</option><option value=restore>Import notebook</option></select>
<input type=file id=importFile accept=".json" hidden><small id=statusLine role=status></small></div>
<main><article><small>Lecture title</small><input maxlength=250 id=subject aria-label=Title placeholder=Untitled>
<nav aria-label="Writing tools"><button id=pen class=on>Pen</button><button id=marker>Highlight</button><button id=erase>Eraser</button><button id=pan>Pan</button>
<input type=color id=ink value="#202126" aria-label="Ink color">
<select id=weight aria-label="Stroke width"><option value=2>Fine</option><option value=5 selected>Medium</option><option value=9>Bold</option></select>
<button id=undo>↶ Undo</button><button id=redo>↷ Redo</button>
<select id=paper aria-label="Paper style"><option value=dots>Dotted</option><option value=ruled>Ruled</option><option value=grid>Grid</option><option value=plain>Plain</option></select>
<select id=zoom aria-label="Zoom"><option value=100>Fit width</option><option value=125>125%</option><option value=150>150%</option><option value=200>200%</option><option value=300>300%</option></select>
<label><input type=checkbox id=pencil> Pen only</label></nav>
<div id=viewport><canvas width=1600 height=960 aria-label="Writing surface" id=pad></canvas></div>
<button id=scan>Read ink</button> <small role=status id=scanStatus></small><h2>Key points</h2><small>Type one fact per line. Use “Term = definition” for quizzes. Read ink works best with printed English. Check the text before studying.</small>
<textarea maxlength=60000 rows=6 id=notes aria-label="Key points"></textarea><button id=publish>Add text to Library</button></article>
<aside><section id=review><h2>Quick recap</h2><div id=summary></div><button class=on id=start>Start quiz →</button></section>
<section><h2>Page progress</h2><p id=stats></p><button id=retry hidden>Practice missed terms</button><br><small>Review terms you missed or skipped on your latest attempt.</small></section>
<section hidden id=cloudPanel><h2>Notebook sync</h2><small>Sign in from Profile on each device. Includes all pages, ink and scores up to 1.5 MB.</small><p role=status id=cloudStatus></p><button id=toggleCloud></button> <button hidden id=now>Sync now</button></section>
<section><h2>Local notebook</h2><p>Saved in this browser. Keep a copy of your notes and scores.</p><button id=backup>Export notebook ↓</button></section></aside></main></div>
<dialog id=progress aria-label="Lecture progress">
<h2>Lecture progress</h2><p id=total></p>
<small>Accuracy excludes skips. Select a lecture to review its notes.</small>
<div id=lectures></div><form method=dialog><button>Close report</button></form></dialog>
<dialog aria-label="Notepad quiz" id=quiz><small id=count></small><h2 id=promptText></h2><form id=form><input required aria-label="Your answer" id=answer placeholder="Enter the term"><p><button class=on>Check</button> <button type=button id=skip>Skip</button></p></form><p id=result></p><button id=forward>Continue →</button> <button type=button id=closeQuiz>Close</button></dialog>
`;

const $=id=>root.getElementById(id), blank=()=>({title:'Untitled',text:'',lines:[],log:[]})
const key="kaiVisionNotepad1";
let db={i:0,list:[blank()]}, raw;
try{
  raw=localStorage.getItem(key);
  if(raw!==null){db=JSON.parse(raw);validatePad(db)}
  if(!db.list[db.i]||!db.list.every(p=>typeof p.title==="string"&&typeof p.text==="string"&&Array.isArray(p.lines)&&Array.isArray(p.log)))throw Error();
}catch{
  host.textContent="Notepad storage unavailable. Existing data has been left unchanged.";
  return;
}
let cleared=null,page,stack=[],active=null,mode='pen',cards,index,record
function save(){try{if(localStorage.getItem(key)!==raw)throw Error();const value=JSON.stringify(db);localStorage.setItem(key,value);raw=value;unsaved=false;schedule();$('statusLine').textContent='Saved locally · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})}catch{unsaved=true;$('statusLine').textContent='Unsaved · export before leaving. Storage full or another tab changed.'}}
function menu(){$('pages').replaceChildren(...db.list.map((p,i)=>new Option(p.title||'Untitled',i)));$('pages').value=db.i}
function openPage(i){finish();$('scanStatus').textContent='';db.i=i;page=db.list[i];cleared=null;stack=[];c.dataset.paper=$('paper').value=page.paper||'dots';viewport.scrollTo(0,0);menu();$('subject').value=page.title;$('notes').value=page.text;draw();update();save()}
$('pages').onchange=e=>openPage(+e.target.value)
$('add').onclick=()=>{db.list.push(blank());openPage(db.list.length-1);$('subject').select()}
$('subject').oninput=e=>{page.title=e.target.value;menu();save()}
$('notes').oninput=e=>{page.text=e.target.value;update();save()}
const c=$('pad'),ctx=c.getContext('2d')
function segment(l,a,b){ctx.globalCompositeOperation=l.erase?'destination-out':l.marker?'destination-over':'source-over';ctx.strokeStyle=l.color;ctx.lineWidth=l.erase?8*(l.width||5):l.marker?6*l.width:(l.width||5)*(.4+1.2*b[2]);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(b[0]+.01,b[1]);ctx.stroke()}
function draw(){ctx.clearRect(0,0,c.width,c.height);for(let l of page.lines)l.points.forEach((b,i)=>segment(l,l.points[i-1]||b,b))}
let drag=null;
for(const id of ['pen','marker','erase','pan'])$(id).onclick=()=>{
  $(mode).className='';mode=id;$(mode).className='on';
  c.style.cursor=id==='pan'?'grab':'crosshair';
};
function point(e){if(active!==e.pointerId)return;let r=c.getBoundingClientRect(),b=[(e.clientX-r.left)*1600/r.width,(e.clientY-r.top)*960/r.height,e.pressure||.5],l=page.lines.at(-1);segment(l,l.points.at(-1)||b,b);l.points.push(b.map(x=>Math.round(x*100)/100))}
c.onpointerdown=e=>{
  if(drag)return;
  if(mode==='pan'&&active===null){
    drag={id:e.pointerId,x:e.clientX+viewport.scrollLeft,y:e.clientY+viewport.scrollTop};
    c.setPointerCapture(e.pointerId);return;
  }
  if(active!==null||($('pencil').checked&&e.pointerType!=='pen'))return;active=e.pointerId;c.setPointerCapture(active);cleared=null;stack=[];page.lines.push({erase:mode==='erase',color:mode==='marker'?'#bdebd9':$('ink').value,marker:mode==='marker',width:Number($('weight').value),points:[]});point(e)}
c.onpointermove=e=>{
  if(drag?.id===e.pointerId){viewport.scrollTo(drag.x-e.clientX,drag.y-e.clientY);return}
  const events=e.getCoalescedEvents?.();
  if(events?.length)events.forEach(point);else point(e)
};
function finish(){drag=null;if(active!==null){active=null;save()}}
c.onlostpointercapture=c.onpointerup=c.onpointercancel=e=>{
  if(active===e.pointerId||drag?.id===e.pointerId)finish();
};
function move(a,b){if(a.length&&active===null){b.push(a.pop());draw();save()}}
$('undo').onclick=()=>{if(cleared){page.lines=cleared;cleared=null;draw();save()}else move(page.lines,stack)};$('redo').onclick=()=>move(stack,page.lines)
function update(){
$('publish').disabled=!page.text.trim();
let lines=page.text.split('\n').map(x=>x.trim()).filter(Boolean)
const rows=buildIndex([page.text]);
const summary=summarize(rows,4).map(r=>r.text);
cards=lines.map(x=>x.match(/^(.+?)\s*=\s*(.+)$/)).filter(Boolean)
if(!cards.length)cards=deck(rows).slice(0,15).map(r=>[null,r.term,r.question]);
$('summary').replaceChildren(...(summary.length?summary:lines.length?lines.slice(0,3):['Add key points below the writing pad.']).map(x=>{let p=document.createElement('p');p.textContent=x;return p}))
$('start').disabled=!cards.length;$('start').textContent=cards.length?'Start quiz · '+cards.length+' →':'Add a term to begin'
const last=new Map(page.log.map(x=>[x.term,x.ok]));
const missed=cards.filter(x=>last.get(x[1])===false);
$('stats').textContent=score(page.log)+'\n\nReview · '+(missed.map(x=>x[1]).join(', ')||'—');
$('retry').hidden=!missed.length;
$('retry').onclick=()=>begin(missed);
$('start').onclick=()=>begin(cards);
}
function score(log){
  const skipped=log.filter(x=>x.skip).length;
  const answered=log.length-skipped;
  const correct=log.filter(x=>x.ok).length;
  const rate=answered?Math.round(100*correct/answered)+'% accuracy':'No answers yet';
  return rate+'\n'+answered+' answered · '+correct+' correct · '+(answered-correct)+' incorrect · '+skipped+' skipped';
}
$('report').onclick=()=>{
  $('total').textContent='All lectures · '+score(db.list.flatMap(p=>p.log));
  $('lectures').replaceChildren(...db.list.map((p,i)=>{
    const row=document.createElement('button');
    row.textContent=(i+1)+'. '+(p.title||'Untitled')+'\n'+score(p.log);
    row.onclick=()=>{$('progress').close();openPage(i)};
    return row;
  }));
  $('progress').showModal();
};
let round;
function begin(selection){
  round=selection.slice();
  index=0;record=0;
  $('quiz').showModal();ask();
}
function ask(){$('count').textContent='RECALL　'+(index+1)+' / '+round.length;$('promptText').textContent=round[index][2];$('form').hidden=false;$('answer').value='';$('answer').focus();$('forward').hidden=true;$('result').textContent=''}
function check(skip){if($('form').hidden)return;let term=round[index][1],ok=!skip&&term.toLowerCase()===$('answer').value.trim().toLowerCase();record+=+ok;page.log.push({term,ok,skip,time:Date.now()});save();update();$('form').hidden=true;$('result').textContent=(ok?'Correct! ':skip?'Skipped. ':'Answer · ')+term;$('forward').hidden=false;$('forward').textContent=index+1===round.length?'Finish · '+record+'/'+round.length:'Continue →'}
$('form').onsubmit=e=>{e.preventDefault();check(false)};$('skip').onclick=()=>check(true);$('forward').onclick=()=>++index<round.length?ask():$('quiz').close()
$('backup').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='KAI-Notepad.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
$('closeQuiz').onclick=()=>$('quiz').close();
$('publish').onclick=()=>{exitWide();publish(page.title,page.text)};
$('scan').onclick=async()=>{
  if(!page.lines.length){$('scanStatus').textContent="Write on the pad first.";return}
  const original=page;
  const image=document.createElement("canvas");
  image.width=c.width;image.height=c.height;
  const brush=image.getContext("2d");
  brush.fillStyle="white";brush.fillRect(0,0,c.width,c.height);brush.drawImage(c,0,0);
  $('scan').disabled=true;
  $('scanStatus').textContent="Reading ink…";
  let worker;
  try{
    worker=await createLocalOCR(()=>{});
    const text=await worker.recognize(image);
    if(!host.isConnected||page!==original)return;
    if(!text)throw Error();
    const next=[page.text,text].filter(Boolean).join("\n");
    if(next.length>60000){$('scanStatus').textContent="Page full. Start another page.";return}
    page.text=$('notes').value=next;
    update();save();
    $('scanStatus').textContent="Check the extracted text below.";
  }catch{if(page===original)$('scanStatus').textContent="Could not read ink reliably. Type key points below."}
  finally{$('scan').disabled=false;await worker?.close()}
};
const cloudKey="kaiPadCloud1";
const consent=()=>localStorage.getItem(cloudKey);
let timer,busy=false,again=false,unsaved=false;
function schedule(){
  if(!consent()||!document.documentElement.dataset.padCloud)return;
  clearTimeout(timer);
  timer=setTimeout(()=>syncPad(),1500);
}
function controls(){
  $('toggleCloud').textContent=consent()?'Turn off Notepad sync':'Enable Notepad sync';
  $('now').hidden=!consent();
}
async function syncPad(manual=false){
  if(busy){again=true;return}
  const token=consent();
  if(!token&&!manual)return;
  busy=true;
  const status=$('cloudStatus');
  status.textContent='Checking notebook…';
  const start=raw;
  const unchanged=()=>start===raw&&start===localStorage.getItem(key)&&token===consent()&&!unsaved&&active===null;
  try{
    const base=parseSync(token);
    const owner=base?.owner||(await cloudRequest('auth/get-session'))?.user?.id;
    if(!owner){status.textContent='Sign in from Profile first.';return}
    if(!base&&!confirm('Sync all Notepad pages, ink and quiz history with your signed-in account on this device?')){status.textContent='Sync off.';return}
    const local=validatePad(JSON.parse(start));
    const hash=await digest(local);
    const meta=await cloudRequest('notepad','GET',undefined,undefined,owner);
    if(!unchanged()){status.textContent='Notes changed. Check sync again.';return}
    if(!meta&&base){status.textContent='Cloud copy missing. Turn sync off and enable again to recreate it.';return}
    let revision=meta?.revision;
    let agreed=hash;
    if(meta&&revision!==base?.revision){
      const row=await cloudRequest('notepad?download','GET',undefined,revision,owner);
      const remote=validatePad(row.payload);
      agreed=await digest(remote);
      if(!unchanged()||!host.isConnected||$('quiz').open||$('progress').open){
        status.textContent='Cloud update available. Check again after editing.';return
      }
      if(hash!==agreed){
        const empty=local.list.length===1&&hash===await digest({list:[blank()]});
        const conflict=base?base.digest!==hash:!empty;
        let list=remote.list;
        if(conflict){
          if(!manual||!confirm('Both notebooks contain changes. Keep both sets of pages and sync them? Different versions will appear as separate pages.')){
            status.textContent='Both copies changed. Use Sync now to keep both.';return
          }
          const seen=new Set(local.list.map(p=>JSON.stringify(p)));
          list=local.list.concat(remote.list.filter(p=>!seen.has(JSON.stringify(p))));
        }
        if(!unchanged())return;
        const next={i:Math.min(db.i,list.length-1),list};
        const value=JSON.stringify(next);
        localStorage.setItem(key,value);
        raw=value;db=next;openPage(next.i);
        if(conflict)again=true;
      }
    }else if(!meta||hash!==base.digest){
      if(!snapshotFits(local)){status.textContent='Notebook exceeds 1.5 MB. Export a local copy.';return}
      const result=await cloudRequest('notepad','PUT',local,revision||'new',owner);
      revision=result.revision;
    }
    if(consent()!==token)return;
    localStorage.setItem(cloudKey,JSON.stringify({owner,revision,digest:agreed}));
    if(start!==raw)again=true;
    status.textContent=again?'Checking changes…':'Notebook synced';
  }catch(e){
    status.textContent=[401,403].includes(e.status)?'Sign in with the original account in Profile.':
      e.status===409?'Cloud changed. Use Sync now to compare copies.':'Sync paused. Check connection and storage, then retry.';
  }finally{
    busy=false;controls();
    if(again){again=false;schedule()}
  }
}
if(document.documentElement.dataset.padCloud){
  $('cloudPanel').hidden=false;
  controls();
  $('toggleCloud').onclick=()=>{
    if(!consent())return syncPad(true);
    localStorage.removeItem(cloudKey);clearTimeout(timer);controls();
    $('cloudStatus').textContent='Off on this device. Cloud copy retained.';
  };
  $('now').onclick=()=>syncPad(true);
  const observe=new MutationObserver(()=>{
    if(!host.isConnected){observe.disconnect();window.removeEventListener('online',schedule);window.removeEventListener('focus',schedule)}
  });
  observe.observe(main,{childList:true});
  window.addEventListener('online',schedule);
  window.addEventListener('focus',schedule);
}
const editor=$('editor'),wide=$('wideView'),viewport=$('viewport');
function exitWide(){
  if(wide.open)wide.close();
  if(editor.parentNode===wide)wide.after(editor);
  $('wide').textContent='Wide screen';
}
wide.oncancel=e=>{e.preventDefault();exitWide()};
$('wide').onclick=()=>{
  if(wide.open)return exitWide();
  wide.append(editor);
  $('wide').textContent='Exit wide screen';
  wide.showModal();
};
$('save').onclick=()=>{
  finish();
  save();
  if(!unsaved&&consent()&&$('cloudPanel').hidden===false){clearTimeout(timer);syncPad()}
};
host.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();$('save').click()}
  if(k==='z'&&!['TEXTAREA','INPUT'].includes(e.composedPath()[0].tagName)){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click();
  }
});
$('paper').onchange=()=>{c.dataset.paper=page.paper=$('paper').value;save()};
$('zoom').onchange=()=>{c.style.width=$('zoom').value+'%'};
function download(blob,ext){
  if(!blob)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(page.title.trim()||'Lecture').slice(0,100)+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$('pdf').onclick=()=>download(pagePDF(page,c),'.pdf');
$('more').onchange=e=>{
  const action=e.target.value;e.target.value='';
  if(active!==null)return;
  if(action==='png')sheet(page,c).toBlob(blob=>download(blob,'.png'));
  if(action==='copy'){
    const copy=structuredClone(page);
    copy.title=copy.title.slice(0,242)+' (copy)';copy.log=[];
    db.list.splice(db.i+1,0,copy);openPage(db.i+1);
  }
  if(action==='clear'&&page.lines.length&&confirm('Clear all ink on this page? Undo restores the ink before drawing again or changing pages.')){
    cleared=page.lines;stack=[];page.lines=[];draw();save();
  }
  if(action==='remove'&&confirm('Delete this page, its ink and scores from this notebook and synced copies?')){
    db.list.splice(db.i,1);if(!db.list.length)db.list.push(blank());openPage(Math.min(db.i,db.list.length-1));
  }
  if(action==='restore')$('importFile').click();
};
$('importFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>10000000)throw Error();
    const {list}=validatePad(JSON.parse(await file.text()));
    if(!host.isConnected||!confirm('Append '+list.length+' pages to this notebook? Enabled sync will include them.'))return;
    const i=db.list.length;db.list=db.list.concat(list);openPage(i);
  }catch{$('statusLine').textContent='Import failed. Choose a valid notebook JSON under 10 MB.'}
};
openPage(db.i)
}
