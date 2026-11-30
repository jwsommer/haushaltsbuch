/* Offline-Betrieb: App-Dateien werden auf dem Gerät zwischengespeichert. */
const VERSION='hb-1.0.0';
const SHELL=['./','index.html','app.js','store.js','config.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
const OCR=['vendor/tesseract.min.js','vendor/worker.min.js','vendor/tesseract-core-simd-lstm.wasm.js','vendor/tesseract-core-lstm.wasm.js','vendor/lang/deu.traineddata.gz'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==VERSION&&k!=='hb-ocr'&&k!=='hb-fonts')await caches.delete(k);
    await self.clients.claim();
    /* Texterkennung im Hintergrund vorladen, damit der Scan auch offline geht */
    const c=await caches.open('hb-ocr');
    for(const u of OCR){try{if(!(await c.match(u))){const r=await fetch(u);if(r.ok)await c.put(u,r)}}catch(err){}}
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    if(url.pathname.includes('/vendor/')){
      e.respondWith(caches.open('hb-ocr').then(async c=>{const hit=await c.match(req,{ignoreSearch:true});if(hit)return hit;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}));
      return;
    }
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
