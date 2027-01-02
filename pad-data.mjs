export function validatePad(data){
  const str=(s,max)=>typeof s==="string"&&s.length<=max;
  const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[2]>=0&&p[2]<=1;
  const stroke=l=>typeof l.erase==="boolean"&&str(l.color,7)&&/^#[a-f0-9]{6}$/i.test(l.color)
    &&(!Object.hasOwn(l,"width")||(Number.isInteger(l.width)&&l.width>=1&&l.width<=12))
    &&(!Object.hasOwn(l,"marker")||(typeof l.marker==="boolean"&&(!l.marker||l.width)))
    &&Array.isArray(l.points)&&l.points.every(point);
  const attempt=x=>str(x.term,60000)&&typeof x.ok==="boolean"&&typeof x.skip==="boolean"
    &&!(x.ok&&x.skip)&&Number.isFinite(x.time);
  const folder=f=>Array.isArray(f)&&[2,3].includes(f.length)&&
    f.every((name,i)=>str(name,[60,80,100][i])&&name.trim().length>0);
  const page=p=>(!Object.hasOwn(p,"folder")||folder(p.folder))&&(!Object.hasOwn(p,"paper")||["dots","grid","plain","ruled"].includes(p.paper))&&str(p.title,250)&&str(p.text,60000)&&Array.isArray(p.lines)&&p.lines.every(stroke)
    &&Array.isArray(p.log)&&p.log.every(attempt);
  if(!Array.isArray(data.list)||!data.list.length||!data.list.every(page))throw Error("Invalid notebook");
  return {list:data.list};
}

export function geometry(kind,[x,y],[u,v]){
  if(kind==="line")return [[x,y,.5],[u,v,.5]];
  if(kind==="box")return [[x,y,.5],[u,y,.5],[u,v,.5],[x,v,.5],[x,y,.5]];
  return Array.from({length:65},(_,i)=>{
    const a=i*Math.PI/32;
    return [(x+u+(u-x)*Math.cos(a))/2,(y+v+(v-y)*Math.sin(a))/2,.5];
  });
}

// Select complete strokes by sampling their segments as well as vertices.
export function enclosed(lines,path){
  if(path.length<3)return [];
  const inside=([x,y])=>{
    let hit=false;
    for(let i=0,j=path.length-1;i<path.length;j=i++){
      const [a,b]=path[i],[u,v]=path[j];
      if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)hit=!hit;
    }
    return hit;
  };
  return lines.filter(l=>!l.erase&&l.points.some((p,i)=>{
    if(inside(p))return true;
    if(!i)return false;
    const [x,y]=l.points[i-1],dx=p[0]-x,dy=p[1]-y;
    const n=Math.min(200,Math.ceil(Math.hypot(dx,dy)/10));
    for(let j=1;j<n;j++)if(inside([x+dx*j/n,y+dy*j/n]))return true;
    return false;
  }));
}

// Safari can expose a Pencil contact via Touch.touchType alone. Never infer a
// stylus from pressure or touch radius: a resting hand must not become ink.
export function pencilBridge(canvas,hasPen,takeOver){
  let fallback=null;
  const id=2147483646;
  canvas.addEventListener("pointerdown",e=>{
    if(e.pointerType==="pen"&&e.pointerId!==id&&fallback!==null){
      // A native pointer arriving after the stylus touch takes over the stroke.
      const last=fallback;
      fallback=null;
      if(performance.now()-last.time<100&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<24&&takeOver?.(id,e)){
        e.stopImmediatePropagation();
        return;
      }
      canvas.dispatchEvent(new PointerEvent("pointercancel",{pointerType:"pen",pointerId:id}));
    }
  },true);
  for(const [type,event] of Object.entries({touchstart:"pointerdown",touchmove:"pointermove",touchend:"pointerup",touchcancel:"pointercancel"})){
    canvas.addEventListener(type,e=>{
      for(const t of Array.from(e.changedTouches)){
        if(type==="touchstart"){
          if(t.touchType!=="stylus"||hasPen())continue;
          fallback={id:t.identifier};
        }
        if(fallback===null||t.identifier!==fallback.id)continue;
        fallback.x=t.clientX;fallback.y=t.clientY;fallback.time=performance.now();
        if(e.cancelable)e.preventDefault();
        canvas.dispatchEvent(new PointerEvent(event,{pointerId:id,pointerType:"pen",button:0,
          buttons:type==="touchend"||type==="touchcancel"?0:1,clientX:t.clientX,clientY:t.clientY,
          pressure:event==="pointerup"?0:Math.min(1,t.force||.5),bubbles:true,cancelable:true}));
        if(type==="touchend"||type==="touchcancel")fallback=null;
      }
    },{passive:false});
  }
}
export function captureInk(canvas,id){
  try{canvas.setPointerCapture(id)}catch{
    // Synthetic stylus events and interrupted Safari contacts may lack capture.
  }
}

// Ignore broad contacts before they can draw, select or join a pinch.
// Ordinary finger navigation remains available in Pan, including after a lift.
export function rejectTouch(event,penDown,elapsed,onlyPen,pan){
  if(event.pointerType!=="touch")return false;
  const major=Math.max(event.width||0,event.height||0);
  const minor=Math.min(event.width||0,event.height||0);
  return penDown||major>=55||(major>=36&&minor>=28)||(!pan&&(onlyPen||elapsed<350));
}

// Blend pressure by travel distance. Preserve the coordinates of the incoming stream by filtering only the width channel.
export function penSample(previous,sample,smoothing,release=false){
  if(!previous)return sample;
  const [x,y,force]=sample;
  if(release)return [x,y,previous[2]];
  if(!smoothing||force===previous[2])return sample;
  const distance=Math.hypot(x-previous[0],y-previous[1]);
  const blend=1-Math.exp(-Math.max(1,distance)/(smoothing===2?6:3));
  return [x,y,Math.round((previous[2]+blend*(force-previous[2]))*100)/100];
}

