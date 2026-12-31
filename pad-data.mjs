export function validatePad(data){
  const str=(s,max)=>typeof s==="string"&&s.length<=max;
  const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[2]>=0&&p[2]<=1;
  const stroke=l=>typeof l.erase==="boolean"&&str(l.color,7)&&/^#[a-f0-9]{6}$/i.test(l.color)
    &&Array.isArray(l.points)&&l.points.every(point);
  const attempt=x=>str(x.term,60000)&&typeof x.ok==="boolean"&&typeof x.skip==="boolean"
    &&!(x.ok&&x.skip)&&Number.isFinite(x.time);
  const page=p=>str(p.title,250)&&str(p.text,60000)&&Array.isArray(p.lines)&&p.lines.every(stroke)
    &&Array.isArray(p.log)&&p.log.every(attempt);
  if(!Array.isArray(data.list)||!data.list.length||!data.list.every(page))throw Error("Invalid notebook");
  return {list:data.list};
}
