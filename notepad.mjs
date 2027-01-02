import {pdfInk} from "./pdf-ink.mjs";
import {sheet,pagePDF,pdfWriter} from "./pad-export.mjs";
import {cloudRequest} from "./sync-client.mjs";
import {parseSync,digest,snapshotFits} from "./sync.mjs";
import {inkWindow,rulerEnd,strokeHit,visibleRuns,shiftInk,validatePad,geometry,enclosed,smoothInk,tidyShape,captureInk,pencilBridge,rejectTouch,penSample} from "./pad-data.mjs";
import {lectureReview} from "./engine.mjs";
import {createLocalOCR,prepareInk,readingStrokes,moveWordRanges,wordPreview} from "./ocr.mjs";

export function notepad(main,publish,requestedPage){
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
#total{white-space:pre-line} #lectures button{display:block;width:100%;text-align:left;margin:12px 0;white-space:pre-line;overflow-wrap:anywhere} #stats,#roundStats{white-space:pre-line}
#roundReport{border-top:1px solid var(--hair);margin:16px 0}
#practiceHint{display:block;margin-top:8px}
@media(max-width:980px){main{display:block}article{margin-bottom:18px}}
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
@media(max-width:650px){
strong{font-size:26px}
header{margin-bottom:10px;padding-bottom:10px}
nav{flex-wrap:nowrap;overflow-x:auto;white-space:nowrap}
nav>*{flex:none}
button,select{font-size:14px;padding:9px}
}
#wideView{inset:0;width:100%;max-width:none;height:100dvh;max-height:none;margin:0;padding:0;border:0;border-radius:0;overflow:hidden;background:white;overscroll-behavior:none}
#wideView main{display:block}
#wideView header,#wideView .actions,#wideView aside,#wideView article>:not(nav):not(#viewport):not(#extras):not(#noticePad):not(#selection){display:none}
#wideView #viewport{position:absolute;inset:0;max-height:none;margin:0;border:0;border-radius:0;scrollbar-width:none;overscroll-behavior:none}
#wideView #viewport::-webkit-scrollbar{display:none}
#wideView canvas{width:calc(max(100%, 166.667dvh) * var(--scale,1))}
nav svg,#tools,#leave,#extras,#noticePad{display:none}
#wideView nav,#wideView #extras,#wideView #noticePad{position:absolute;z-index:1;left:50%;transform:translateX(-50%);background:var(--panel);color:var(--ink);border:1px solid var(--hair);box-shadow:0 3px 18px #0002;border-radius:16px;padding:5px;gap:2px;max-width:calc(100% - 12px);width:max-content}
#wideView nav{top:max(12px,env(safe-area-inset-top));flex-wrap:nowrap;overflow:auto;scrollbar-width:none}
#wideView nav button{display:grid;place-items:center;flex:none;width:clamp(31px,11vw,44px);height:42px;padding:0;border:0;border-radius:11px;font-size:0}
#wideView nav svg{display:block;width:21px;height:21px}
#wideView nav button:not(.on):hover{background:var(--hair);color:var(--ink)}
#wideView #extras:not([hidden]){display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;top:calc(max(12px,env(safe-area-inset-top)) + 62px);padding:10px}
#wideView #noticePad:not([hidden]){display:block;bottom:24px;padding:8px 16px;font-size:14px}
#wideView.bottom nav{top:auto;bottom:max(12px,env(safe-area-inset-bottom))}
#wideView.bottom #extras:not([hidden]){top:auto;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 62px)}
#wideView.bottom #noticePad:not([hidden]){top:24px;bottom:auto}
#editor,#wideView,nav,nav *,#viewport,canvas,header,.actions,button,label,small{
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
}
#editor input[type=text],#editor #subject,#editor textarea,#inkPhoto,#summary,#stats{
  -webkit-user-select:text;user-select:text;-webkit-touch-callout:default;
}
#inkPhoto{display:block;max-width:100%;max-height:36vh;margin:12px auto;object-fit:contain}
#preview.wordFocus :is(#inkPhoto,#readerHint){display:none}
#preview #wordPhoto:not([hidden]){display:block;margin:6px auto;width:100%;height:min(12dvh,96px);object-fit:contain;background:white;border-radius:6px}
#readerHint{font-size:14px;margin:10px 0}
#savedPages{width:min(94vw,680px);padding:clamp(12px,3vw,24px)}
#savedPages h2{margin:0 auto 0 0}
#pageQuery{flex:1;min-width:140px;font-size:16px}
#pageResults{max-height:50dvh;overflow:auto;margin:8px 0 16px}
#pageResults button{display:flex;width:100%;align-items:center;text-align:left;gap:14px;padding:14px 6px;border:0;border-top:1px solid var(--hair);border-radius:0;overflow-wrap:anywhere}
#pageResults button:hover,#pageResults button[aria-current]{background:color-mix(in srgb,var(--ink) 6%,var(--panel));color:var(--ink)}
#pageResults b{display:block;font:21px Georgia,serif;margin:4px 0}
#pageResults canvas{width:25%;flex:none;border:1px solid #ddd;border-radius:5px;background:white;pointer-events:none;touch-action:auto}
#pageCount{margin-right:auto;flex:1}
#folderButton{font-size:14px;overflow-wrap:anywhere;text-align:left}
#folderForm input{display:block;width:100%;font-size:16px;margin:4px 0 14px}
#folderForm h2{margin-top:0}
#folderFilters select{min-width:0;flex:1 1 125px;font-size:14px}
#pageResults button>span{min-width:0}
#pageResults{max-height:42dvh}
#lectureView{width:min(94%,860px);max-height:94dvh;padding:clamp(14px,3vw,32px);overflow-wrap:anywhere}
#lectureView h2{margin:16px 0 8px}
#lectureView textarea{width:100%;height:48dvh;font-size:17px;line-height:1.7;padding:16px;user-select:text;-webkit-user-select:text}
#lectureView input{width:100%;font:24px Georgia,serif;margin:12px 0}
#lectureView li{margin-bottom:10px}
#lectureView details{padding:10px 0;border-top:1px solid var(--hair)}
#lectureView summary{cursor:pointer;font-weight:600}
#lectureView footer{margin:12px 0;display:flex;gap:10px;flex-wrap:wrap}
#advanced,#selection:not([hidden]){display:flex;gap:7px;flex-wrap:wrap;align-items:center}
#advanced label{display:flex;align-items:center;gap:5px;font-size:14px}
#advanced input[type=color]{padding:2px;width:32px;height:30px}
#wideView #extras{max-height:55dvh;overflow:auto}
#wideView #selection:not([hidden]){position:absolute;z-index:3;top:22%;left:50%;transform:translate(-50%,-50%);background:var(--panel);color:var(--ink);border:1px solid var(--hair);border-radius:12px;padding:10px;width:max-content;max-width:95%}
#wideView #selection[hidden]{display:none}
#sheetList{max-height:40dvh;overflow:auto;margin:14px 0}
#sheetList label{display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--hair);padding:10px 0;overflow-wrap:anywhere;cursor:pointer}
#sheetList input{flex:none;width:18px;height:18px;accent-color:var(--ink)}
#quickInk{display:none}
#splitQuick:empty{display:none}
#splitQuick #quickInk{display:inline-flex;font-size:14px}
#inkReview{width:min(94%,620px);max-height:88dvh;overflow:auto}
#inkReview #preview{margin:10px 0;padding:12px}
#inkReview textarea{display:block;width:100%;font-size:17px;user-select:text;-webkit-user-select:text}
#selectedPhoto:not([hidden]){display:block;max-width:100%;max-height:36dvh;margin:14px auto}
#inkReview #inkPhoto{max-height:22dvh}
#inkReview #preview:not([hidden]){display:block}
#inkReview #preview button:not([hidden]){display:inline-block;font-size:15px;padding:10px;margin:4px 0}
#inkReview #useScan{background:var(--ink);color:var(--panel)}
#inkReview #scanStatus{display:block;margin-bottom:10px}
#inkKit,#swatches,#textTools{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#inkKit{margin-bottom:6px}
#inkKit label{display:flex;align-items:center;gap:5px}
#swatches button{width:31px;height:31px;padding:0;border-radius:50%;border:2px solid var(--panel);box-shadow:0 0 0 1px var(--hair)}
#swatches button[aria-pressed=true]{box-shadow:0 0 0 2px var(--ink)}
#advanced,#selection,#textTools{font-size:14px}
#advanced button,#selection button,#textTools button,#advanced select{padding:7px 9px}
#selection:not([hidden]){background:var(--panel);border:1px solid var(--hair);border-radius:10px;padding:6px;margin:6px 0}
#selection #selectedCount{font-size:13px}
#wideView #selection:not([hidden]){top:auto;bottom:12px;transform:translateX(-50%);margin:0;max-height:30dvh;overflow:auto}
#wideView.bottom #selection:not([hidden]){bottom:auto;top:12px}
#wideView #advanced{max-width:100%}
#wideView #advanced label{white-space:normal}
#wideView #inkKit{flex-basis:100%;justify-content:center}
#wideView #extras{width:min(730px,95%)}
#splitNotes #textTools{padding-inline:8px}
#textGrip{touch-action:none;cursor:grab}
#clearInk{color:var(--ink)}
#clearInk:hover{color:var(--panel)}
#pagePosition{font-variant-numeric:tabular-nums;white-space:nowrap}
#viewport{position:relative}
#viewport #sharpInk[hidden]{display:none}
#viewport #sharpInk{position:absolute;background:transparent;pointer-events:none;max-width:none;border:0;border-radius:0;margin:0}
#sizeRail{display:flex;gap:7px;align-items:center;flex:none;white-space:nowrap;padding:0 5px;font-size:13px}
#sizeRail[hidden]{display:none}
#sizeRail input[type=range]{width:110px;min-height:36px;padding:0;margin:0;accent-color:var(--ink);touch-action:none}
#sizeRail output{font-size:13px;font-variant-numeric:tabular-nums;min-width:32px}
#sizeDot{display:grid;place-items:center;width:28px;height:28px;background:white;border-radius:50%;border:1px solid var(--hair)}
#sizeDot i{display:block;border-radius:50%}
#sizeRail input[type=color]{width:32px;height:32px;padding:2px}
#inkKit label{white-space:nowrap}
#wideView nav{max-width:calc(100% - 16px)}
#wideView nav #sizeRail{border-inline:1px solid var(--hair)}
#wideView #extras{max-height:calc(100dvh - 110px);overflow-y:auto}

#favourites{display:flex;flex:none;align-items:center}
#favourites button,#wideView nav #favourites button{display:grid;place-items:center;width:36px;height:38px;padding:0;border:none;background:transparent}
#favourites i{display:block;width:22px;transform:rotate(-34deg);box-shadow:0 0 0 1px #8888}
#favourites button:hover{outline:1px solid var(--hair)}

