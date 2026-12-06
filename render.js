const FONT = '900 1px "Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP","Noto Sans JP","Meiryo","PingFang HK",sans-serif';
function surface(w,h){
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}
function cropSprite({grid,palette}){
  let left=32, right=-1, top=32, bottom=-1;
  grid.forEach((row,y)=>{
    for(let x=0;x<row.length;x++){
      if(row[x]==='.')continue;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  });
  return {rows:grid.slice(top,bottom+1).map(row=>row.slice(left,right+1)),palette};
}
const croppedSprites=Object.fromEntries(Object.entries(SPRITES).map(([key,s])=>[key,cropSprite(s)]));

// Rasterize text once per layout. Each resulting lit LED is painted into a cached layer.
function layout(canvas,board){
  const w=Math.max(1,canvas.clientWidth), h=Math.max(1,canvas.clientHeight);
  const ratio=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
  const pitch=Math.max(1,Math.round(Math.min(canvas.width,canvas.height)/({small:114,medium:92,large:76}[board.density])));
  const W=Math.floor(canvas.width/pitch), H=Math.floor(canvas.height/pitch);
  const portrait=h>w, slots=[board.left,board.right], active=slots.filter(Boolean);
  const stamps=new Map();
  function stamp(color){
    if(stamps.has(color)) return stamps.get(color);
    const c=surface(pitch,pitch),g=c.getContext('2d'),r=pitch/2;
    const glow=g.createRadialGradient(r,r,0,r,r,r);
    glow.addColorStop(0,color);glow.addColorStop(.64,color);glow.addColorStop(.82,color+'bc');glow.addColorStop(1,color+'18');
    g.fillStyle=glow;g.fillRect(0,0,pitch,pitch);stamps.set(color,c);return c;
  }
  const figures=[];
  let left=2,right=W-2,top=2,bottom=H-2;
  slots.forEach((key,side)=>{
    if(!key)return;
    const {rows,palette}=croppedSprites[key];
    const zoneW=portrait ? W*(active.length===1?.92:.46) : W*.25;
    const zoneH=H*(portrait?.34:.78);
    const fit=Math.min(zoneW/rows[0].length,zoneH/rows.length);
    const scale=fit*Math.min(1,board.spriteSize*.97);
    const cols=Math.max(1,Math.floor(rows[0].length*scale));
    const countY=Math.max(1,Math.floor(rows.length*scale));
    const c=surface(cols*pitch,countY*pitch),g=c.getContext('2d');
    // Sample the cropped artwork onto whole LEDs, including fractional enlargements.
    for(let dy=0;dy<countY;dy++){
      const row=rows[Math.floor((dy+.5)*rows.length/countY)];
      for(let dx=0;dx<cols;dx++){
        const color=palette[row[Math.floor((dx+.5)*row.length/cols)]];
        if(color)g.drawImage(stamp(color),dx*pitch,dy*pitch);
      }
    }
    let x,y;
    if(portrait){
      const center=active.length===1?.5:(side===0?.25:.75);
      x=Math.round(W*center-cols/2);
      y=H-countY-Math.max(3,Math.round(H*.025));
      bottom=Math.round(H*.62);
    }else{
      const edge=Math.max(1,Math.round(W*.007));
      x=Math.round(side?W-edge-zoneW/2-cols/2:edge+zoneW/2-cols/2);
      y=Math.round((H-countY)/2);
      if(side)right=Math.floor(W-zoneW-edge)-1;else left=Math.ceil(zoneW+edge)+1;
    }
    figures.push({c,x,y,side});
  });
  const width=Math.max(1,right-left),height=Math.max(1,bottom-top), scroll=board.effect==='scroll';
  const measure=surface(1,1).getContext('2d');
  function font(px){return FONT.replace('1px',px+'px')}
  measure.font=font(64);
  const rows=[];
  board.lines.forEach(line=>{
    const chars=Array.from(line.text||' ');
    if(portrait && !scroll && line.wrap && chars.length>=4 && /[ぁ-鿿]/u.test(line.text) && width/Math.max(1,measure.measureText(line.text).width/64)<height*.36){
      const split=Math.ceil(chars.length/2);
      for(const part of [chars.slice(0,split),chars.slice(split)]) rows.push({...line,text:part.join('')});
    }else rows.push(line);
  });
  const total=rows.reduce((s,l)=>s+l.scale,0);
  const items=rows.map(l=>{
    const unit=Math.max(.1,measure.measureText(l.text).width/64);
    const px=Math.max(1,Math.floor(Math.min(height*l.scale/total*.89,scroll?width*.48:width/unit)));
    measure.font=font(px);
    const m=measure.measureText(l.text);
    measure.font=font(64);
    return {l,px,m,band:Math.max(px*.8,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)+Math.max(2,px*.12)};
  });
  const tw=scroll?Math.max(width,...items.map(a=>Math.ceil(a.m.width)+4)):width;
  const raw=surface(tw,height),g=raw.getContext('2d',{willReadFrequently:true});
  let y=(height-items.reduce((s,a)=>s+a.band,0))/2;
  for(const {l,px,m,band} of items){
    g.font=font(px);g.fillStyle=l.color;
    g.fillText(l.text,(tw-m.width)/2,y+(band+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    y+=band;
  }
  const pixels=g.getImageData(0,0,tw,height).data;
  const letters=surface(tw*pitch,height*pitch),lg=letters.getContext('2d');
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]<96)continue;
    const color='#'+((1<<24)+(pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]).toString(16).slice(1);
    lg.drawImage(stamp(color),(i/4%tw)*pitch,Math.floor(i/4/tw)*pitch);
  }
  const rainbow=board.effect==='rainbow'?surface(letters.width,letters.height):null;
  const ctx=canvas.getContext('2d');
  return t=>{
    const sec=t/1000,tempo=.5+board.speed*.17;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const f of figures){
      const bob=board.bounce?Math.round(Math.sin(sec*tempo*3+f.side)*1.2):0;
      ctx.drawImage(f.c,f.x*pitch,(f.y+bob)*pitch);
    }
    if(board.effect==='blink' && (sec*tempo)%1>.68)return;
    let layer=letters;
    if(rainbow){
      const r=rainbow.getContext('2d');r.clearRect(0,0,rainbow.width,rainbow.height);r.drawImage(letters,0,0);
      r.globalCompositeOperation='source-in';
      const grad=r.createLinearGradient(0,0,rainbow.width,0);
      for(let i=0;i<=6;i++)grad.addColorStop(i/6,'hsl('+((sec*tempo*70+i*60)%360)+' 100% 71%)');
      r.fillStyle=grad;r.fillRect(0,0,rainbow.width,rainbow.height);r.globalCompositeOperation='source-over';layer=rainbow;
    }
    ctx.save();ctx.beginPath();ctx.rect(left*pitch,top*pitch,width*pitch,height*pitch);ctx.clip();
    const cycle=tw+Math.ceil(width*.2),offset=scroll?Math.floor(sec*tempo*16)%cycle:0;
    ctx.drawImage(layer,(left-offset)*pitch,top*pitch);
    if(scroll)ctx.drawImage(layer,(left-offset+cycle)*pitch,top*pitch);
    ctx.restore();
  };
}
