/* Offline-Betrieb: App-Dateien werden auf dem Gerät zwischengespeichert. */
const VERSION='hb-1.4.0';
const SHELL=['./','index.html','app.js','store.js','config.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==VERSION&&k!=='hb-fonts')await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  /* das Drive-Tool unter drive/ hat nichts mit dem Haushaltsbuch-Speicher zu tun */
  if(url.href.startsWith(new URL('drive/',self.registration.scope).href))return;
  if(url.origin===location.origin){
    /* erst Netz (für Updates), ohne Netz aus dem Zwischenspeicher */
    e.respondWith((async()=>{
      const c=await caches.open(VERSION);
      try{
        const r=await fetch(req,{cache:'no-cache'});
        if(r.ok)c.put(req.mode==='navigate'?'index.html':req,r.clone());
        return r;
      }catch(err){
        return (await c.match(req,{ignoreSearch:true}))||(req.mode==='navigate'?await c.match('index.html'):undefined)||Response.error();
      }
    })());
    return;
  }
  if(url.host==='fonts.googleapis.com'||url.host==='fonts.gstatic.com'){
    e.respondWith(caches.open('hb-fonts').then(async c=>{const hit=await c.match(req);if(hit)return hit;try{const r=await fetch(req);c.put(req,r.clone());return r}catch(err){return Response.error()}}));
  }
});
