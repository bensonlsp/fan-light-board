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
    glow.addColorStop(0,color);glow.addColorStop(.68,color);glow.addColorStop(.86,color+'cc');glow.addColorStop(1,color+'1c');
    g.fillStyle=glow;g.fillRect(0,0,pitch,pitch);
    const lum=(parseInt(color.slice(1,3),16)*.299+parseInt(color.slice(3,5),16)*.587+parseInt(color.slice(5,7),16)*.114)/255;
    if(lum>.42){
      const core=g.createRadialGradient(r,r,0,r,r,r*.58);
      core.addColorStop(0,'rgba(255,255,255,'+Math.min(.62,(lum-.32)*.85).toFixed(2)+')');
      core.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=core;g.fillRect(0,0,pitch,pitch);
    }
    stamps.set(color,c);return c;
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
    const px=Math.max(1,Math.floor(Math.min(height*l.scale/total*.92,scroll?width*.48:width/unit)));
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
    if(pixels[i+3]<80)continue;
    const color='#'+((1<<24)+(pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]).toString(16).slice(1);
    lg.drawImage(stamp(color),(i/4%tw)*pitch,Math.floor(i/4/tw)*pitch);
  }
  const lettersGlow=surface(Math.max(1,Math.round(letters.width/4)),Math.max(1,Math.round(letters.height/4)));
  const gg=lettersGlow.getContext('2d');gg.imageSmoothingEnabled=true;
  gg.drawImage(letters,0,0,lettersGlow.width,lettersGlow.height);
  const rainbow=board.effect==='rainbow'?surface(letters.width,letters.height):null;
  const encore=board.effect==='encore';
  let particles=null,pStamps=null;
  if(encore){
    const pColors=['#ff86c8','#6bf2ff','#ffe26b','#ffffff'];
    const ps=Math.max(10,Math.round(Math.min(canvas.width,canvas.height)*.032));
    pStamps=pColors.map(col=>[0,1,2].map(kind=>{
      const c=surface(ps,ps),pg=c.getContext('2d'),m=ps/2;
      const halo=pg.createRadialGradient(m,m,0,m,m,m);
      halo.addColorStop(0,col);halo.addColorStop(.45,col+'aa');halo.addColorStop(1,col+'00');
      pg.fillStyle=halo;pg.fillRect(0,0,ps,ps);
      pg.fillStyle='#ffffff';pg.beginPath();
      if(kind===0){
        for(let i=0;i<8;i++){const a=i*Math.PI/4,rad=i%2?m*.2:m*.72;pg[i?'lineTo':'moveTo'](m+Math.cos(a)*rad,m+Math.sin(a)*rad)}
      }else if(kind===1){
        for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,rad=i%2?m*.26:m*.62;pg[i?'lineTo':'moveTo'](m+Math.cos(a)*rad,m+Math.sin(a)*rad)}
      }else{
        const s=m*.42;pg.moveTo(m,m+s*.95);
        pg.bezierCurveTo(m-s*1.4,m+s*.05,m-s*1.2,m-s*1.05,m,m-s*.3);
        pg.bezierCurveTo(m+s*1.2,m-s*1.05,m+s*1.4,m+s*.05,m,m+s*.95);
      }
      pg.closePath();pg.fill();return c;
    }));
    let seed=(canvas.width*73856093 ^ canvas.height*19349663 ^ board.lines.map(l=>l.text).join('').length*83492791)>>>0;
    const rng=()=>{seed=(seed+0x6d2b79f5)|0;let z=Math.imul(seed^(seed>>>15),1|seed);z^=z+Math.imul(z^(z>>>7),61|z);return ((z^(z>>>14))>>>0)/4294967296};
    particles=Array.from({length:28},(_,i)=>{
      const edge=i<18;
      let px=rng(),py=rng();
      if(edge){
        if(rng()<.5)py=rng()<.5?rng()*.24:.76+rng()*.24;
        else px=rng()<.5?rng()*.22:.78+rng()*.22;
      }
      return {x:px,y:py,vx:(rng()-.5)*.055,vy:-(.035+rng()*.075),sway:.012+rng()*.02,kind:i%3,color:i%4,phase:rng()*6.283,rate:2.4+rng()*3.2,scale:.55+rng()*.75};
    });
  }
  const ctx=canvas.getContext('2d');
  return t=>{
    const sec=t/1000,tempo=.5+board.speed*.17;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    let burst=0,pulse=.5+.5*Math.sin(sec*tempo*4.2),flicker=1,glowAlpha=.26;
    if(encore){
      const bp=3.2/tempo,ph=((sec%bp)+bp)%bp/bp;
      burst=ph<.035?(1-ph/.035):ph>.05&&ph<.09?(1-(ph-.05)/.04)*.75:0;
      const fw=Math.sin(sec*tempo*23)*Math.sin(sec*tempo*37.3);
      flicker=fw>.88?.78:1;
      glowAlpha=.38+pulse*.42+burst*.55;
      // Subtle concert light-stick color wave along bottom and top edges.
      const barH=Math.max(4,Math.round(canvas.height*.032)),shift=(sec*tempo*120)%canvas.width;
      const wave=ctx.createLinearGradient(-shift,0,canvas.width*2-shift,0);
      const stops=['#ff6ec7','#5ceeff','#b580ff','#ffe169','#ff6ec7','#5ceeff','#b580ff','#ffe169','#ff6ec7'];
      stops.forEach((c,i)=>wave.addColorStop(i/(stops.length-1),c));
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=.24+pulse*.14+burst*.25;
      ctx.fillStyle=wave;
      ctx.fillRect(0,canvas.height-barH,canvas.width,barH);
      ctx.globalAlpha=.14+pulse*.09+burst*.18;
      ctx.fillRect(0,0,canvas.width,Math.max(2,Math.round(barH*.6)));
      if(burst>.01){
        const flash=ctx.createRadialGradient(canvas.width/2,canvas.height/2,canvas.height*.08,canvas.width/2,canvas.height/2,Math.max(canvas.width,canvas.height)*.65);
        flash.addColorStop(0,'rgba(255,255,255,'+(burst*.18).toFixed(3)+')');
        flash.addColorStop(1,'rgba(255,150,210,0)');
        ctx.globalAlpha=1;ctx.fillStyle=flash;ctx.fillRect(0,0,canvas.width,canvas.height);
      }
      ctx.restore();
    }
    for(const f of figures){
      const bob=board.bounce?Math.round(Math.sin(sec*tempo*3+f.side)*1.2):0;
      ctx.drawImage(f.c,f.x*pitch,(f.y+bob)*pitch);
    }
    if(board.effect==='blink'){
      const bph=((sec*tempo)%1+1)%1;
      if(bph>.64)return;
      glowAlpha=bph<.16?.95-(bph/.16)*.65:.28;
    }
    let layer=letters,glowLayer=lettersGlow;
    if(rainbow){
      const r=rainbow.getContext('2d');r.clearRect(0,0,rainbow.width,rainbow.height);r.drawImage(letters,0,0);
      r.globalCompositeOperation='source-in';
      const grad=r.createLinearGradient(0,0,rainbow.width,0);
      for(let i=0;i<=6;i++)grad.addColorStop(i/6,'hsl('+((sec*tempo*78+i*60)%360)+' 100% 66%)');
      r.fillStyle=grad;r.fillRect(0,0,rainbow.width,rainbow.height);r.globalCompositeOperation='source-over';layer=rainbow;glowLayer=rainbow;glowAlpha=.42;
    }
    ctx.save();ctx.beginPath();ctx.rect(left*pitch,top*pitch,width*pitch,height*pitch);ctx.clip();
    const cycle=tw+Math.ceil(width*.2),offset=scroll?Math.floor(sec*tempo*16)%cycle:0;
    const drawText=(img,alpha,op)=>{
      ctx.save();ctx.globalAlpha=alpha;if(op)ctx.globalCompositeOperation=op;
      ctx.drawImage(img,(left-offset)*pitch,top*pitch,letters.width,letters.height);
      if(scroll)ctx.drawImage(img,(left-offset+cycle)*pitch,top*pitch,letters.width,letters.height);
      ctx.restore();
    };
    drawText(glowLayer,Math.min(1,glowAlpha*flicker),'lighter');
    drawText(layer,flicker);
    if(encore && burst>.05)drawText(glowLayer,burst*.65,'lighter');
    ctx.restore();
    if(encore && particles){
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(const p of particles){
        const u=sec*tempo;
        const px=(((p.x+p.vx*u+Math.sin(u*1.7+p.phase)*p.sway)%1)+1)%1*canvas.width;
        const py=(((p.y+p.vy*u)%1)+1)%1*canvas.height;
        const twk=.5+.5*Math.sin(u*p.rate+p.phase);
        const alpha=Math.min(1,(.18+twk*.78)*(1+burst*.5));
        if(alpha<.08)continue;
        const img=pStamps[p.color][p.kind],sz=img.width*p.scale*(.8+twk*.35+burst*.25);
        ctx.globalAlpha=alpha;
        ctx.drawImage(img,px-sz/2,py-sz/2,sz,sz);
      }
      ctx.restore();
    }
  };
}
