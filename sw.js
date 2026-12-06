const prefix='fans-led:'+self.registration.scope+':';
const cacheName=prefix+'v3';
const assets=['index.html','style.css','app.js','render.js','sprites.js','sprites-preview.html','check-sprites.js','manifest.webmanifest','sw.js','icon.svg','icon-192.png','icon-512.png','README.md'];
const urls=new Set(assets.map(path=>new URL('./'+path,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...urls])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET')return;
  url.search='';
  const entry=new URL('index.html',self.registration.scope).href;
  const key=request.mode==='navigate'&&url.href===self.registration.scope?entry:url.href;
  if(urls.has(key))event.respondWith(caches.open(cacheName).then(cache=>cache.match(key)).then(hit=>hit||fetch(request)));
});