#jumpNumber{width:5em;font-size:16px}
#jumpForm{align-items:center;gap:8px}
#pageResults button[aria-current]{box-shadow:inset 3px 0 var(--ink);padding-left:12px}
#savedPages.preview #pageResults{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:8px}
#savedPages.preview #pageResults button{display:block;min-width:0;border:1px solid var(--hair);padding:9px;border-radius:8px}
#savedPages.preview #pageResults canvas{width:100%;height:auto}
#savedPages.preview #pageResults b{font-size:17px}
#savedPages.preview #pageResults button>span>span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
/* Standard writing view */
#editor>main{display:block}
#editor>header{border:0;margin:0;padding:0 0 12px;gap:6px}
#editor>header #subject{flex:1 1 175px;min-width:0;margin:0;padding:5px 0;font-size:29px}
#editor>header button,#filePanel button,#filePanel select,#preferencesPanel button:not(#swatches button),#preferencesPanel select{font-size:14px;padding:8px 11px}
#filePanel,#preferencesPanel{background:var(--panel);border:1px solid var(--hair);border-radius:12px;padding:12px;margin:0 0 10px}
#filePanel .actions:last-child{margin-bottom:0}
#filePanel .actions small{width:58px}
#preferencesPanel .padGroup{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
#preferencesPanel #inkKit,#preferencesPanel #advanced{border-top:1px solid var(--hair);padding-top:10px;margin:10px 0 0}
#editor>main>aside{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px;margin:24px 0}
#editor>main>aside section{margin:0}
#wideView #editor>main>aside,#wideView #filePanel,#wideView #preferences{display:none}
#editor .padFoot{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:0 0 18px}
#studyJump{border:0;background:transparent;font-size:14px;padding:9px 0;color:var(--ink)}
#studyJump:hover{text-decoration:underline}
#studyHeading{scroll-margin-top:90px}
:host > #editor nav{gap:3px;padding:6px;background:var(--panel);border:1px solid var(--hair);border-radius:12px;margin-bottom:10px}
:host > #editor nav button:where(:not(#favourites button)){display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;font-size:14px;min-height:38px;padding:6px 9px}
:host > #editor nav button svg{display:block;width:18px;height:18px}
:host > #editor nav #appendPage,:host > #editor nav #quickInk,:host > #editor nav #tools,:host > #editor nav #leave{display:none}
:host > #editor nav #preferences{margin-left:auto;background:var(--tint);color:var(--ink)}
:host > #editor nav #preferences[aria-expanded=true],#fileToggle[aria-expanded=true]{background:var(--ink);color:var(--panel)}
:host > #editor nav :is(#undo,#redo,#pan,#lassoTool){font-size:0;gap:0}
:host > #editor nav label{white-space:nowrap}
:host > #editor nav #zoom{border:0;max-width:116px}
:host > #editor #viewport{margin-top:0;max-height:74dvh}
:host{container-type:inline-size}
@container(max-width:1020px){
 :host > #editor nav{flex-wrap:wrap;overflow:visible}
 :host > #editor nav :is(#pen,#marker,#erase){font-size:0;gap:0}
 :host > #editor nav #sizeRail{order:2}
}
@container(max-width:740px){
 #editor>header #subject{flex-basis:100%;font-size:26px}
 #editor>header button{font-size:13px;padding:8px 7px}
 :host > #editor nav{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:2px;padding:4px}
 :host > #editor nav>button:where(:not(#favourites button)){min-width:0;padding:0;min-height:44px}
 :host > #editor nav #preferences{margin:0;font-size:0;gap:0}
 :host > #editor nav #favourites{order:2;grid-column:span 3;justify-content:space-evenly}
 :host > #editor nav #favourites button{width:33%;max-width:44px}
 :host > #editor nav #sizeRail{order:2;grid-column:span 5;min-width:0;gap:4px;padding:0 4px}
 :host > #editor nav #sizeRail input[type=range]{flex:1;min-width:32px}
 :host > #editor nav #zoom,:host > #editor nav label{order:3;grid-column:span 4;justify-self:center}
 :host > #editor nav #zoom{max-width:100%}
 :host > #editor nav #favourites:has(+ #sizeRail[hidden]){grid-column:span 8}
}
@container(max-width:410px){
 :host > #editor nav #sizeDot{display:none}
}
/* One compact settings panel, shared by both writing layouts. */
#preferencesPanel:not([hidden]),#wideView #extras:not([hidden]){display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:9px;padding:12px}
:is(#preferencesPanel,#extras) :is(#editGroup,#inkKit,#advanced){display:contents}
:is(#preferencesPanel,#extras) .otherCategory,#preferencesPanel #categoryLayout{display:none!important}
:is(#preferencesPanel,#extras) [data-category]{order:var(--item-order);font-size:14px;max-width:100%}
:is(#preferencesPanel,#extras) label{display:flex;align-items:center;gap:6px}
:is(#preferencesPanel,#extras) button svg{display:none}
#groupBar{display:flex;flex-basis:100%;min-width:0;gap:4px;overflow:auto;border-bottom:1px solid var(--hair);padding:0 0 9px}
#preferencesPanel #groupBar button,#extras #groupBar button{flex:1 0 auto;font-size:14px;border:0;padding:9px 10px}
#groupBar button[aria-pressed=true]{background:var(--ink);color:var(--panel)}
#clearInk{margin-left:auto;color:#b24545}
#editor #swatches{flex-wrap:wrap}
#brushFeedback:empty{display:none}
#studyArea,.storageGrid{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(220px,1fr);gap:24px}
#studyArea{border-top:1px solid var(--hair);padding-top:20px}
#studyNotes{min-width:0}
#studyHeading{margin:0}
.studyHead,#readingActions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.studyHead{justify-content:space-between}
#readingActions #preview{width:100%}
#readingActions button,#backToInk,#textTools button{font-size:14px;padding:8px 10px}
#backToInk,#textTools button{border:0;background:var(--tint);color:var(--ink)}
#backToInk:hover,#textTools button:hover{background:var(--ink);color:var(--panel)}
#studyArea #textTools{margin-top:12px}
#storage{border-top:1px solid var(--hair);margin:22px 0}
#storage summary{padding:16px 0;cursor:pointer;font-weight:550}
#wideView #storage{display:none}
#filePanel .actions{display:grid;grid-template-columns:80px repeat(4,minmax(0,1fr));gap:8px;margin:0;padding:10px 0}
#filePanel .actions+.actions{border-top:1px solid var(--hair)}
#filePanel .actions>*{min-width:0;overflow-wrap:anywhere}
#filePanel #pages{max-width:100%;width:100%}
#filePanel #folderButton{grid-column:span 2}
#filePanel .actions small{font-weight:600}
@container(max-width:740px){
 #studyArea,.storageGrid{grid-template-columns:100%;gap:16px}
 #filePanel .actions{grid-template-columns:repeat(2,minmax(0,1fr))}
 #filePanel .actions small{grid-column:1/-1}
 #filePanel #folderButton{grid-row:3;grid-column:1/-1}
 #groupBar{flex-wrap:wrap}
 #preferencesPanel #groupBar button,#extras #groupBar button{font-size:13px;padding:8px 5px}
}
/* Wide writing keeps the canvas stationary when the controls fold away. */
:host > #editor nav #foldBar{display:none}
#wideView nav{padding:5px;gap:2px;overflow:visible;border-radius:18px;box-shadow:0 4px 18px #00000017,0 1px 3px #0001}
#wideView nav>button{width:44px;height:44px;background:transparent;color:var(--ink)}
#wideView nav>button.on,#wideView nav #tools[aria-expanded=true]{background:var(--ink);color:var(--panel)}
#wideView nav #sizeRail{margin:0 4px;padding:0 10px}
#wideView nav #sizeRange{height:40px}
#wideView nav #foldBar{border-radius:50%;background:var(--tint)}
#wideView.folded nav{width:auto;left:12px;transform:none;padding:3px;border-radius:50%}
#wideView.folded nav>:not(#foldBar){display:none}
#wideView.folded nav #foldBar{width:44px;height:44px}
#wideView.folded nav #foldBar svg{transform:rotate(180deg)}
#wideView #extras{width:min(620px,calc(100% - 16px))}
#wideView #extras:not([hidden]){top:calc(max(12px,env(safe-area-inset-top)) + 64px)}
#wideView.bottom #extras:not([hidden]){top:auto;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 64px)}
#quickTools{display:flex;align-items:center;gap:5px;flex-wrap:wrap;flex-basis:100%;order:-2}
#quickTools #favourites{margin-right:auto}
#quickTools #favourites button{width:40px;height:44px}
#quickTools>button{display:flex;align-items:center;justify-content:center;gap:5px;min-height:44px;border:0;font-size:14px;padding:7px 9px;background:var(--tint)}
#quickTools>button:is(.on,:hover){background:var(--ink);color:var(--panel)}
#extras #quickTools>button svg{display:block;width:18px;height:18px}
#extras #groupBar{order:-1;flex-wrap:wrap;gap:2px;padding-bottom:6px}
#extras #groupBar button{min-height:40px;padding:6px 8px}
@media(max-width:700px){
 #wideView nav{width:min(398px,calc(100% - 12px));gap:0;flex-wrap:wrap;justify-content:center}
 #wideView nav>button{width:12.5%;min-width:0;height:44px}
 #wideView nav svg{width:20px;height:20px}
 #wideView nav #sizeRail{order:1;flex:1 1 100%;min-width:0;border:none;gap:7px;margin:0;padding:0 6px}
 #wideView nav #sizeRail input[type=range]{min-width:0;flex:1}
 #wideView #extras:not([hidden]){top:calc(max(12px,env(safe-area-inset-top)) + 102px);max-height:calc(100dvh - 138px)}
 #wideView.bottom #extras:not([hidden]){top:auto;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 102px)}
 #quickTools>button{flex:auto}
 #quickTools #favourites{flex:1;justify-content:space-evenly}
}
</style>
<dialog id=pdfBook aria-label="Export pages">
<h2>Export pages</h2>
<p>Choose pages in notebook order. Long notes may use extra PDF pages.</p>
<div class=actions><button id=allSheets>All pages</button><button id=folderSheets>Same folder</button><button id=noSheets>Clear</button></div>
<div id=sheetList></div>
<p id=bookStatus role=status></p>
<div class=actions><button id=bookSave class=on>Download PDF</button><button id=bookCancel>Cancel</button></div>
</dialog>

<dialog id=lectureView aria-label="Lecture mode">
<header><strong>Lecture mode</strong><small role=status id=lectureStatus></small><button id=lectureClose>Close</button></header>
<div id=lectureEdit>
<input id=lectureTitle aria-label="Lecture title" maxlength=250>
<p>Editing this page’s key points. Use a new page for a separate lecture. For ink, add reviewed handwriting to Key points first.</p>
<textarea id=lectureText aria-label="Lecture notes" maxlength=60000 placeholder="Write one idea per line. Try Term = definition for precise quiz questions."></textarea>
<footer><button class=on id=lectureFinish>Finish lecture</button><button id=lectureInk>Back to writing pad</button></footer>
</div>
<div id=lectureResult hidden>
<h2 id=lectureHeading></h2>
<h3>Summary</h3><ul id=lectureSummary></ul>
<h3>Key concepts</h3><div id=lectureConcepts></div>
<footer><button class=on id=lectureQuiz></button><button id=lectureResume>Continue editing</button></footer>
</div>
</dialog>
<dialog id=wideView aria-label="Wide writing mode"></dialog>
<div id=editor>
<header>
<input maxlength=250 id=subject aria-label=Title placeholder=Untitled>
<button id=browse>Pages</button><button id=add>＋ New page</button>
<button id=wide class=on>Wide screen</button>
<button id=fileToggle aria-expanded=false aria-controls=filePanel>More</button>
</header>
<div id=filePanel hidden>
<div class=actions><small>Pages</small><select id=pages aria-label="Notepad pages"></select><button id=folderButton>Organise page</button>
<select id=more aria-label="Page actions"><option value="">Page options</option><option value=copy>Duplicate page</option><option value=png>Save ink as PNG</option><option value=clear>Clear ink</option><option value=remove>Delete page</option><option value=restore>Import notebook</option></select>
<input type=file id=importFile accept=".json" hidden></div>
<div class=actions><small>Files</small><button id=pdfAnnotate>PDF or photo</button><button id=save>Save</button><button id=pdf>Save PDF</button><button id=bookOpen>Export pages</button></div>
<div class=actions><small>Study</small><button id=lectureMode>Lecture mode</button><button id=report>Progress report</button></div>
</div>
<main><article>
<nav aria-label="Writing tools"><button id=pen class=on>Pen</button><button id=marker>Highlight</button><button id=erase>Eraser</button><div id=favourites role=group aria-label="Favourite brushes"></div><div id=sizeRail><span id=sizeDot aria-hidden=true><i></i></span><input id=sizeRange type=range min=1 max=12 step=1 aria-label="Pen thickness"><output id=sizeValue for=sizeRange></output><input type=color id=toolColour aria-label="Current tool colour"></div><button id=pan>Pan</button><button id=lassoTool>Lasso</button><button id=allInk>Select all ink</button><button id=pasteInk disabled>Paste ink</button>
<input type=color id=ink value="#202126" aria-label="Ink color">
<select id=weight aria-label="Stroke width"><option value=2>Fine</option><option value=5 selected>Medium</option><option value=9>Bold</option><option value=1>1 px</option><option value=3>3 px</option><option value=4>4 px</option><option value=6>6 px</option><option value=7>7 px</option><option value=8>8 px</option><option value=10>10 px</option><option value=11>11 px</option><option value=12>12 px</option></select>
<button id=undo>↶ Undo</button><button id=redo>↷ Redo</button>
<select id=paper aria-label="Paper style"><option value=dots>Dotted</option><option value=ruled>Ruled</option><option value=grid>Grid</option><option value=plain>Plain</option></select>
<select id=zoom aria-label="Zoom"><option value=100>Fit width</option><option value=125>125%</option><option value=150>150%</option><option value=200>200%</option><option value=300>300%</option></select>
<label><input type=checkbox id=pencil> Pen only</label><button id=clearInk>Clear all ink</button><button id=appendPage>New page</button><button id=quickInk>Read handwriting</button><button id=preferences aria-expanded=false aria-controls=preferencesPanel>Settings</button><button id=tools aria-expanded=false aria-controls=extras>Writing settings</button><button id=foldBar aria-expanded=true>Hide writing tools</button><button id=leave>Exit full screen</button></nav>
<div id=extras hidden><div id=quickTools role=group aria-label="Quick actions"></div><button id=widePages>Browse pages</button><button id=dock>Move toolbar</button><button id=pageStart>Back to top left</button></div><small role=status hidden id=noticePad></small>
<div id=preferencesPanel hidden>
<div class=padGroup id=editGroup></div>
<div id=inkKit>
<select id=brushSlot aria-label="Favourite slot"><option value=1>Favourite 1</option><option value=2>Favourite 2</option><option value=3>Favourite 3</option></select>
<button id=saveBrush>Save brush</button><span id=brushFeedback role=status></span>
<select id=penStyle aria-label="Pen style"><option value=pressure>Pressure pen</option><option value=mono>Monoline</option></select>
<label><input type=checkbox id=ruler>Ruler · 15° snap</label>
<label><input type=checkbox id=autoReturn>Return after erasing</label>
  <label>Pen <select id=stabilizer aria-label="Pen smoothing"><option value=0>Natural</option><option selected value=1>Smooth</option><option value=2>Extra smooth</option></select></label>
  <select id=eraseType aria-label="Eraser type"><option value=pixel>Pixel eraser</option><option value=object>Object eraser</option><option value=highlights>Highlights only</option></select>
  <select id=eraseSize aria-label="Eraser size"><option value=2>Small eraser</option><option selected value=5>Medium eraser</option><option value=10>Large eraser</option></select>
  <div id=swatches aria-label="Highlighter colours"></div>
</div>
<div id=advanced>
<select id=cleanup aria-label="Clean up ink"><option value="">Clean up ink</option><option value=smooth>Smooth writing</option><option value=shape>Fit shape</option></select>
<small id=cleanupStatus role=status>Last stroke or lasso selection</small>
<select id=shape aria-label="Drawing tool"><option value=pen>Freehand</option><option value=line>Line</option><option value=box>Rectangle</option><option value=oval>Ellipse</option><option value=lasso>Lasso</option></select>
<label>Highlight <input type=color id=highlightColor aria-label="Highlighter colour" value="#bdebd9"></label>
<span id=pagePosition></span><button id=previousSheet>← Page</button><button id=nextSheet>Page →</button><button id=extend>＋ Continue</button>
<button id=insertBefore>Insert before</button><button id=cloneSheet>Duplicate page</button><button id=earlier>Move earlier</button><button id=later>Move later</button>
<label><input type=checkbox id=autoSheet> Auto page at bottom</label>
</div>
</div><div id=selection hidden><span id=selectedCount></span><button id=copyInk>Copy</button><button id=cutInk>Cut</button><button id=duplicateInk>Duplicate</button><button id=readSelection>Read selection</button><button id=smoothSelected>Smooth</button><button id=shapeSelected>Fit shape</button><button id=relocate>Move</button><button id=removeInk>Delete</button><button id=cancelInk>Cancel</button></div>
<div id=viewport><canvas width=1600 height=960 aria-label="Writing surface" id=pad></canvas><canvas id=sharpInk hidden width=1 height=1 aria-hidden=true></canvas></div>
<div class=padFoot><small id=statusLine role=status></small><button id=studyJump>Study this page ↓</button></div>
<div id=studyArea><div id=studyNotes><div class=studyHead><h2 id=studyHeading tabindex="-1">Key points</h2>
<button id=backToInk>Back to writing ↑</button></div><div id=readingActions>
<button hidden id=resumeReading>Reading… · View or stop</button><button hidden id=vision>Read with AI</button> <button id=scan>Read locally</button> <button id=scribble>Write as text</button> <small role=status id=scanStatus></small><section hidden id=preview><img id=inkPhoto alt="Clean copy of your writing"><p id=readerHint></p><img hidden id=wordPhoto alt="Enlarged handwriting for the selected word"><button hidden id=fullInk>Show full scan</button><button hidden id=showGuess>Show uncertain reading</button><label>Ink draft<textarea spellcheck=true id=draft rows=4 maxlength=60000></textarea></label><button hidden id=keepWord>Keep word</button> <button hidden id=nextUnclear>Next unclear word</button> <button hidden id=undoKeep>Undo keep</button><br hidden id=reviewBreak><button id=useScan>Add to key points</button> <button id=dismissScan>Discard draft</button></section></div><small>Use one line per fact. Write “Term = definition” to make quiz questions.</small>
<div id=textTools><button id=allText>Select all text</button><button id=copyText>Copy text</button><button id=textUp>↑ Line</button><button id=textDown>↓ Line</button><button id=textGrip>Drag lines</button><small id=textResult role=status></small></div>
<textarea maxlength=60000 rows=6 id=notes aria-label="Key points"></textarea><button id=publish>Add text to Library</button></div>
<aside><section id=review><h2>Quick recap</h2><div id=summary></div><button class=on id=start>Start quiz →</button></section>
<section><h2>Page progress</h2><p id=stats></p><button id=retry hidden>Practice missed terms</button><small id=practiceHint></small></section>
</aside></div></article></main>
<details id=storage><summary>Sync &amp; backup</summary><div class=storageGrid>
<section hidden id=cloudPanel><h2>Notebook sync</h2><small>Sign in from Profile on each device. Includes all pages, ink and scores up to 1.5 MB.</small><p role=status id=cloudStatus></p><button id=toggleCloud></button> <button hidden id=now>Sync now</button></section>
<section><h2>Local notebook</h2><p>Saved in this browser. Keep a copy of your notes and scores.</p><button id=backup>Export notebook ↓</button></section></div></details></div>
<dialog id=folderDialog aria-label="Organise page">
<form id=folderForm><h2>Organise page</h2>
<p>Choose existing folders or type new names. New pages inherit this location.</p>
<label>Semester<input required maxlength=60 id=editSemester list=listSemester placeholder="Semester 4" autocomplete=off></label><datalist id=listSemester></datalist>
<label>Subject<input required maxlength=80 id=editSubject list=listSubject placeholder="Operating Systems" autocomplete=off></label><datalist id=listSubject></datalist>
<label>Chapter (optional)<input maxlength=100 id=editChapter list=listChapter placeholder="Memory management" autocomplete=off></label><datalist id=listChapter></datalist>
<div class=actions><button class=on id=filePage>Save folder</button><button type=button id=cancelFolder>Cancel</button><button type=button id=unfile>Move to Unfiled</button></div>
</form></dialog>
<dialog id=savedPages aria-label="Saved lectures">
<form method=dialog class=actions><h2>Saved lectures</h2><button>Close</button></form>
<div class=actions><input id=pageQuery type=search aria-label="Search saved lectures" placeholder="Title, folder or key points"><select id=pageFilter aria-label="Filter lectures"><option value=all>All pages</option><option value=unfiled>Unfiled</option><option value=ink>With ink</option><option value=practice>Quiz attempted</option><option value=fresh>No attempts</option></select></div>
<div class=actions id=folderFilters><select id=filterSemester aria-label="Filter by semester"></select><select id=filterSubject aria-label="Filter by subject"></select><select id=filterChapter aria-label="Filter by chapter"></select></div>
<form class=actions id=jumpForm>
<label>Page <input id=jumpNumber type=number min=1 required inputmode=numeric aria-label="Page number"></label>
<small id=jumpTotal></small><button>Go</button>
</form>
<div id=pageResults></div>
<div class=actions><small role=status id=pageCount></small><button id=backPages>Previous</button><button id=nextPages>Next</button></div>
</dialog>
<dialog id=progress aria-label="Lecture progress">
<h2>Lecture progress</h2><p id=total></p>
<small>Accuracy excludes skips. Select a lecture to review its notes.</small>
<div id=lectures></div><form method=dialog><button>Close report</button></form></dialog>
<dialog aria-label="Notepad quiz" id=quiz><small id=count></small><h2 id=promptText></h2><form id=form><input required aria-label="Your answer" id=answer placeholder="Enter the term"><p><button class=on>Check</button> <button type=button id=skip>Skip</button></p></form><p id=result role=status></p><div hidden id=roundReport><h2>Round summary</h2><p id=roundStats></p><button class=on id=retryRound>Retry missed</button></div><button id=forward>Continue →</button> <button type=button id=closeQuiz>Close</button></dialog>
`;

const $=id=>root.getElementById(id), blank=()=>({title:'Untitled',text:'',lines:[],log:[]})
// Safari can start a selection on the label above the canvas before
// pointer capture runs. Only guard non-editable writing controls.
for(const event of ['selectstart','contextmenu','dragstart']){
  root.addEventListener(event,e=>{
    if(e.target.closest?.('textarea,input:not([type=checkbox]),select,#inkPhoto,#summary,#stats'))return;
    if(e.target.closest?.('nav,header,.actions,#viewport,button,label,article>small'))e.preventDefault();
  },true);
}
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
let page,active=null,mode='pen',index,record
const savedTime=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
function save(){try{if(localStorage.getItem(key)!==raw)throw Error();const value=JSON.stringify(db);localStorage.setItem(key,value);raw=value;unsaved=false;schedule();const message='Saved locally · '+savedTime.format(Date.now());if($('statusLine').textContent!==message)$('statusLine').textContent=message}catch{unsaved=true;$('statusLine').textContent='Unsaved · export before leaving. Storage full or another tab changed.';
  $('noticePad').textContent=$('statusLine').textContent;$('noticePad').hidden=false}}
function menu(){$('pages').replaceChildren(...db.list.map((p,i)=>new Option(p.title||'Untitled',i)));$('pages').value=db.i}
function openPage(i){stopReading();lastRead=null;finish();resetSelection();$('dismissScan').click();$('scanStatus').textContent='';db.i=i;page=db.list[i];$('previousSheet').disabled=i===0;$('nextSheet').disabled=i===db.list.length-1;showFolder();$('pagePosition').textContent=(i+1)+' / '+db.list.length;$('earlier').disabled=i===0;$('later').disabled=i===db.list.length-1;$('textResult').textContent='';c.dataset.paper=$('paper').value=page.paper||'dots';viewport.scrollTo(0,0);menu();$('subject').value=page.title;$('notes').value=page.text;draw();update();save()}
$('pages').onchange=e=>openPage(+e.target.value)
$('add').onclick=()=>{const next=blank();if(page.folder)next.folder=page.folder.slice();db.list.push(next);openPage(db.list.length-1);$('subject').select()}
$('subject').oninput=e=>{page.title=e.target.value;menu();save()}
$('notes').oninput=e=>{page.text=e.target.value;update();save()}
const c=$('pad'),paperContext=c.getContext('2d'),detail=$('sharpInk');
let ctx=paperContext,frameKey='';
function clearDrawing(){
  ctx.save();ctx.resetTransform();
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.restore();
}
// Keep the original coordinate system for hit testing and saved stroke data.
// Paint vectors directly at display resolution instead of scaling a bitmap.
function syncDetail(){
  if(!host.isConnected||!page)return;
  const enabled=wide.open||!$('splitNotes').hidden;
  if(!enabled){
    if(ctx!==paperContext){
      ctx=paperContext;frameKey='';detail.hidden=true;
      detail.width=detail.height=1;
      markSelection();
    }
    return;
  }
  const w=Math.min(viewport.clientWidth,c.clientWidth),h=Math.min(viewport.clientHeight,c.clientHeight);
  if(!w||!h)return;
  const [pw,ph]=inkWindow(w,h,window.devicePixelRatio);
  const x=viewport.scrollLeft,y=viewport.scrollTop;
  const key=[w,h,pw,ph,x,y,c.clientWidth,c.clientHeight].join('/');
  if(frameKey===key)return;
  if(ctx===paperContext)paperContext.clearRect(0,0,c.width,c.height);
  detail.hidden=false;
  detail.style.cssText='width:'+w+'px;height:'+h+'px;left:'+x+'px;top:'+y+'px';
  if(detail.width!==pw)detail.width=pw;
  if(detail.height!==ph)detail.height=ph;
  ctx=detail.getContext('2d');
  ctx.setTransform(pw/w*c.clientWidth/1600,0,0,ph/h*c.clientHeight/960,-x*pw/w,-y*ph/h);
  frameKey=key;
  markSelection();
}
// OCR and downloads always use the entire page, even when zoomed or panned.
function fullSheet(lines=page.lines){
  if(ctx===paperContext&&lines===page.lines)return c;
  const image=document.createElement('canvas');
  image.width=1600;image.height=960;
  const brush=image.getContext('2d');
  for(const l of lines)l.points.forEach((b,i)=>segment(l,l.points[i-1]||b,b,brush));
  return image;
}

function segment(l,a,b,brush=ctx){brush.globalCompositeOperation=l.erase?'destination-out':l.marker?'destination-over':'source-over';brush.strokeStyle=l.color;brush.lineWidth=l.erase?8*(l.width||5):l.marker?6*l.width:(l.width||5)*(.4+1.2*b[2]);brush.lineCap='round';brush.beginPath();brush.moveTo(...a);brush.lineTo(b[0]+.01,b[1]);brush.stroke()}
function draw(skip){clearDrawing();for(let l of page.lines)if(!skip?.has(l)&&(!objectErase||(!hitObjects.has(l)&&l!==page.lines.at(-1))))l.points.forEach((b,i)=>segment(l,l.points[i-1]||b,b))}
let drag=null,penDown=false,lastLift=-Infinity;
pencilBridge(c,()=>penDown,(fallback,event)=>{
  if(active!==fallback||!penDown)return false;
  active=event.pointerId;
  captureInk(c,active);
  return true;
});
let selection=[],selectionPath=[],placing=false,origin=null;
function resetSelection(){
  $('cleanupStatus').textContent='Last stroke or lasso selection';
  selection=[];selectionPath=[];placing=false;$('readSelection').disabled=false;$('selection').hidden=true;
}
function markSelection(){
  draw();
  if(!selection.length)return;
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.strokeStyle='#326fd1';ctx.lineWidth=3;ctx.setLineDash([8,5]);
  ctx.strokeRect(bounds.x-5,bounds.y-5,bounds.w+10,bounds.h+10);ctx.restore();
}
let bounds;
function selectInk(path){
  $('cleanupStatus').textContent='Selected strokes';
  selection=enclosed(page.lines,path);selectionPath=path;
  if(!selection.length){resetSelection();draw();return}
  updateBounds();markSelection();
}
function updateBounds(){
  let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity;
  for(const l of selection)for(const [a,b] of l.points){
    x=Math.min(x,a);y=Math.min(y,b);u=Math.max(u,a);v=Math.max(v,b);
  }
  bounds={x,y,w:u-x,h:v-y};
  $('selection').hidden=false;$('selectedCount').textContent=selection.length+' selected · drag to move';
}
function cleanWriting(action){
  if(active!==null||placing)return;
  const chosen=new Set(selection.length?selection:[page.lines.at(-1)]);
  let changed=0;
  const next=page.lines.map(line=>{
    if(!chosen.has(line)||line.erase||line.marker)return line;
    const points=action==='smooth'?smoothInk(line.points):tidyShape(line.points);
    if(points===line.points||JSON.stringify(points)===JSON.stringify(line.points))return line;
    changed++;
    return {...line,points};
  });
  const status=$('cleanupStatus');
  if(!changed){
    status.textContent=action==='smooth'?'No pen strokes need smoothing.':'Try a single line, rectangle or oval in one stroke.';
    return;
  }
  replaceInk(next);
  status.textContent=changed+(changed===1?' stroke updated':' strokes updated')+' · Undo to restore';
}
$('cleanup').onchange=e=>{
  const action=e.target.value;
  e.target.value='';
  if(action)cleanWriting(action);
};
$('smoothSelected').onclick=()=>cleanWriting('smooth');
$('shapeSelected').onclick=()=>cleanWriting('shape');
function editInk(target){
  if(!selection.length)return;
  const chosen=new Set(selection);
  const next=page.lines.filter(l=>!chosen.has(l));
  if(target){
    const {x,y,w,h}=bounds;
    const moved=shiftInk(extractInk(),...inkOffset(bounds,target[0]-x-w/2,target[1]-y-h/2));
    replaceInk([...next,...moved]);showGroup(moved);
  }else replaceInk(next);
}
$('relocate').onclick=()=>{placing=true;$('readSelection').disabled=true;$('selectedCount').textContent='Tap destination'};
$('removeInk').onclick=()=>editInk(null);
$('cancelInk').onclick=()=>{resetSelection();draw()};
function useTool(id){
  if(active!==null)return;
  resetSelection();draw();
  for(const key of ['pen','marker','erase','pan'])$(key).className=key===id?'on':'';
  $('lassoTool').className=id==='lasso'?'on':'';
  if(['pen','marker'].includes(id))previousBrush=id;
  mode=id;
  refreshRail();
  $('shape').value=['line','box','oval','lasso'].includes(id)?id:'pen';
  c.style.cursor=id==='pan'?'grab':'crosshair';
  panel(false);
}
for(const id of ['pen','marker','erase','pan'])$(id).onclick=()=>useTool(id);
$('shape').onchange=e=>useTool(e.target.value);
$('lassoTool').onclick=()=>useTool('lasso');
let markerWidth=0,previousBrush='pen';
function widthFor(id){
  if(id==='erase')return +$('eraseSize').value;
  if(id==='marker'&&markerWidth)return markerWidth;
  return +$('weight').value;
}
const brushSessionKey='kaiVisionLastBrush1';
function saveBrushSession(){
  if(mode!=='marker' && mode!=='pen')return;
  const settings={
    tool:mode, ink:$('ink').value, weight:+$('weight').value,
    style:$('penStyle').value, smoothing:$('stabilizer').value,
    highlight:$('highlightColor').value, markerWidth
  };
  try{localStorage.setItem(brushSessionKey,JSON.stringify(settings))}catch{}
}
function restoreBrushSession(){
  let b;
  try{b=JSON.parse(localStorage.getItem(brushSessionKey))}catch{return}
  const colour=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value);
  const width=value=>Number.isInteger(value)&&value>=1&&value<=12;
  if(!b || !['pen','marker'].includes(b.tool) || !colour(b.ink) || !colour(b.highlight)
    || !width(b.weight) || !(b.markerWidth===0 || width(b.markerWidth))
    || !['pressure','mono'].includes(b.style) || !['0','1','2'].includes(b.smoothing))return;
  $('ink').value=b.ink;
  $('weight').value=b.weight;
  $('penStyle').value=b.style;
  $('stabilizer').value=b.smoothing;
  $('highlightColor').value=b.highlight;
  markerWidth=b.markerWidth;
  markColour();
  useTool(b.tool);
}
function refreshRail(remember=true){
  if(remember)saveBrushSession();
  for(const id of ['pen','marker','erase','pan','lassoTool']){
    $(id).setAttribute('aria-pressed',String(mode===(id==='lassoTool'?'lasso':id)));
  }
  const erase=mode==='erase',mark=mode==='marker';
  $('sizeRail').hidden=mode==='pan'||mode==='lasso';
  const size=widthFor(mode);
  const diameter=size*(erase?($('eraseType').value==='pixel'?8:4):mark?6:1);
  $('sizeRange').value=size;
  $('sizeRange').setAttribute('aria-label',erase?'Eraser diameter':mark?'Marker thickness':'Pen thickness');
  $('sizeRange').setAttribute('aria-valuetext',diameter+' px');
  $('sizeValue').textContent=diameter+' px';
  const colour=$(mark?'highlightColor':'ink').value;
  $('toolColour').hidden=erase;
  $('toolColour').value=colour;
  const dot=$('sizeDot').firstElementChild;
  dot.style.width=dot.style.height=Math.min(24,Math.max(2,diameter))+'px';
  dot.style.background=erase?'transparent':colour;
  dot.style.border=erase?'1px solid #333':'none';
}
$('sizeRange').oninput=e=>{
  if(mode==='marker')markerWidth=+e.target.value;
  else $(mode==='erase'?'eraseSize':'weight').value=e.target.value;
  refreshRail();
};
$('toolColour').oninput=e=>{
  $(mode==='marker'?'highlightColor':'ink').value=e.target.value;
  markColour();refreshRail();
};
$('ink').oninput=()=>useTool('pen');
$('weight').onchange=()=>{
  if(mode==='marker')markerWidth=+$('weight').value;
  refreshRail();
};
$('ruler').onchange=()=>useTool($('ruler').checked?'line':'pen');
$('penStyle').onchange=()=>useTool('pen');
for(let i=1;i<=12;i++){
  if(![2,5,10].includes(i))$('eraseSize').add(new Option('Size '+i,i));
}
refreshRail(false);

function position(e,r=c.getBoundingClientRect()){
  return [Math.round((e.clientX-r.left)*160000/r.width)/100,Math.round((e.clientY-r.top)*96000/r.height)/100,mode==='pen'&&$('penStyle').value==='mono' ? .5 : Math.round((e.pressure||.5)*100)/100];
}
let objectErase=false,hitObjects=null;
function point(b,release=false){
  const l=page.lines.at(-1);
  if(['line','box','oval'].includes(mode)){
    l.points=geometry(mode,origin,mode==='line'&&$('ruler').checked?rulerEnd(origin,b):b);draw();return;
  }
  const last=l.points.at(-1);
  if(mode==='pen'&&penDown&&$('penStyle').value==='pressure'){
    b=penSample(last,b,Number($('stabilizer').value),release);
  }
  if(objectErase){
    let changed=false;
    for(const line of page.lines){
      if(line===l||line.erase||hitObjects.has(line)||($('eraseType').value==='highlights'&&!line.marker))continue;
      if(strokeHit(line,last||b,b,l.width*2)){hitObjects.add(line);changed=true}
    }
    l.points.push(b);
    if(changed)draw();
    return;
  }
  if(last&&last[0]===b[0]&&last[1]===b[1]&&last[2]===b[2])return;
  if(mode==='lasso'&&last&&Math.hypot(last[0]-b[0],last[1]-b[1])<5)return;
  segment(l,last||b,b);l.points.push(b);
}
function changeSheet(i){
  finish();panel(false);
  if(i>=0&&i<db.list.length)openPage(i);
}
function extendSheet(){
  finish();save();
  if(unsaved)return;
  const next=blank();
  next.title=page.title.replace(/ · p\.\d+$/,'').slice(0,230)+' · p.'+(db.i+2);
  next.paper=page.paper||'dots';
  if(page.folder)next.folder=page.folder.slice();
  db.list.splice(db.i+1,0,next);
  changeSheet(db.i+1);
}
$('previousSheet').onclick=()=>changeSheet(db.i-1);
$('nextSheet').onclick=()=>changeSheet(db.i+1);
$('extend').onclick=extendSheet;
c.onpointerdown=e=>{
  if(drag||pinch)return;
  if(mode==='pan'&&active===null){
    drag={id:e.pointerId,x:e.clientX+viewport.scrollLeft,y:e.clientY+viewport.scrollTop};
    captureInk(c,e.pointerId);return;
  }
  if(active!==null||(pencil.checked&&e.pointerType!=='pen'))return;
  if(placing){editInk(position(e));tentative=null;return}
  if(selection.length){
    const [x,y]=position(e),box=bounds;
    if(x>=box.x-18&&x<=box.x+box.w+18&&y>=box.y-18&&y<=box.y+box.h+18){
      drag={id:e.pointerId,ink:true,x,y,dx:0,dy:0,chosen:new Set(selection),lines:extractInk()};
      tentative=null;captureInk(c,e.pointerId);return;
    }
  }
  if(selection.length){resetSelection();draw()}
  if($('cleanupStatus').textContent!=='Last stroke or lasso selection')$('cleanupStatus').textContent='Last stroke or lasso selection';
  origin=position(e);active=e.pointerId;captureInk(c,active);penDown=e.pointerType==="pen";
  objectErase=mode==='erase'&&$('eraseType').value!=='pixel';
  hitObjects=objectErase?new Set():null;
  page.lines.push({erase:mode==='erase',color:mode==='marker'?$('highlightColor').value:mode==='lasso'?'#326fd1':$('ink').value,marker:mode==='marker',width:widthFor(mode),points:[]});point(origin)}
c.onpointermove=e=>{
  if(drag?.id===e.pointerId&&drag.ink){
    const [x,y]=position(e);
    [drag.dx,drag.dy]=inkOffset(bounds,x-drag.x,y-drag.y);
    draw(drag.chosen);
    ctx.save();ctx.translate(drag.dx,drag.dy);
    for(const l of drag.lines)l.points.forEach((b,i)=>segment(l,l.points[i-1]||b,b));
    ctx.restore();return;
  }
  if(drag?.id===e.pointerId){viewport.scrollTo(drag.x-e.clientX,drag.y-e.clientY);return}
  if(active!==e.pointerId)return;
  const rect=c.getBoundingClientRect();
  // Geometry needs only the last position. Handwriting keeps every sample.
  if(!['line','box','oval'].includes(mode)){
    let samples;
    try{samples=e.getCoalescedEvents?.()}catch{/* Use the primary event on unsupported browsers. */}
    for(const sample of samples||[])point(position(sample,rect));
    // The dispatched event often repeats the final hardware sample. Applying
    // pressure smoothing twice would make a dark knot at the same position.
    const tail=samples?.at(-1);
    if(tail&&tail.clientX===e.clientX&&tail.clientY===e.clientY&&tail.pressure===e.pressure)return;
  }
  point(position(e,rect));
};
function finish(){
  if(penDown)lastLift=performance.now();
  drag=null;penDown=false;
  if(active===null)return;
  active=null;
  if(mode==='lasso'){selectInk(page.lines.pop().points);return}
  if(objectErase){
    page.lines.pop();objectErase=false;
    if(hitObjects.size)replaceInk(page.lines.filter(l=>!hitObjects.has(l)));
    else draw();
    hitObjects=null;return;
  }
  rememberInk(page.lines.slice(0,-1));
  if(mode==='pen'&&$('stabilizer').value!=='0'){
    const stroke=page.lines.at(-1);
    let points=smoothInk(stroke.points);
    if($('stabilizer').value==='2')points=smoothInk(points);
    if(points!==stroke.points){stroke.points=points;draw()}
  }
  save();
}
c.onlostpointercapture=c.onpointerup=c.onpointercancel=e=>{
  if(drag?.ink&&drag.id===e.pointerId){
    const d=drag;drag=null;
    if(e.type==='pointerup'){
      const [x,y]=position(e);
      [d.dx,d.dy]=inkOffset(bounds,x-d.x,y-d.y);
    }
    if(e.type==='pointerup'&&(d.dx||d.dy)){
      const moved=shiftInk(d.lines,d.dx,d.dy);
      replaceInk([...page.lines.filter(l=>!d.chosen.has(l)),...moved]);showGroup(moved);
    }else markSelection();
    return;
  }
  const end=active===e.pointerId&&e.type==='pointerup'?position(e):null;
  if(end){
    const last=page.lines.at(-1)?.points.at(-1);
    if(last&&Math.hypot(last[0]-end[0],last[1]-end[1])>.5)point(end,!e.pressure);
  }
  const returnTool=end&&mode==='erase'&&$('autoReturn').checked;
  const extend=end&&mode==='pen'&&$('autoSheet').checked&&end[1]>=938;
  if(active===e.pointerId||drag?.id===e.pointerId)finish();
  if(returnTool)useTool(previousBrush);
  if(extend&&!unsaved)extendSheet();
};
const historyByPage=new WeakMap();
function historyForPage(){
  if(!historyByPage.has(page))historyByPage.set(page,{past:[],future:[]});
  return historyByPage.get(page);
}
function rememberInk(before){
  const {past,future}=historyForPage();
  past.push(before);if(past.length>40)past.shift();
  future.length=0;
}
function replaceInk(next){
  rememberInk(page.lines);
  page.lines=next;resetSelection();draw();save();
}
function stepInk(back){
  if(active!==null||drag)return;
  const {past,future}=historyForPage();
  const from=back?past:future,to=back?future:past;
  resetSelection();
  if(from.length){to.push(page.lines);page.lines=from.pop()}
  else if(back&&page.lines.length){to.push(page.lines);page.lines=page.lines.slice(0,-1)}
  draw();save();
}
$('undo').onclick=()=>stepInk(true);
$('redo').onclick=()=>{stepInk(false);panel(false)};
$('clearInk').onclick=()=>{
  if(active!==null||drag||!page.lines.length)return;
  replaceInk([]);panel(false);
  $('statusLine').textContent=unsaved?$('statusLine').textContent:'Ink cleared · Undo to restore';
};
let inkCopy=null;
function showGroup(lines){
  selection=lines;
  if(!lines.length){resetSelection();draw();return}
  updateBounds();
  const {x,y,w,h}=bounds;
  selectionPath=geometry('box',[x-12,y-12],[x+w+12,y+h+12]);
  markSelection();
}
$('allInk').onclick=()=>{
  if(active!==null||drag)return;
  panel(false);resetSelection();
  showGroup(page.lines.filter(l=>!l.erase&&l.points.length));
};
function extractInk(){
  const chosen=new Set(selection),masks=[],result=[];
  for(let i=page.lines.length-1;i>=0;i--){
    const l=page.lines[i];
    if(l.erase)masks.push(l);
    else if(chosen.has(l))result.push(visibleRuns(l,masks));
  }
  return result.reverse().flat();
}
function inkOffset(box,dx,dy){
  return [Math.max(-box.x,Math.min(1600-box.x-box.w,Math.round(dx))),
    Math.max(-box.y,Math.min(960-box.y-box.h,Math.round(dy)))];
}
$('copyInk').onclick=()=>{
  if(!selection.length)return;
  const lines=extractInk();
  if(!lines.length)return;
  inkCopy={lines,box:{...bounds},owner:page};
  $('pasteInk').disabled=false;
  $('selectedCount').textContent='Copied · paste on any page';
};
$('pasteInk').onclick=()=>{
  if(!inkCopy||active!==null||drag)return;
  const delta=inkCopy.owner===page?32:0;
  const copies=shiftInk(inkCopy.lines,...inkOffset(inkCopy.box,delta,delta));
  replaceInk([...page.lines,...copies]);showGroup(copies);panel(false);
};
$('duplicateInk').onclick=()=>{$('copyInk').click();$('pasteInk').click()};
$('cutInk').onclick=()=>{$('copyInk').click();$('removeInk').click()};
$('eraseType').onchange=()=>useTool('erase');
$('eraseSize').onchange=()=>useTool('erase');
$('stabilizer').onchange=()=>useTool('pen');
$('highlightColor').oninput=()=>{useTool('marker');markColour()};
function markColour(){
  for(const b of $('swatches').children)b.setAttribute('aria-pressed',String(b.dataset.colour===$('highlightColor').value));
}
for(const [name,colour] of Object.entries({Mint:'#bdebd9',Lemon:'#fff29c',Sky:'#abdafa',Rose:'#ffbdd5',Lilac:'#d8c7fe',Peach:'#ffc9a7'})){
  const b=document.createElement('button');
  b.style.background=colour;b.dataset.colour=colour;b.title=name+' highlighter';
  b.setAttribute('aria-label',b.title);
  b.onclick=()=>{$('highlightColor').value=colour;markColour();useTool('marker')};
  $('swatches').append(b);
}
markColour();
const favouriteKey='kaiVisionBrushes1';
const brushes=[
  {tool:'pen',colour:'#202126',size:3,style:'mono'},
  {tool:'pen',colour:'#2457ad',size:7,style:'pressure'},
  {tool:'marker',colour:'#bdebd9',size:5,style:'mono'}
];
try{
  const saved=JSON.parse(localStorage.getItem(favouriteKey));
  if(Array.isArray(saved)) brushes.forEach((_,i)=>{
    const b=saved[i];
    if(b && ['pen','marker'].includes(b.tool) && ['pressure','mono'].includes(b.style)
      && Number.isInteger(b.size) && b.size>=1 && b.size<=12
      && typeof b.colour==='string' && /^#[a-f0-9]{6}$/i.test(b.colour)) brushes[i]=b;
  });
}catch{}
function renderBrushes(){
  $('favourites').replaceChildren();
  brushes.forEach((b,i)=>{
    const marker=b.tool==='marker',button=document.createElement('button');
    button.title='Favourite '+(i+1)+' · '+(marker?'Highlighter':b.style==='mono'?'Monoline':'Pen')+' · '+b.size*(marker?6:1)+' px · '+b.colour;
    button.setAttribute('aria-label',button.title);
    const sample=document.createElement('i');
    sample.style.background=b.colour;
    sample.style.height=(marker?10+b.size/2:b.size+1)+'px';
    sample.style.borderRadius=marker?'2px':'50px';
    button.append(sample);
    button.onclick=()=>{
      if(active!==null)return;
      if(marker){markerWidth=b.size;$('highlightColor').value=b.colour;markColour()}
      else{$('weight').value=b.size;$('ink').value=b.colour;$('penStyle').value=b.style}
      $('ruler').checked=false;
      useTool(b.tool);
      $('brushFeedback').textContent='';
    };
    $('favourites').append(button);
  });
}
$('saveBrush').onclick=()=>{
  const feedback=$('brushFeedback');
  if(!['pen','marker'].includes(mode)){
    feedback.textContent='Choose Pen or Highlight first.';
    return;
  }
  const slot=Number($('brushSlot').value);
  brushes[slot-1]={tool:mode,colour:$(mode==='marker'?'highlightColor':'ink').value,size:widthFor(mode),style:$('penStyle').value};
  renderBrushes();
  try{
    localStorage.setItem(favouriteKey,JSON.stringify(brushes));
    feedback.textContent='Saved to favourite '+slot+'.';
  }catch{feedback.textContent='Available until you leave Notepad. Storage unavailable.'}
};
renderBrushes();
$('appendPage').onclick=()=>{finish();panel(false);$('add').click()};
$('insertBefore').onclick=()=>{
  finish();const next=blank();next.paper=page.paper||'dots';
  if(page.folder)next.folder=page.folder.slice();
  db.list.splice(db.i,0,next);changeSheet(db.i);
};
$('cloneSheet').onclick=()=>{panel(false);$('more').value='copy';$('more').onchange({target:$('more')})};
function reorderSheet(direction){
  finish();
  const from=db.i,to=from+direction;
  if(!db.list[to])return;
  [db.list[from],db.list[to]]=[db.list[to],db.list[from]];
  changeSheet(to);
}
$('earlier').onclick=()=>reorderSheet(-1);
$('later').onclick=()=>reorderSheet(1);
const textArea=$('notes');
$('allText').onclick=()=>{textArea.focus();textArea.select()};
$('copyText').onclick=async()=>{
  if(!textArea.value)return;
  if(textArea.selectionStart===textArea.selectionEnd)$('allText').click();
  const value=textArea.value.slice(textArea.selectionStart,textArea.selectionEnd);
  try{await navigator.clipboard.writeText(value);$('textResult').textContent='Copied'}
  catch{textArea.focus();$('textResult').textContent='Use Copy on the selected text.'}
};
function linesSelected(){
  const lines=textArea.value.split('\n');
  const start=textArea.selectionStart,end=Math.max(start,textArea.selectionEnd-1);
  const lineAt=i=>textArea.value.slice(0,i).split('\n').length-1;
  return {lines,a:lineAt(start),b:lineAt(end)};
}
function moveText({lines,a,b},by){
  const target=Math.max(0,Math.min(lines.length-(b-a+1),a+by));
  if(target===a)return;
  const block=lines.splice(a,b-a+1);
  lines.splice(target,0,...block);
  const left=lines.slice(0,target).reduce((n,line)=>n+line.length+1,0);
  textArea.value=lines.join('\n');
  textArea.dispatchEvent(new Event('input'));
  textArea.focus();textArea.setSelectionRange(left,left+block.join('\n').length);
  $('textResult').textContent='Moved to line '+(target+1);
}
$('textUp').onclick=()=>moveText(linesSelected(),-1);
$('textDown').onclick=()=>moveText(linesSelected(),1);
let textDrag=null;
$('textGrip').onpointerdown=e=>{
  if(textDrag)return;
  e.preventDefault();captureInk(e.currentTarget,e.pointerId);
  textDrag={id:e.pointerId,y:e.clientY,range:linesSelected(),by:0};
};
$('textGrip').onpointermove=e=>{
  if(textDrag?.id!==e.pointerId)return;
  textDrag.by=Math.round((e.clientY-textDrag.y)/28);
  const {lines,a,b}=textDrag.range;
  $('textResult').textContent='Move to line '+(1+Math.max(0,Math.min(lines.length-b+a-1,a+textDrag.by)));
};
$('textGrip').onpointerup=e=>{
  if(textDrag?.id===e.pointerId){moveText(textDrag.range,textDrag.by);textDrag=null}
};
$('textGrip').onpointercancel=$('textGrip').onlostpointercapture=()=>{textDrag=null};
function update(){
$('publish').disabled=!page.text.trim();
const {summary,concepts}=lectureReview(page.text,page.log,'page');
const cards=concepts.map(item=>[null,item.term,item.prompt]);
$('summary').replaceChildren(...(summary.length?summary:['Add key points below the writing pad.']).map(x=>{let p=document.createElement('p');p.textContent=x;return p}))
$('start').disabled=!cards.length;$('start').textContent=cards.length?'Start quiz · '+cards.length+' →':'Add a term to begin'
const missed=cards.filter((_,i)=>concepts[i].retry);
$('stats').textContent=score(page.log)+reviewList(concepts.filter(c=>c.retry));
$('retry').hidden=!missed.length;
$('retry').textContent='Practice missed · '+missed.length;
$('practiceHint').textContent=missed.length?'Based on your latest answer for each term.':page.log.length?'No missed terms left in this set.':'Take a quiz to see which terms need practice.';
$('retry').onclick=()=>begin(missed);
$('start').onclick=()=>begin(cards);
}
function reviewList(items){
  const group=skip=>items.filter(c=>c.skipped===skip).map(c=>c.term);
  const wrong=group(false),skipped=group(true);
  return (wrong.length?'\n\nIncorrect · '+wrong.join(', '):'')+(skipped.length?'\n\nSkipped · '+skipped.join(', '):'');
}
function score(log){
  const skipped=log.filter(x=>x.skip).length;
  const answered=log.length-skipped;
  const correct=log.filter(x=>x.ok).length;
  const rate=answered?Math.round(100*correct/answered)+'% accuracy':'No answers yet';
  return rate+'\n'+answered+' answered · '+correct+' correct · '+(answered-correct)+' incorrect · '+skipped+' skipped';
}
const levels=['Semester','Subject','Chapter'];
const folderName=p=>p.folder?.join(' › ')||'Unfiled';
const folderInputs=levels.map(name=>$('edit'+name));
const folderFilters=levels.map(name=>$('filter'+name));
const byName=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
function namesAt(depth,prefix){
  return [...new Set(db.list.filter(p=>p.folder?.[depth]&&prefix.every((v,i)=>!v||p.folder[i]===v))
    .map(p=>p.folder[depth]))].sort(byName);
}
function showFolder(){
  $('folderButton').textContent=page.folder?folderName(page):'Organise page';
  $('folderButton').title=page.folder?'Move page to another folder':'Assign semester, subject and chapter';
}
function suggestFolders(){
  const values=folderInputs.map(el=>el.value.trim());
  levels.forEach((name,i)=>{
    $('list'+name).replaceChildren(...namesAt(i,values.slice(0,i)).map(v=>new Option(v,v)));
    folderInputs[i].setCustomValidity('');
  });
}
$('folderButton').onclick=()=>{
  folderInputs.forEach((el,i)=>el.value=page.folder?.[i]||'');
  $('unfile').hidden=!page.folder;
  suggestFolders();$('folderDialog').showModal();
};
folderInputs.forEach(el=>el.oninput=suggestFolders);
$('folderForm').onsubmit=e=>{
  e.preventDefault();
  const values=folderInputs.map(el=>el.value.trim());
  for(let i=0;i<2;i++)if(!values[i]){
    folderInputs[i].setCustomValidity('Enter a '+levels[i].toLowerCase()+'.');
    folderInputs[i].reportValidity();return;
  }
  if(!values[2])values.pop();
  page.folder=values;
  showFolder();save();$('folderDialog').close();
};
$('unfile').onclick=()=>{
  delete page.folder;showFolder();save();$('folderDialog').close();
};
$('cancelFolder').onclick=()=>$('folderDialog').close();
function refreshFilters(start=0){
  for(let i=start;i<3;i++){
    const prefix=folderFilters.slice(0,i).map(el=>el.value);
    const options=namesAt(i,prefix);
    const select=folderFilters[i];
    select.replaceChildren(new Option('All '+levels[i].toLowerCase()+'s',''),...options.map(v=>new Option(v,v)));
    select.disabled=!options.length;
  }
}
folderFilters.forEach((el,i)=>el.onchange=()=>{refreshFilters(i+1);renderPages()});
const browserDialog=$('savedPages');
let offset=0;
function renderPages(reset=true){
  if(reset)offset=0;
  const query=$('pageQuery').value.trim().toLowerCase();
  const filter=$('pageFilter').value;
  const matches=[];
  db.list.forEach((p,i)=>{
    if(filter==='unfiled'&&p.folder)return;
    if(folderFilters.some((el,d)=>el.value&&p.folder?.[d]!==el.value))return;
    if(filter==='ink'&&!p.lines.length)return;
    if(filter==='practice'&&!p.log.length)return;
    if(filter==='fresh'&&p.log.length)return;
    const at=p.text.toLowerCase().indexOf(query);
    if(at<0&&!folderName(p).toLowerCase().includes(query)&&!(p.title||'Untitled').toLowerCase().includes(query))return;
    matches.push({p,i,at});
  });
  $('pageCount').textContent=matches.length? (offset+1)+'–'+Math.min(offset+8,matches.length)+' of '+matches.length:'No matching pages. Try another title or key point.';
  $('backPages').disabled=offset===0;
  $('nextPages').disabled=offset+8>=matches.length;
  $('pageResults').replaceChildren(...matches.slice(offset,offset+8).map(({p,i,at})=>{
    const row=document.createElement('button');
    if(p===page)row.setAttribute('aria-current','page');
    const detail=document.createElement('span');
    const meta=document.createElement('small');
    meta.textContent='Page '+(i+1)+(p===page?' · Current':'')+' · '+(p.log.length?score(p.log).split('\n')[0]:'No quiz attempts');
    meta.textContent+=' · '+folderName(p);
    const name=document.createElement('b');
    name.textContent=p.title||'Untitled';
    const snippet=document.createElement('span');
    const from=Math.max(0,at-24);
    snippet.textContent=(from?'…':'')+(p.text.slice(from,from+110).trim()||(p.lines.length?'Handwritten page':'Blank page'))+(p.text.length>from+110?'…':'');
    detail.append(meta,name,snippet);
    if(p.lines.length){
      const thumb=document.createElement('canvas');
      thumb.width=320;thumb.height=192;
      thumb.setAttribute('aria-hidden','true');
      const brush=thumb.getContext('2d');
      brush.scale(.2,.2);
      for(const l of p.lines)l.points.forEach((b,n)=>segment(l,l.points[n-1]||b,b,brush));
      row.append(thumb);
    }
    row.append(detail);
    row.onclick=()=>jumpToPage(i);
    return row;
  }));
  $('pageResults').scrollTop=0;
}
function jumpToPage(i){
  if(!Number.isInteger(i)||!db.list[i])return;
  browserDialog.close();
  if(i!==db.i)changeSheet(i);
}
$('jumpForm').onsubmit=e=>{
  e.preventDefault();
  jumpToPage($('jumpNumber').valueAsNumber-1);
};
function browsePages(){
  if(active!==null||browserDialog.open)return;
  panel(false);
  $('pageQuery').value='';$('pageFilter').value='all';
  $('jumpNumber').max=db.list.length;
  $('jumpNumber').value=db.i+1;
  $('jumpTotal').textContent='of '+db.list.length;
  browserDialog.classList.toggle('preview',wide.open);
  refreshFilters();
  offset=wide.open?Math.floor(db.i/8)*8:0;
  renderPages(false);
  browserDialog.showModal();
  if(wide.open){
    const current=$('pageResults').querySelector('[aria-current]');
    current?.focus({preventScroll:true});
    current?.scrollIntoView({block:'nearest'});
  }else $('pageQuery').focus();
}
$('widePages').onclick=$('browse').onclick=browsePages;
$('pageQuery').oninput=$('pageFilter').onchange=()=>renderPages();
$('pageQuery').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing)$('pageResults').firstElementChild?.click();
};
$('backPages').onclick=()=>{offset-=8;renderPages(false)};
$('nextPages').onclick=()=>{offset+=8;renderPages(false)};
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
let round,roundMisses;
function editLecture(){
  $('lectureResult').hidden=true;
  $('lectureEdit').hidden=false;
  $('lectureText').focus();
}
$('lectureMode').onclick=()=>{
  finish();
  $('lectureTitle').value=page.title;
  $('lectureText').value=page.text;
  $('lectureStatus').textContent=$('statusLine').textContent;
  $('lectureView').showModal();
  editLecture();
};
for(const [field,target] of [['lectureTitle','subject'],['lectureText','notes']]){
  $(field).oninput=()=>{
    $(target).value=$(field).value;
    $(target).dispatchEvent(new Event('input'));
    $('lectureStatus').textContent=$('statusLine').textContent;
  };
}
$('lectureClose').onclick=()=>$('lectureView').close();
$('lectureInk').onclick=()=>{
  $('lectureView').close();
  $('viewport').scrollIntoView({block:'center'});
};
$('lectureResume').onclick=editLecture;
$('lectureFinish').onclick=()=>{
  if(!page.text.trim()){
    $('lectureStatus').textContent='Add key points or review your ink on the writing pad first.';
    $('lectureText').focus();
    return;
  }
  save();
  $('lectureStatus').textContent=$('statusLine').textContent;
  const {summary,concepts}=lectureReview(page.text,page.log);
  $('lectureHeading').textContent=page.title||'Lecture recap';
  $('lectureSummary').replaceChildren(...summary.map(text=>{
    const li=document.createElement('li');li.textContent=text;return li;
  }));
  $('lectureConcepts').replaceChildren(...concepts.map(item=>{
    const detail=document.createElement('details'),label=document.createElement('summary');
    label.textContent=item.term+(item.retry?' · Retry':'');
    detail.append(label,document.createTextNode(item.source));
    return detail;
  }));
  const quiz=$('lectureQuiz');
  quiz.hidden=!concepts.length;
  if(!concepts.length)$('lectureConcepts').textContent='Add a term and definition on one line, separated by =, to create a quiz.';
  quiz.textContent='Practice quiz · '+concepts.length;
  quiz.onclick=()=>{
    $('lectureView').close();
    begin(concepts.map(item=>[null,item.term,item.prompt]));
  };
  $('lectureEdit').hidden=true;
  $('lectureResult').hidden=false;
  $('lectureView').scrollTop=0;
  $('lectureResume').focus({preventScroll:true});
};
function begin(selection){
  round=selection.slice();
  roundMisses=[];
  $('roundReport').hidden=true;
  index=0;record=0;
  if(!$('quiz').open)$('quiz').showModal();
  ask();
}
function ask(){$('count').textContent='RECALL　'+(index+1)+' / '+round.length;$('promptText').textContent=round[index][2];$('form').hidden=false;$('answer').value='';$('answer').focus();$('forward').hidden=true;$('result').textContent=''}
function check(skip){
  if($('form').hidden)return;
  const term=round[index][1],ok=!skip&&term.toLowerCase()===$('answer').value.trim().toLowerCase();
  if(ok)record++;
  else roundMisses.push({term,skipped:skip,card:round[index]});
  page.log.push({term,ok,skip,time:Date.now()});
  save();update();
  $('form').hidden=true;
  $('result').textContent=(ok?'Correct! ':skip?'Skipped. ':'Answer · ')+term;
  const done=index+1===round.length;
  $('forward').hidden=false;
  $('forward').textContent=done?(returnHome&&!unsaved?'Back to revision':'Finish'):'Continue →';
  if(done){
    const skipped=roundMisses.filter(c=>c.skipped).length;
    $('roundReport').hidden=false;
    $('roundStats').textContent=record+' / '+round.length+' correct · '+(roundMisses.length-skipped)+' incorrect · '+skipped+' skipped'+reviewList(roundMisses);
    $('retryRound').hidden=!roundMisses.length;
    $('retryRound').textContent='Retry missed · '+roundMisses.length;
  }
}
$('retryRound').onclick=()=>begin(roundMisses.map(c=>c.card));
$('form').onsubmit=e=>{e.preventDefault();check(false)};$('skip').onclick=()=>check(true);$('forward').onclick=()=>{
  if(++index<round.length)return ask();
  const goBack=returnHome;
  $('quiz').close();
  if(goBack&&!unsaved)goBack();
};
$('backup').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='KAI-Notepad.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
$('closeQuiz').onclick=()=>$('quiz').close();
$('publish').onclick=()=>{exitWide();publish(page.title,page.text)};
const review=document.createElement('dialog');
review.id='inkReview';
review.setAttribute('aria-label','Handwriting review');
review.innerHTML='<img hidden id="selectedPhoto" alt="Selected ink for transcription"><button hidden id="readHere">Read on device</button> <button id="sendInk" class="on" hidden>Send ink and read</button> <button id="stopReading" hidden>Stop reading</button> <button id="hideReading">Back to writing</button>';
$('editor').append(review);

// Keep only the latest accepted reading in memory. Never persist the raster.
let job=null,lastRead=null,draftSource=null;
const inkKey=()=>JSON.stringify(page.lines);
function startReading(source){
  $("resumeReading").hidden=false;
  const controller=new AbortController();
  job={controller,source,original:page,key:inkKey()};
  $('scan').disabled=$('vision').disabled=true;
  $('stopReading').hidden=false;
  showReading();
  return job;
}
function endReading(task){
  if(task!==job)return;
  $("resumeReading").hidden=true;
  job=null;
  $('scan').disabled=$('vision').disabled=false;
  $('stopReading').hidden=true;
}
function stopReading(){
  if(!job)return;
  const task=job;
  endReading(task);
  task.controller.abort();
  $('scanStatus').textContent='Reading stopped. Your ink is unchanged.';
}
$('stopReading').onclick=stopReading;
$("resumeReading").onclick=showReading;
function reuseReading(source){
  if(!lastRead||lastRead.original!==page||lastRead.source!==source||lastRead.key!==inkKey())return false;
  draftSource=lastRead;
  $('draft').value=lastRead.text;flagUnclear();
  $('inkPhoto').src=lastRead.image;
  $('preview').hidden=false;
  $('readerHint').textContent='Your last reviewed text for this ink.';
  $('scanStatus').textContent='Reused on this device. No new scan.';
  showReading();
  return true;
}
function currentReading(task){
  if(task!==job||page!==task.original||!host.isConnected)return false;
  if(task.key!==inkKey()){
    $('scanStatus').textContent='Ink changed. Read again to include the latest strokes.';
    return false;
  }
  draftSource={source:task.source,original:task.original,key:task.key};
  return true;
}

function showReading(){
  if(review.open)return;
  if($('pdfStudio')?.open&&$('splitNotes').hidden)return;
  const target=$('pdfStudio')?.open?$('splitNotes'):$('editor');
  target.append(review);
  review.prepend($('scanStatus'),$('preview'));
  review.showModal();
}
function hideReading(){
  if(!$('sendInk').hidden||!$('readHere').hidden)$('scanStatus').textContent='';
  clearChoice();
  review.close();
  $('vision').before($('scanStatus'),$('preview'));
  $('editor').append(review);
}
$('hideReading').onclick=hideReading;
review.oncancel=e=>{e.preventDefault();hideReading()};
// Repaint only selected strokes, replaying erasers in their original order.
// Clip at the actual lasso boundary even when a stroke spans two words.
function selectionInput(){
  const mask=document.createElement('canvas');
  mask.width=c.width;mask.height=c.height;
  const brush=mask.getContext('2d'),chosen=new Set(selection);
  brush.beginPath();
  for(const [x,y] of selectionPath)brush.lineTo(x,y);
  brush.closePath();brush.clip('evenodd');
  const strokes=page.lines.filter(l=>l.erase||chosen.has(l));
  for(const l of readingStrokes(strokes)){
    l.points.forEach((b,i)=>segment(l,l.points[i-1]||b,b,brush));
  }
  const prepared=prepareInk(mask);
  mask.width=mask.height=0;
  return prepared;
}
function clearChoice(){
  $('selectedPhoto').hidden=true;
  $('selectedPhoto').removeAttribute('src');
  for(const id of ['readHere','sendInk']){
    $(id).hidden=true;$(id).onclick=null;
  }
}
$('readSelection').onclick=()=>{
  if(job||!$('preview').hidden){showReading();return}
  const status=$('scanStatus');
  if(!selection.length||placing)return;
  const input=selectionInput();
  if(!input){
    status.textContent='No readable ink inside this loop. Try a larger selection.';
    showReading();return;
  }
  const source='selection:'+JSON.stringify(selectionPath);
  if(reuseReading(source))return;
  const image=input.render(input.previewAngle).toDataURL('image/png');
  offerReading(input,image,source);
};
function offerReading(input,image,source){
  const selected=source.startsWith('selection:');
  const cloud=!$('vision').hidden;
  const status=$('scanStatus');
  status.textContent=cloud?'Read on this device, or send only the ink shown below to Cloudflare Workers AI.':'Read the selected ink on this device.';
  $('selectedPhoto').alt=selected?'Selected ink for transcription':'Page ink for transcription';
  $('selectedPhoto').src=image;
  $('selectedPhoto').hidden=false;
  $('readHere').hidden=false;
  $('readHere').onclick=()=>{
    clearChoice();
    if(!selected&&reuseReading('local'))return;
    readLocalInk(input,selected?source:'local');
  };
  if(cloud){
    $('sendInk').hidden=false;
    $('sendInk').onclick=()=>{
      clearChoice();readCloudInk(page,image,status,source);
    };
  }
  showReading();
}
$('quickInk').onclick=()=>{
  panel(false);
  if(selection.length){$('readSelection').click();return}
  finish();
  if(!$('preview').hidden||$('scan').disabled){showReading();return}
  $('scanStatus').textContent='';
  if(reuseReading('local'))return;
  const action=$('vision').hidden?$('scan'):$('vision');
  action.click();
  if($('scan').disabled||$('scanStatus').textContent)showReading();
};

$('scribble').onclick=()=>{
  exitWide();
  $('notes').rows=12;
  $('notes').focus();
  $('notes').setSelectionRange(page.text.length,page.text.length);
  $('notes').scrollIntoView({block:'center'});
  $('scanStatus').textContent='Write directly in Key points with Apple Pencil and Scribble enabled on iPad. Your canvas stays separate.';
};
let previousDraft='',wordRanges=[],reviewQueue=[],checking=null,kept=[];
function showWord(source){
  const photo=$('wordPhoto');
  $('preview').classList.toggle('wordFocus',!!source);
  photo.hidden=$('fullInk').hidden=!source;
  if(source)photo.src=wordPreview(source).toDataURL('image/png');
  else photo.removeAttribute('src');
}
$('fullInk').onclick=()=>showWord(null);
function flagUnclear(ranges=[],editing=false){
  kept=[];
  if(!editing)showWord(null);
  const reviewing=reviewQueue.length||!$('undoKeep').hidden;
  refreshReview(ranges);
  if(editing&&reviewing)$('scanStatus').textContent=reviewQueue.length?'Review the remaining words.':'Check your edits before adding the draft.';
}
function refreshReview(ranges){
  checking=null;
  $('keepWord').hidden=true;
  $('undoKeep').hidden=!kept.length;
  const text=$('draft').value;
  previousDraft=text;
  wordRanges=ranges;
  const gaps=Array.from(text.matchAll(/\[unclear\]/gi),m=>[m.index,m.index+9]);
  reviewQueue=[...gaps,...ranges].sort((a,b)=>a[0]-b[0]).filter(([a],i,list)=>!i||a>=list[i-1][1]);
  $('reviewBreak').hidden=!reviewQueue.length&&!kept.length;
  $('nextUnclear').hidden=!reviewQueue.length;
  $('nextUnclear').textContent='Next word to check ('+reviewQueue.length+')';
}
$('draft').addEventListener('input',()=>flagUnclear(moveWordRanges(previousDraft,$('draft').value,wordRanges),true));
$('useScan').setAttribute('aria-keyshortcuts','Control+Enter Meta+Enter');
$('useScan').title='Add to key points (Ctrl or ⌘ + Enter)';
$('draft').addEventListener('keydown',e=>{
  if(e.key!=='Enter'||!(e.ctrlKey||e.metaKey)||e.isComposing||e.repeat)return;
  e.preventDefault();e.stopPropagation();
  $('useScan').click();
});
function checkRange(range){
  const field=$('draft'),[a,b,source]=range;
  // Literal [unclear] gaps have no recognized word to approve.
  checking=wordRanges.includes(range)?range:null;
  $('keepWord').hidden=!checking;
  showWord(source);
  field.focus();field.setSelectionRange(a,b);
}
function nextCheck(offset){
  if(reviewQueue.length)checkRange(reviewQueue.find(([a])=>a>=offset)||reviewQueue[0]);
}
$('nextUnclear').onclick=()=>nextCheck($('draft').selectionEnd);
$('keepWord').onclick=()=>{
  const field=$('draft');
  if(!checking)return;
  const [a,b]=checking;
  if(field.selectionStart!==a||field.selectionEnd!==b){
    checkRange(checking);
    return;
  }
  kept.push(checking);
  refreshReview(wordRanges.filter(range=>range!==checking));
  if(reviewQueue.length)nextCheck(b);
  else{
    showWord(null);
    field.setSelectionRange(b,b);
    $('scanStatus').textContent='Review complete. Add the draft when ready.';
  }
};
$('undoKeep').onclick=()=>{
  const range=kept.pop();
  if(!range)return;
  refreshReview([...wordRanges,range]);
  $('scanStatus').textContent='Word restored for review.';
  checkRange(range);
};
$('useScan').onclick=()=>{
  const text=$('draft').value.trim();
  if(!text){$('scanStatus').textContent='Enter a reading first.';return}
  const next=page.text===text||page.text.endsWith("\n"+text)?page.text:[page.text,text].filter(Boolean).join("\n");
  if(next.length>60000){$('scanStatus').textContent='Page full. Start another page.';return}
  page.text=$('notes').value=next;
  update();save();
  const accepted=draftSource?{...draftSource,text,image:$('inkPhoto').src}:null;
  $('dismissScan').click();
  lastRead=accepted;
};
let guess='';
$('showGuess').onclick=()=>{
  if($('draft').value.trim()&&!confirm('Replace this draft with the uncertain reading?'))return;
  $('draft').value=guess;flagUnclear();$('showGuess').hidden=true;
};
$('dismissScan').onclick=()=>{
  draftSource=lastRead=null;
  if(review.open)hideReading();
  guess='';$('inkPhoto').removeAttribute('src');$('showGuess').hidden=true;
  $('draft').value='';flagUnclear();$('preview').hidden=true;$('scanStatus').textContent='';
};
$('vision').hidden=!document.documentElement.dataset.padCloud;
$('vision').onclick=async()=>{
  if(selection.length){$('readSelection').click();return}
  const original=page,status=$('scanStatus');
  if(!$('preview').hidden){showReading();return}

  finish();resetSelection();draw();
  if(reuseReading('cloud'))return;
  const input=prepareInk(fullSheet(readingStrokes(page.lines)));
  if(!input){status.textContent='Write on the pad first.';return}
  const image=input.render(input.previewAngle).toDataURL('image/png');
  offerReading(input,image,'cloud');
};
async function readCloudInk(original,image,status,source='cloud'){
  const task=startReading(source),{controller}=task;
  const timer=setTimeout(()=>controller.abort(),45000);
  status.textContent='Reading handwriting…';
  try{
    const result=await cloudRequest('handwriting','POST',{image},undefined,undefined,controller.signal);
    if(!currentReading(task))return;
    $('inkPhoto').src=image;
    $('draft').value=result.text;flagUnclear();
    $('preview').hidden=false;
    $('showGuess').hidden=true;
    $('readerHint').textContent='Check names, numbers and spelling against the image.';
    status.textContent=result.partial?'Partial draft. Check the last line.':'Review the AI draft before adding it.';
  }catch(err){
    if(task===job&&page===original)status.textContent=({
      401:'Sign in from Profile for handwriting recognition.',
      413:'Image too large. Try a shorter page.',
      429:'Daily handwriting limit reached. Use Read locally.'
    })[err.status]||'Handwriting service unavailable. Try Read locally or Write as text.';
  }finally{
    clearTimeout(timer);endReading(task);
  }
};
$('scan').onclick=async()=>{
  if(selection.length){$('readSelection').click();return}
  if(!page.lines.length){$('scanStatus').textContent='Write on the pad first.';return}
  if(!$('preview').hidden){showReading();return}
  if(reuseReading('local'))return;
  return readLocalInk();
};
async function readLocalInk(input=null,source='local'){
  const task=startReading(source),{controller,original}=task;
  const timer=setTimeout(()=>controller.abort(),45000);
  $('scanStatus').textContent='Preparing ink…';
  let worker;
  try{
    const prepared=input??prepareInk(fullSheet(readingStrokes(page.lines)));
    if(!prepared){$('scanStatus').textContent='No readable strokes found.';return}
    $('scanStatus').textContent='Loading English reader…';
    worker=await createLocalOCR(()=>{},controller.signal);
    if(task!==job||!host.isConnected||page!==original)return;
    $('scanStatus').textContent='Reading ink…';
    const {text,confidence,ranges}=await worker.readWriting(prepared);
    if(!currentReading(task))return;
    const uncertain=!text||confidence<65||ranges.length>0;
    guess=text;
    $('inkPhoto').src=prepared.render(prepared.angle).toDataURL('image/png');
    $('readerHint').textContent=ipad?'If Live Text is available, hold a word in the image above, copy it and paste into the draft.':'Compare the text with the original ink above.';
    $('draft').value=text||'';flagUnclear(ranges);
    $('showGuess').hidden=true;
    $('preview').hidden=false;
    $('scanStatus').textContent=reviewQueue.length?'Use Next word to check to edit uncertain words.':uncertain?'Some words were unclear. Review the image or use Write as text.':'Review the draft before adding it.';
  }catch{
    if(task===job&&page===original)$('scanStatus').textContent=controller.signal.aborted?'Reading timed out. Try a smaller page.':worker?'Reader stopped. Try again or use Scribble.':'Reader unavailable. Reopen the app online to load English files.';
  }finally{
    clearTimeout(timer);
    endReading(task);
    await worker?.close();
  }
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
      if(!unchanged()||!host.isConnected||$('quiz').open||$('folderDialog').open||$("lectureView").open||review.open||book.open||$('pdfStudio')?.open||browserDialog.open||$('progress').open){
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
const bar=root.querySelector('nav'),extras=$('extras');
const paths={
  lassoTool:'M8 17c-9-4-6-14 4-14s13 12 1 14c-4 1-6-4-2-4s3 8-5 8',
  allInk:'M3 8V3h5 M16 3h5v5 M3 16v5h5 M16 21h5v-5 M8 8h8v8H8z',
  pasteInk:'M8 5H5v16h14V5h-3 M8 3h8v4H8z M9 12h6 M9 16h4',
  clearInk:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  appendPage:'M13 3H5v18h14V9z M13 3v6h6 M9 14h6 M12 11v6',
  pen:'M4 20l5-1L21 7l-4-4L5 15z M14 6l4 4',
  marker:'M3 21h11 M5 17l4-4 3 3-4 2z M8 12l9-10 5 5-9 10z',
  erase:'M3 14L14 3l7 7-10 11H9z M8 9l7 7 M11 21h10',
  pan:'M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3',
  undo:'M9 5l-6 6 6 6 M3 11h11q7 0 7 8',
  redo:'M15 5l6 6-6 6 M21 11H10q-7 0-7 8',
  quickInk:'M3 8V4h4 M17 4h4v4 M21 16v4h-4 M7 20H3v-4 M7 9h10 M7 13h7 M7 16h4',
  preferences:'M3 7h5m4 0h9 M3 17h10m4 0h4 M8 5h4v4H8z M13 15h4v4h-4z',
  tools:'M3 7h5m4 0h9 M3 17h10m4 0h4 M8 5h4v4H8z M13 15h4v4h-4z',
  foldBar:'M5 15l7-7 7 7',
  leave:'M9 3v6H3 M15 3v6h6 M9 21v-6H3 M15 21v-6h6'
};
for(const [id,path] of Object.entries(paths)){
  const el=$(id);
  el.title=el.textContent;
  if(id==='redo'||id==='undo')el.textContent=el.title=el.title.slice(2);
  el.setAttribute('aria-label',el.title);
  el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>');
}
// Keep the same controls and event handlers across writing layouts.
const groups={
  Brushes:['penStyle','stabilizer','ink','weight','highlightColor','swatches','brushSlot','saveBrush','brushFeedback'],
  Eraser:['eraseType','eraseSize','autoReturn'],
  Edit:['shape','ruler','cleanup','cleanupStatus','allInk','pasteInk','clearInk'],
  Pages:['paper','pagePosition','previousSheet','nextSheet','extend','insertBefore','cloneSheet','earlier','later','autoSheet','widePages'],
  Layout:['zoom','pencil','dock','pageStart','scribble','save','pdf']
};
for(const id of ['paper','ink','weight','allInk','pasteInk','clearInk'])$('editGroup').append($(id));
const groupBar=document.createElement('div');
groupBar.id='groupBar';
groupBar.setAttribute('role','group');
groupBar.setAttribute('aria-label','Settings categories');
$('preferencesPanel').prepend(groupBar);
function selectCategory(category){
  for(const tab of groupBar.children)tab.setAttribute('aria-pressed',String(tab.textContent===category));
  for(const el of groupBar.parentElement.querySelectorAll('[data-category]')){
    el.classList.toggle('otherCategory',!el.closest('#splitQuick')&&el.dataset.category!==category);
  }
  groupBar.parentElement.scrollTop=0;
}
for(const [group,ids] of Object.entries(groups)){
  const tab=document.createElement('button');
  tab.id='category'+group;
  tab.textContent=group;
  tab.onclick=()=>selectCategory(group);
  groupBar.append(tab);
  ids.forEach((id,i)=>{
    const el=$(id).closest('label')||$(id);
    el.dataset.category=group;
    el.style.setProperty('--item-order',i);
  });
}
function defaultCategory(){
  return mode==='erase'?'Eraser':mode==='lasso'||selection.length?'Edit':'Brushes';
}
function togglePanel(id,open){
  $(id+'Panel').hidden=!open;
  if(open&&id==='preferences')selectCategory(defaultCategory());
  $(id==='file'?'fileToggle':'preferences').setAttribute('aria-expanded',String(open));
}
$('fileToggle').onclick=()=>{togglePanel('preferences',false);togglePanel('file',$('filePanel').hidden)};
$('preferences').onclick=()=>{
  if($('splitNotes').hidden)togglePanel('file',false);
  togglePanel('preferences',$('preferencesPanel').hidden);
};
$('backToInk').onclick=()=>$('subject').scrollIntoView({block:'center'});
$('studyJump').onclick=()=>{
  $('studyHeading').focus({preventScroll:true});
  $('studyHeading').scrollIntoView({block:'start'});
};
const slots=['groupBar','editGroup','zoom','inkKit','advanced','pencil','scribble','save','pdf'].map(id=>{
  const element=id==='pencil'?$(id).parentNode:$(id);
  const slot=document.createComment(id);element.before(slot);
  return {element,slot};
});
// Reparent controls instead of copying them so all layouts share ink and history.
const quickSlots=['favourites','lassoTool','redo','appendPage','quickInk'].map(id=>{
  const element=$(id),slot=document.createComment('quick '+id);
  element.before(slot);
  return {element,slot};
});
function foldToolbar(folded){
  panel(false);
  wide.classList.toggle('folded',folded);
  const fold=$('foldBar');
  fold.title=folded?'Show writing tools':'Hide writing tools';
  fold.setAttribute('aria-label',fold.title);
  fold.setAttribute('aria-expanded',String(!folded));
}
$('foldBar').onclick=()=>foldToolbar(!wide.classList.contains('folded'));
function panel(open){
  extras.hidden=!open;
  if(open)selectCategory(defaultCategory());
  $('tools').setAttribute('aria-expanded',String(open));
}
$('tools').onclick=()=>panel(extras.hidden);
const layoutKey = "kaiVisionWritingLayout";
let layoutTimer;
function rememberLayout(){
  clearTimeout(layoutTimer);
  if(!wide.open || !host.isConnected || !c.offsetWidth || !c.offsetHeight)return;
  const layout = {
    zoom:$('zoom').value, bottom:wide.classList.contains('bottom'),
    scale:Number(c.style.getPropertyValue('--scale')||1),
    index:db.i, count:db.list.length,
    x:viewport.scrollLeft/c.offsetWidth, y:viewport.scrollTop/c.offsetHeight
  };
  try { localStorage.setItem(layoutKey,JSON.stringify(layout)); } catch {}
}
function scheduleLayout(){
  if(!wide.open)return;
  clearTimeout(layoutTimer);
  layoutTimer=setTimeout(rememberLayout,150);
}
viewport.addEventListener('scroll',scheduleLayout,{passive:true});
function flushLayout(){
  if(document.hidden)rememberLayout();
}
const cleanupLayout=new MutationObserver(()=>{
  if(host.isConnected)return;
  clearTimeout(layoutTimer);
  document.removeEventListener('visibilitychange',flushLayout);
  window.removeEventListener('pagehide',rememberLayout);
  cleanupLayout.disconnect();
});
cleanupLayout.observe(main,{childList:true});
document.addEventListener('visibilitychange',flushLayout);
window.addEventListener('pagehide',rememberLayout);
$('pageStart').onclick=()=>{
  viewport.scrollTo(0,0);
  panel(false);
  rememberLayout();
  syncDetail();
};
$('dock').onclick=()=>{wide.classList.toggle('bottom');rememberLayout();panel(false)};
$('leave').onclick=exitWide;
function exitWide(){
  if(review.open)hideReading();
  if(!wide.open)return;
  rememberLayout();
  fingers.clear();pinch=null;tentative=null;
  finish();foldToolbar(false);wide.close();
  for(const {element,slot} of quickSlots)slot.after(element);
  if(root.fullscreenElement===editor)document.exitFullscreen().catch(()=>{});
  for(const {element,slot} of slots)slot.after(element);
  wide.after(editor);
  if(!$('preferencesPanel').hidden)selectCategory(defaultCategory());
  $('zoom').value='100';c.style.removeProperty('--scale');
  $('noticePad').hidden=true;viewport.scrollTo(0,0);
  syncDetail();$('wide').focus({preventScroll:true});
}
wide.oncancel=e=>{e.preventDefault();exitWide()};
editor.onfullscreenchange=()=>{if(!document.fullscreenElement&&wide.open&&wide.dataset.native==='yes')exitWide()};
function enterWide(native = true){
  if($("pdfStudio")?.open)return;
  if(wide.open)return;
  finish();
  for(const {element} of slots)extras.insertBefore(element,$('dock'));
  extras.prepend(groupBar);
  for(const {element} of quickSlots)$('quickTools').append(element);
  wide.dataset.native='no';wide.append(editor);
  for(const id of fingers.keys())if(c.isConnected){try{c.setPointerCapture(id)}catch{}}
  wide.showModal();
  viewport.scrollTo(0,0);syncDetail();
  if(native && document.fullscreenEnabled&&editor.requestFullscreen){
    editor.requestFullscreen({navigationUI:'hide'}).then(()=>{if(root.fullscreenElement===editor)wide.dataset.native='yes'}).catch(()=>{});
  }
}
$('wide').onclick=()=>enterWide();
function zoomTo(scale,x=viewport.clientWidth/2,y=viewport.clientHeight/2){
  scheduleLayout();
  if($("pdfStudio")?.open&&arguments.length>1){
    const box=viewport.getBoundingClientRect();x-=box.left;y-=box.top;
  }
  const left=(viewport.scrollLeft+x)/c.offsetWidth,top=(viewport.scrollTop+y)/c.offsetHeight;
  c.style.setProperty('--scale',scale);
  viewport.scrollTo(left*c.offsetWidth-x,top*c.offsetHeight-y);syncDetail();
}
$('zoom').onchange=()=>{
  const scale=Number($('zoom').value)/100;
  if(scale>1)enterWide();
  if(wide.open||$("pdfStudio")?.open)zoomTo(scale);
  panel(false);
};
bar.addEventListener('click',e=>{if(!e.target.closest('#tools'))panel(false)});
c.addEventListener('pointerdown',()=>panel(false));
c.addEventListener('wheel',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  e.preventDefault();
  if(!wide.open)enterWide();
  const z=$('zoom');
  z.selectedIndex=Math.max(0,Math.min(z.options.length-1,z.selectedIndex+Math.sign(-e.deltaY)));
  zoomTo(Number(z.value)/100,e.clientX,e.clientY);
},{passive:false});
// A second finger turns a tentative touch stroke into a pinch, without erasing pen input.
const fingers=new Map();
const pencil=$('pencil'),preference='kaiPenOnly';
const ipad=/iPad/.test(navigator.userAgent)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1);
let choice=localStorage.getItem(preference);
pencil.checked=choice===null?ipad:choice==='yes';
pencil.onchange=()=>{
  choice=pencil.checked?'yes':'no';
  try{localStorage.setItem(preference,choice)}catch{}
  fingers.clear();pinch=null;tentative=null;
};

let pinch=null,tentative=null;
function gesture(){
  const [a,b]=[...fingers.values()];
  return {distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
}
c.addEventListener('pointerdown',e=>{
  if(e.pointerType==='pen'){
    if(tentative&&active===tentative.id){
      page.lines.pop();objectErase=false;active=null;draw();
    }
    if(active!==null)finish();
    fingers.clear();pinch=null;tentative=null;drag=null;
    if(choice===null){pencil.checked=true;pencil.onchange()}
    return;
  }
  if(penDown){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.pointerType!=='touch')return;
  // Ignore contact before any touch capture, stroke creation or pinch handling.
  if(rejectTouch(e,penDown,performance.now()-lastLift,pencil.checked,mode==='pan')){
    e.preventDefault();e.stopImmediatePropagation();return;
  }
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  captureInk(c,e.pointerId);
  if(fingers.size===1){
    if(active===null&&mode!=='pan'&&!$('pencil').checked)tentative={id:e.pointerId};
    return;
  }
  e.stopImmediatePropagation();
  if(fingers.size!==2||active!==null&&active!==tentative?.id)return;
  if(active!==null){
    page.lines.pop();objectErase=false;active=null;draw();
  }
  drag=null;tentative=null;
  const start=gesture();
  pinch={...start,scale:Number(c.style.getPropertyValue('--scale')||1)};
},true);
c.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId))return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!pinch||fingers.size!==2)return;
  e.stopImmediatePropagation();
  const g=gesture();
  if(!wide.open&&!$("pdfStudio")?.open){
    if(g.distance<pinch.distance*1.06)return;
    enterWide();
    if(!pinch)return;
  }
  const scale=Math.max(1,Math.min(3,pinch.scale*g.distance/pinch.distance));
  zoomTo(scale,pinch.x,pinch.y);
  viewport.scrollBy(pinch.x-g.x,pinch.y-g.y);
  pinch.x=g.x;pinch.y=g.y;
  const z=$('zoom');
  z.selectedIndex=[...z.options].reduce((best,o,i)=>Math.abs(+o.value-scale*100)<Math.abs(+z.options[best].value-scale*100)?i:best,0);
},true);
function releaseFinger(e){
  fingers.delete(e.pointerId);
  if(e.pointerId===tentative?.id)tentative=null;
  if(fingers.size<2)pinch=null;
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,releaseFinger,true);
let toastTimer;
$('save').onclick=()=>{
  finish();
  save();
  if(wide.open){
    panel(false);
    $('noticePad').textContent=$('statusLine').textContent;
    $('noticePad').hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$('noticePad').hidden=true,2500);
  }
  if(!unsaved&&consent()&&$('cloudPanel').hidden===false){clearTimeout(timer);syncPad()}
};
host.addEventListener('keydown',e=>{
  if(review.open||browserDialog.open)return;
  if(e.key==='Escape'&&!wide.open){
    togglePanel('preferences',false);togglePanel('file',false);
  }
  if(e.key==='Escape'&&wide.open){
    e.preventDefault();
    if(!extras.hidden)panel(false);
    else if(wide.classList.contains('folded'))foldToolbar(false);
    else exitWide();
    return;
  }
  if(!(e.ctrlKey||e.metaKey))return;
  if($('pdfStudio')?.open)return;
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();$('save').click()}
  if(k==='z'&&!['TEXTAREA','INPUT'].includes(e.composedPath()[0].tagName)){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click();
  }
});
$('paper').onchange=()=>{c.dataset.paper=page.paper=$('paper').value;save()};

const book=$('pdfBook'),listBox=$('sheetList');
let exporting=false;
function selectedSheets(){
  return [...listBox.querySelectorAll('input:checked')].map(input=>db.list[Number(input.value)]);
}
function countSheets(){
  const count=selectedSheets().length;
  $('bookStatus').textContent=count+' of '+db.list.length+' selected';
  $('bookSave').disabled=!count;
}
function selectSheets(match){
  for(const input of listBox.querySelectorAll('input'))input.checked=match(db.list[Number(input.value)]);
  countSheets();
}
$('allSheets').onclick=()=>selectSheets(()=>true);
$('noSheets').onclick=()=>selectSheets(()=>false);
$('folderSheets').onclick=()=>selectSheets(p=>JSON.stringify(p.folder)===JSON.stringify(page.folder));
listBox.onchange=countSheets;
$('bookCancel').onclick=()=>book.close();
$('bookOpen').onclick=()=>{
  if(exporting)return;
  finish();
  listBox.replaceChildren();
  db.list.forEach((p,i)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.checked=p===page;input.value=i;
    label.append(input,document.createTextNode((i+1)+'. '+(p.title||'Untitled')+(p.folder?' · '+p.folder.join(' / '):'')));
    listBox.append(label);
  });
  $('folderSheets').disabled=!page.folder;
  countSheets();book.showModal();listBox.scrollTop=0;
};
$('bookSave').onclick=async()=>{
  const selected=selectedSheets();
  if(exporting||!selected.length)return;
  exporting=true;
  const controls=[...book.querySelectorAll('button:enabled,input')].filter(el=>el!==$('bookCancel'));
  controls.forEach(el=>el.disabled=true);
  const ink=document.createElement('canvas');
  try{
    ink.width=1600;ink.height=960;
    const brush=ink.getContext('2d'),pdf=pdfWriter();
    for(const [i,p] of selected.entries()){
      $('bookStatus').textContent='Preparing '+(i+1)+' of '+selected.length;
      await new Promise(resolve=>setTimeout(resolve,16));
      if(!book.open||!host.isConnected)return;
      brush.clearRect(0,0,1600,960);
      for(const l of p.lines)l.points.forEach((b,n)=>segment(l,l.points[n-1]||b,b,brush));
      pdf.add(p,ink);
    }
    download(pdf.finish(),'.pdf',selected.length===1?selected[0].title:'KAI Vision notes');
    book.close();
  }catch{
    $('bookStatus').textContent='Export failed. Try fewer pages at a time.';
  }finally{
    ink.width=ink.height=0;
    controls.forEach(el=>el.disabled=false);
    exporting=false;
  }
};
function download(blob,ext,title=page.title){
  if(!blob)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(title.trim()||'Lecture').slice(0,100)+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$('pdf').onclick=()=>{finish();resetSelection();draw();download(pagePDF(page,fullSheet()),'.pdf')};
$('more').onchange=e=>{
  const action=e.target.value;e.target.value='';
  if(active!==null)return;
  if(action==='png'){resetSelection();draw()}
  if(action==='png')sheet(page,fullSheet()).toBlob(blob=>download(blob,'.png'));
  if(action==='copy'){
    const copy=structuredClone(page);
    copy.title=copy.title.slice(0,242)+' (copy)';copy.log=[];
    db.list.splice(db.i+1,0,copy);openPage(db.i+1);
  }
  if(action==='clear'&&page.lines.length&&confirm('Clear all ink on this page? Undo restores the ink before drawing again or changing pages.')){
    replaceInk([]);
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
// Move the live editor controls so page history, undo and autosave stay shared.
const moved=[];
function splitNotes(on){
  if(active!==null||drag||pinch)return false;
  const pane=$('splitNotes');
  if(on===!pane.hidden)return true;
  if(on){
    togglePanel('preferences',false);
    const sections={
      splitHead:['subject','pages','save'],
      splitStatus:['statusLine'],
      splitBar:['pen','marker','erase','pan','lassoTool','undo','redo','preferences','sizeRail','zoom'],
      splitQuick:['favourites','pencil','appendPage','quickInk'],
      splitNotes:['preferencesPanel','selection','viewport','textTools','notes']
    };
    for(const [parent,ids] of Object.entries(sections))for(const id of ids){
      const element=id==='pencil'?$(id).parentElement:$(id);
      const slot=document.createComment(id);
      element.before(slot);moved.push({slot,element});
      $(parent).append(element);
    }
  }else{
    if(review.open)hideReading();
    togglePanel('preferences',false);
    for(const {slot,element} of moved)slot.replaceWith(element);
    moved.length=0;
    $('zoom').value='100';c.style.removeProperty('--scale');
  }
  pane.hidden=!on;
  requestAnimationFrame(syncDetail);
  viewport.scrollTo(0,0);
  return true;
}
function appendExcerpt(text,source){
  if(active!==null||drag||pinch)return "Finish writing before adding a passage.";
  const block=text+"\n[Source · "+source+"]";
  if(("\n"+page.text+"\n").includes("\n"+block+"\n"))return "Already on this Notepad page.";
  const next=[page.text,block].filter(Boolean).join("\n\n");
  if(next.length>60000)return "Page full. Select less text or start another Notepad page.";
  const before=page.text,previouslyUnsaved=unsaved;
  page.text=next;
  save();
  if(unsaved){
    page.text=before;unsaved=previouslyUnsaved;
    return "Not added. Check device storage or changes in another tab.";
  }
  $('notes').value=next;
  update();
  return "";
}
pdfInk(root,pencil,download,splitNotes,appendExcerpt);
const splitQuick=document.createElement('div');
splitQuick.id='splitQuick';
$('preferencesPanel').prepend(splitQuick);
$('splitBar').addEventListener('click',e=>{
  if(!e.target.closest('#preferences'))togglePanel('preferences',false);
});
viewport.addEventListener('scroll',syncDetail,{passive:true});
const resolutionObserver=new ResizeObserver(syncDetail);
resolutionObserver.observe(viewport);
resolutionObserver.observe(c);
const practice=Array.isArray(requestedPage?.terms)?requestedPage:null;
let returnHome=null;
$('quiz').onclose=()=>{if(!$('quiz').open)returnHome=null};
const destination=practice?practice.id:requestedPage;
openPage(Number.isInteger(destination)&&db.list[destination]?destination:db.i);
if(practice&&destination===db.i){
  const {concepts}=lectureReview(page.text,page.log,'page');
  const questions=new Map(concepts.filter(c=>c.retry).map(c=>[c.term,[null,c.term,c.prompt]]));
  const selected=practice.terms.map(term=>questions.get(term)).filter(Boolean);
  if(selected.length){
    returnHome=practice.returnHome;
    begin(selected);
  }
}
if(requestedPage==="resume"){
  restoreBrushSession();
  let layout;
  try { layout=JSON.parse(localStorage.getItem(layoutKey)); } catch {}
  wide.classList.toggle("bottom",layout?.bottom===true);
  const z=$('zoom');
  if([...z.options].some(option=>option.value===layout?.zoom)) z.value=layout.zoom;
  // Startup has no user gesture. Use the wide dialog without requesting native fullscreen.
  enterWide(false);
  const samePage=layout?.index===db.i && layout.count===db.list.length;
  const validScale=Number.isFinite(layout?.scale) && layout.scale>=1 && layout.scale<=3;
  zoomTo(samePage && validScale ? layout.scale : Number(z.value)/100,0,0);
  if(samePage && [layout.x,layout.y].every(v=>Number.isFinite(v)&&v>=0&&v<1)){
    viewport.scrollTo(layout.x*c.offsetWidth,layout.y*c.offsetHeight);
    syncDetail();
  }
}
}
