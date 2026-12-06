'use strict';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const colors=['#ff93c7','#73efff','#ffe26d','#ffffff','#ba9eff'];
const line=(text,color=colors[0],scale=1,wrap=true)=>({text,color,scale,wrap});
const base={effect:'static',speed:5,bounce:false,density:'medium',left:'',right:'',spriteSize:1};
const presets=[
  {...base,name:'もう一回',lines:[line('もう一回'),line('YOASOBI',colors[1],.49,false)],effect:'encore',left:'guy',right:'cheer',bounce:true},
  {...base,name:'アンコール',lines:[line('アンコール!')],effect:'blink',left:'heart',right:'heart'},
  {...base,name:'YOASOBI',lines:[line('YOASOBI')],effect:'rainbow'},
  {...base,name:'ありがとう',lines:[line('ありがとう',colors[2])],effect:'scroll'},
  {...base,name:'大好き',lines:[line('大好き',colors[0])],left:'star',right:'heart'}
];
const clamp=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.min(max,Math.max(min,Number(n))):fallback;
const effects={static:'靜止',encore:'華麗安可',scroll:'走馬燈',blink:'閃爍',rainbow:'彩虹'};
const names={'':'無',guy:'眼鏡仔',cheer:'紫髮打氣',idle:'紫髮企姿',heart:'心心',star:'星星',stick:'應援棒'};
function clean(b={}){
  const lines=Array.isArray(b.lines)&&b.lines.length?b.lines:[line('もう一回')];
  return {...base,name:String(b.name??'新燈牌').slice(0,60),
    lines:lines.slice(0,3).map(l=>line(String(l?.text??'').slice(0,80),/^#[\da-f]{6}$/i.test(l?.color)?l.color:colors[0],clamp(l?.scale,.35,1.5,1),l?.wrap!==false)),
    effect:Object.hasOwn(effects,b.effect)?b.effect:'static',speed:Math.round(clamp(b.speed,1,10,5)),
    density:['small','medium','large'].includes(b.density)?b.density:'medium',bounce:!!b.bounce,
    left:Object.hasOwn(names,b.left)?b.left:'',right:Object.hasOwn(names,b.right)?b.right:'',
    spriteSize:clamp(b.spriteSize,.65,1.25,1)};
}
let boards=presets.map(clean), saved=true;
try{
  const arr=JSON.parse(localStorage.getItem('flb.v1'));
  if(Array.isArray(arr)&&arr.length){
    const oldNames=['再來一次','安可','YOASOBI','多謝你哋','最鍾意你'];
    boards=arr.map(raw=>{
      const board=clean(raw);
      const rawName=board.name;
      const preset=presets[oldNames.indexOf(board.name)];
      if(preset && board.lines[0].text===preset.lines[0].text)board.name=preset.name;
      if((rawName==='再來一次'||board.name==='もう一回') && board.lines[0].text==='もう一回' && board.left==='guy' && board.right==='cheer' && board.effect==='static')board.effect='encore';
      return board;
    });
  }
}catch{}
function save(){
  try{localStorage.setItem('flb.v1',JSON.stringify(boards));saved=true}catch{saved=false}
  if($('storage'))$('storage').textContent=saved?'':'瀏覽器未能儲存，請保持此頁開啟。';
}
save();
let index=Math.trunc(clamp(params.get('board'),0,boards.length-1,0)), editing=false, timer, frame;
const current=()=>boards[index];
const frozen=params.has('t')?clamp(params.get('t'),0,1e12,0):null;
function paint(){
  cancelAnimationFrame(frame);
  const b=current(), canvas=$(editing?'preview':'display');
  canvas.setAttribute('aria-label',b.lines.map(l=>l.text).join(' / '));
  const draw=layout(canvas,b);
  function tick(t){
    draw(frozen??t);
    if(frozen===null&&!document.hidden&&(b.effect!=='static'||b.bounce))frame=requestAnimationFrame(tick);
  }
  tick(performance.now());
}
function controls(){
  $('title').textContent=current().name;$('speed').value=current().speed;
  $('dots').replaceChildren(...boards.map((_,i)=>{const dot=document.createElement('i');dot.classList.toggle('on',i===index);return dot}));
  $('minus').disabled=current().speed<=1;$('plus').disabled=current().speed>=10;
}
function show(){
  $('controls').hidden=false;controls();clearTimeout(timer);
  timer=setTimeout(()=>$('controls').hidden=true,3200);
}
function goto(i){
  if(!Number.isInteger(i))return;
  index=((i%boards.length)+boards.length)%boards.length;
  controls();if(editing)form();paint();
}
function openEditor(){editing=true;$('controls').hidden=true;$('editor').hidden=false;$('stage').hidden=true;form();paint();$('done').focus()}
function closeEditor(){editing=false;$('editor').hidden=true;$('stage').hidden=false;paint();$('stage').focus()}
function addBoard(obj){boards.splice(index+1,0,clean(obj));save();goto(index+1)}
window.FLB={boards:()=>JSON.parse(JSON.stringify(boards)),goto,openEditor,closeEditor,addBoard};
function form(){
  const b=current(),root=$('settings');
  root.replaceChildren();
  function el(parent,tag,txt){
    const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;parent.append(node);return node;
  }
  function group(title){const f=el(root,'fieldset');el(f,'legend',title);return f}
  function row(parent){const r=el(parent,'div');r.className='row';return r}
  function btn(parent,title,fn){const n=el(parent,'button',title);n.onclick=fn;return n}
  function change(obj,key,val){obj[key]=val;save();controls();paint()}
  function input(p,label,obj,key,type){
    const n=el(el(p,'label',label),'input');n.type=type;
    if(type==='checkbox')n.checked=obj[key];else n.value=obj[key];
    if(type==='text')n.maxLength=key==='name'?60:80;
    n.oninput=()=>{change(obj,key,type==='checkbox'?n.checked:n.value);if(key==='name')selector.options[index].textContent=n.value||'未命名'};
    return n;
  }
  function select(p,label,choices,value,onchange){
    const n=el(el(p,'label',label),'select');
    for(const [k,v] of Object.entries(choices)){const opt=el(n,'option',v);opt.value=k}
    n.value=value;n.onchange=()=>onchange(n.value);return n;
  }
  const manage=group('燈牌清單');
  const selector=select(manage,'目前燈牌',boards.map((v,i)=>(i+1)+' · '+(v.name||'未命名')),index,v=>goto(+v));
  const actions=row(manage);
  btn(actions,'新增',()=>addBoard());btn(actions,'複製',()=>addBoard({...b,name:b.name+' 副本'}));
  btn(actions,'刪除',()=>{if(confirm('刪除這塊燈牌？')){boards.splice(index,1);save();goto(Math.min(index,boards.length-1))}}).disabled=boards.length===1;
  const order=row(manage);
  function move(dir){[boards[index],boards[index+dir]]=[boards[index+dir],b];save();goto(index+dir)}
  btn(order,'向前移',()=>move(-1)).disabled=index===0;
  btn(order,'向後移',()=>move(1)).disabled=index===boards.length-1;
  input(manage,'燈牌名稱',b,'name','text');
  const words=group('顯示文字');
  b.lines.forEach((l,i)=>{
    const part=el(words,'div');part.className='line';input(part,'第 '+(i+1)+' 行',l,'text','text');
    const r=row(part),picker=input(r,'字色',l,'color','color');
    colors.forEach(color=>{const n=btn(r,'',()=>{picker.value=color;change(l,'color',color)});n.className='sw';n.style.setProperty('--sw',color);n.setAttribute('aria-label','字色 '+color)});
    select(part,'文字大小',Object.fromEntries([...new Set([.49,.75,1,1.25,l.scale])].sort((a,b)=>a-b).map(v=>[v,Math.round(v*100)+'%'])),l.scale,v=>change(l,'scale',+v));
    input(part,'直屏自動換行',l,'wrap','checkbox');
    if(b.lines.length>1)btn(part,'移除這行',()=>{b.lines.splice(i,1);save();form();paint()});
  });
  btn(words,'＋ 加一行',()=>{b.lines.push(line('YOASOBI',colors[1],.75));save();form();paint()}).disabled=b.lines.length>=3;
  const fx=group('燈光效果');
  select(fx,'效果',effects,b.effect,v=>change(b,'effect',v));
  select(fx,'速度',Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,i+1])),b.speed,v=>change(b,'speed',+v));
  select(fx,'LED 大小',{small:'細',medium:'中',large:'大'},b.density,v=>change(b,'density',v));
  const cast=group('像素角色');
  select(cast,'左邊',names,b.left,v=>change(b,'left',v));select(cast,'右邊',names,b.right,v=>change(b,'right',v));
  select(cast,'角色大小',{0.65:'細',1:'中',1.25:'大'},b.spriteSize,v=>change(b,'spriteSize',+v));
  input(cast,'角色輕輕彈跳',b,'bounce','checkbox');
  btn(root,'還原五款預設燈牌',()=>{if(confirm('以五款預設燈牌取代目前清單？')){boards=presets.map(clean);save();goto(0)}});
  el(root,'p',saved?'':'瀏覽器未能儲存，請保持此頁開啟。').id='storage';
}
async function fullscreen(){
  const d=document.documentElement;
  if(document.fullscreenElement||document.webkitFullscreenElement)return;
  try{const fn=d.requestFullscreen||d.webkitRequestFullscreen;if(fn)await fn.call(d);else $('hint').textContent='iPhone 可加入主畫面，再從圖示開啟。'}catch{}
}
let lock,pending=false;
async function wake(){
  if(!navigator.wakeLock){$('hint').textContent='此瀏覽器未能保持亮屏，可調長自動鎖定時間。';return}
  if(lock||pending||document.hidden)return;
  pending=true;try{lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null,{once:true})}catch{}finally{pending=false}
}
let start;
$('stage').onpointerdown=e=>{start=[e.clientX,e.clientY];$('stage').setPointerCapture(e.pointerId)};
$('stage').onpointercancel=()=>start=null;
$('stage').onpointerup=e=>{
  if(!start)return;const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){goto(index+(dx<0?1:-1));return}
  if(Math.abs(dy)>32)return;
  if($('controls').hidden){fullscreen();wake();show()}else $('controls').hidden=true;
};
$('prev').onclick=()=>{goto(index-1);show()};$('next').onclick=()=>{goto(index+1);show()};
for(const [id,step] of [['plus',1],['minus',-1]])$(id).onclick=()=>{current().speed=clamp(current().speed+step,1,10,5);save();show();paint()};
$('full').onclick=()=>{fullscreen();wake();show()};$('edit').onclick=openEditor;$('done').onclick=closeEditor;
document.addEventListener('keydown',e=>{
  if(editing){if(e.key==='Escape')closeEditor();return}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();goto(index+(e.key==='ArrowLeft'?-1:1))}
  if((e.key===' '||e.key==='Enter')&&(!$('controls').contains(e.target))){e.preventDefault();show()}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){wake();paint()}else cancelAnimationFrame(frame)});
window.addEventListener('resize',paint);
if(params.get('edit')==='1')openEditor();else paint();
wake();
if(/^https?:$/.test(location.protocol)&&'serviceWorker' in navigator){
  try{navigator.serviceWorker.register('./sw.js').catch(()=>{})}catch{}
}
