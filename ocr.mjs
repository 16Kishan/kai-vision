// OCR is lazy-loaded and entirely client-side. Never send the image or PDF to a service.
export const MAX_SCAN_PAGES = 20;
export const MAX_PIXELS = 6_000_000;
export const MAX_EDGE = 3000;

export function rasterSize(width, height, preferredScale = 1) {
  if (![width, height, preferredScale].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error("Invalid image dimensions.");
  }
  const scale = Math.min(preferredScale, MAX_EDGE / width, MAX_EDGE / height,
    Math.sqrt(MAX_PIXELS / width / height));
  return { width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)), scale };
}

export function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function isImage(file) {
  return /\.(?:png|jpe?g|webp)$/i.test(file.name);
}

const assets = new URL("./ocr-assets/", import.meta.url);
const asset = name => new URL(name, assets).href;
export async function createLocalOCR(progress, signal) {
  const { default: Tesseract } = await import("./ocr-assets/tesseract.mjs");
  signal?.throwIfAborted();
  let worker;
  let rejectWorker;
  const failure = new Promise((_, reject) => { rejectWorker = reject; });
  // Worker errors may otherwise leave a recognition promise unresolved.
  failure.catch(() => {});
  const abort = () => {
    rejectWorker(new DOMException("Import cancelled.", "AbortError"));
    void worker?.terminate();
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const loading = Tesseract.createWorker("eng", 1, {
      workerPath: asset("worker.min.js"),
      corePath: asset("tesseract-core-lstm.js"),
      langPath: assets.href,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: message => progress?.(message.status, message.progress),
      errorHandler: rejectWorker
    });
    loading.then(value => { if (signal?.aborted) void value.terminate(); }).catch(() => {});
    worker = await Promise.race([loading, failure]);
    return {
      async recognize(canvas) {
        signal?.throwIfAborted();
        const result = await Promise.race([worker.recognize(canvas), failure]);
        return cleanText(result.data.text);
      },
      async readWriting(prepared) {
        let best={text:"",confidence:-1};
        for(const [angle,mode] of [[prepared.angle,"6"],[prepared.angle,"11"],[0,"11"]]){
          signal?.throwIfAborted();
          const input=prepared.render(angle);
          const {data}=await Promise.race([worker.recognize(input,{tessedit_pageseg_mode:mode}),failure]);
          const text=data.text.split(/\n+/).map(cleanText).filter(Boolean).join("\n");
          if(/[a-z0-9]/i.test(text)&&data.confidence>best.confidence)best={text,confidence:data.confidence};
          if(best.confidence>=85||(!prepared.angle&&mode==="11"))break;
        }
        return best;
      },
      async close() {
        signal?.removeEventListener("abort", abort);
        await worker.terminate();
      }
    };
  } catch (error) {
    signal?.removeEventListener("abort", abort);
    await worker?.terminate();
    throw error;
  }
}

export async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = rasterSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally { bitmap.close(); }
}

export async function pdfCanvas(page) {
  const base = page.getViewport({ scale: 1 });
  const { width, height, scale } = rasterSize(base.width, base.height, 2.5);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  await page.render({ canvasContext: canvas.getContext("2d"),
    viewport: page.getViewport({ scale }), background: "white" }).promise;
  return canvas;
}

// Work on a private copy. Estimate baseline angle from horizontal ink density.
export function prepareInk(source){
  const w=source.width,h=source.height;
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d");
  ctx.drawImage(source,0,0);
  const image=ctx.getImageData(0,0,w,h),pixels=image.data;
  const samples=[];
  let left=w,right=0,top=h,bottom=0,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    const visible=pixels[i+3]>60&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<185;
    if(visible){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(count++%4===0)samples.push(y*w+x);
    }
    pixels[i]=pixels[i+1]=pixels[i+2]=visible?0:255;
    pixels[i+3]=255;
  }
  if(count<20)return null;
  ctx.putImageData(image,0,0);
  let angle=0,best=0;
  const bins=new Uint32Array(w+h);
  const stride=Math.ceil(samples.length/25000);
  for(let deg=-45;deg<=45;deg++){
    const a=deg*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
    bins.fill(0);
    let score=0;
    for(let n=0;n<samples.length;n+=stride){
      const p=samples[n];
      const k=Math.floor(((p%w)*s+Math.floor(p/w)*c+w)/3);
      score+=bins[k]++;
    }
    score*=1-Math.abs(deg)*.003;
    if(score>best){best=score;angle=a}
  }
  function render(a){
    const cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a));
    const width=(right-left+1)*cos+(bottom-top+1)*sin+48;
    const height=(bottom-top+1)*cos+(right-left+1)*sin+48;
    const size=rasterSize(width,height,Math.min(2,1800/width));
    const out=document.createElement("canvas");
    out.width=size.width;out.height=size.height;
    const g=out.getContext("2d");
    g.fillStyle="white";g.fillRect(0,0,out.width,out.height);
    g.translate(out.width/2,out.height/2);g.scale(size.scale,size.scale);
    g.rotate(a);g.drawImage(canvas,-(left+right+1)/2,-(top+bottom+1)/2);
    return out;
  }
  return {angle,render};
}
