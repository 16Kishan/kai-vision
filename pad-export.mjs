// Rasterize locally to preserve handwriting and the browser's font shaping.
export function sheet(page,ink){
  const out=document.createElement('canvas');
  out.width=1600;out.height=960;
  const g=out.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,1600,960);
  g.fillStyle='#d6dbe3';
  const style=page.paper||'dots';
  for(let y=40;y<960;y+=40){
    if(style==='dots')for(let x=40;x<1600;x+=40)g.fillRect(x,y,3,3);
    if(style==='grid'||style==='ruled')g.fillRect(0,y,1600,1);
  }
  if(style==='grid')for(let x=40;x<1600;x+=40)g.fillRect(x,0,1,960);
  g.drawImage(ink,0,0);
  return out;
}

export function pagePDF(page,ink){
  const pdf=pdfWriter();
  pdf.add(page,ink);
  return pdf.finish();
}

export function pdfWriter(){
  const canvas=document.createElement('canvas');
  canvas.width=1720;canvas.height=1220;
  const g=canvas.getContext('2d');
  const chunks=[],offsets=[0],kids=[];
  let bytes=0;
  function write(s){chunks.push(s);bytes+=s.length}
  function object(id,body){
    offsets[id]=bytes;
    write(id+' 0 obj\n'+body+'\nendobj\n');
  }
  write('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  function flush(image=canvas,w=860,h=610){
    const id=3+kids.length*3;
    kids.push(id+' 0 R');
    const data=Uint8Array.from(atob(image.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0));
    const cmd='q ' + w + ' 0 0 ' + h + ' 0 0 cm /Sheet Do Q\n';
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Sheet '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>');
    object(id+1,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream');
    offsets[id+2]=bytes;
    write((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+data.length+' >>\nstream\n');
    write(data);write('\nendstream\nendobj\n');
  }
  function add(page,ink){
    function header(){
      g.fillStyle='white';g.fillRect(0,0,1720,1220);
      g.fillStyle='#191b20';g.font='46px Georgia,serif';
      g.fillText(page.title||'Untitled',60,78,1320);
      g.font='24px system-ui';g.fillText('KAI Vision   /   '+(kids.length+1),1440,78);
      g.font='28px system-ui';
    }
    header();
    let y=160;
    if(page.lines.length||!page.text.trim()){
      const paper=sheet(page,ink);
      g.drawImage(paper,60,130);
      paper.width=paper.height=0;
      y=1150;
    }
    function line(s){
      if(y>1170){flush();header();y=160}
      g.fillText(s,60,y,1600);y+=42;
    }
    if(page.text.trim())for(const paragraph of page.text.split('\n')){
      let row='';
      for(const word of paragraph.split(/(\s+)/)){
        if(row&&g.measureText(row+word).width>1600){line(row);row=''}
        if(g.measureText(word).width<=1600){row+=word;continue}
        for(const char of word){
          if(g.measureText(row+char).width>1600){line(row);row=''}
          row+=char;
        }
      }
      line(row);
    }
    flush();
  }
  function finish(){
    object(2,'<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>');
    const start=bytes;
    write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for(const n of offsets.slice(1))write(String(n).padStart(10,'0')+' 00000 n \n');
    write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
    canvas.width=canvas.height=0;
    return new Blob(chunks,{type:'application/pdf'});
  }
  return {add,addImage:flush,finish};
}
