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