// Dampen small deviations without rounding deliberate corners or moving endpoints.
export function smoothInk(points){
  let changed=false;
  const result=points.map((p,i)=>{
    if(!i||i===points.length-1)return p;
    const [x,y,pressure]=p,a=points[i-1],b=points[i+1];
    const u=x-a[0],v=y-a[1],s=b[0]-x,t=b[1]-y;
    const left=Math.hypot(u,v),right=Math.hypot(s,t);
    if(!left||!right||u*s+v*t<.25*left*right)return p;
    const dx=(left*s-right*u)/(left+right),dy=(left*t-right*v)/(left+right);
    const weight=Math.min(.55,1.6/Math.max(.01,Math.hypot(dx,dy)));
    const nx=Math.round((x+dx*weight)*100)/100,ny=Math.round((y+dy*weight)*100)/100;
    if(nx===x&&ny===y)return p;
    changed=true;
    return [nx,ny,pressure];
  });
  return changed?result:points;
}

// Fit a single open line or a closed axis-aligned shape. Ignore uncertain fits.
export function tidyShape(points){
  if(points.length<3)return points;
  const start=points[0],end=points.at(-1);
  const dx=end[0]-start[0],dy=end[1]-start[1],span=Math.hypot(dx,dy);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,length=0,error=0;
  for(const [i,[x,y]] of points.entries()){
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
    if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
    error=Math.max(error,Math.abs(dx*(y-start[1])-dy*(x-start[0])));
  }
  if(span>=30&&length<=1.2*span&&error<=span*Math.max(3,.045*span))
    return geometry("line",start,end);
  const w=right-left,h=bottom-top;
  if(Math.min(w,h)<22||span>.18*Math.min(w,h)||length<1.3*(w+h)||length>2.5*(w+h))return points;
  let oval=0,box=0,count=0,sectors=0;
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],u=points[i][0]-x,v=points[i][1]-y;
    const steps=Math.min(64,Math.ceil(Math.hypot(u,v)/5));
    for(let j=0;j<steps;j++){
      const a=2*(x+u*j/steps-left)/w-1,b=2*(y+v*j/steps-top)/h-1;
      oval+=Math.abs(Math.hypot(a,b)-1);
      box+=Math.abs(Math.max(Math.abs(a),Math.abs(b))-1);
      sectors|=1<<(Math.floor(4*Math.atan2(b,a)/Math.PI)&7);
      count++;
    }
  }
  if(!count||sectors!==255||Math.min(oval,box)>.09*count||Math.abs(oval-box)<.02*count)return points;
  return geometry(oval<box?"oval":"box",[left,top],[right,bottom]);
}

// Distance from a point to a finite stroke segment, including single-point dots.
function distanceToSegment([x,y],[u,v],[a,b]){
  const dx=a-u,dy=b-v;
  const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-u-t*dx,y-v-t*dy);
}
function side(a,b,p){return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])}
export function strokeHit(line,a,b,radius){
  return line.points.some((d,i)=>{
    const c=line.points[i-1]||d;
    const limit=radius+(line.erase?4:line.marker?3:.2+.6*d[2])*(line.width||5);
    if(Math.max(a[0],b[0])+limit<Math.min(c[0],d[0])||Math.min(a[0],b[0])-limit>Math.max(c[0],d[0])||
       Math.max(a[1],b[1])+limit<Math.min(c[1],d[1])||Math.min(a[1],b[1])-limit>Math.max(c[1],d[1]))return false;
    return (side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)||
      distanceToSegment(a,c,d)<=limit||distanceToSegment(b,c,d)<=limit||
      distanceToSegment(c,a,b)<=limit||distanceToSegment(d,a,b)<=limit;
  });
}

// Convert masked ink to visible runs before moving or pasting. Do not paste
// eraser commands over unrelated writing on the destination page.
export function visibleRuns(line,masks){
  if(!masks.length)return [line];
  const runs=[];
  let current=null;
  for(const [i,p] of line.points.entries()){
    const a=line.points[i-1]||p;
    const steps=Math.min(1000,Math.max(1,Math.ceil(Math.hypot(p[0]-a[0],p[1]-a[1])/3)));
    for(let n=1;n<=steps;n++){
      const q=n===steps?p:a.map((v,j)=>Math.round((v+(p[j]-v)*n/steps)*100)/100);
      if(masks.some(mask=>strokeHit(mask,q,q,0))){current=null;continue}
      if(!current){current=[];runs.push({...line,points:current})}
      current.push(q);
    }
  }
  return runs;
}
export function shiftInk(lines,dx,dy){
  return lines.map(l=>({...l,points:l.points.map(([x,y,p])=>[x+dx,y+dy,p])}));
}

// Allocate pixels for the visible window, independent of the zoomed page area.
export function inkWindow(width,height,density){
  const ratio=Math.min(Math.max(1,density||1),4096/width,4096/height,Math.sqrt(8000000/(width*height)));
  return [Math.max(1,Math.floor(width*ratio)),Math.max(1,Math.floor(height*ratio))];
}
export function rulerEnd([x,y],[u,v]){
  const step=Math.PI/12;
  const angle=Math.round(Math.atan2(v-y,u-x)/step)*step;
  const dx=Math.cos(angle),dy=Math.sin(angle);
  const distance=Math.min(Math.hypot(u-x,v-y),
    dx>0?(1600-x)/dx:dx<0?-x/dx:Infinity,
    dy>0?(960-y)/dy:dy<0?-y/dy:Infinity);
  return [x+distance*dx,y+distance*dy,.5];
}
