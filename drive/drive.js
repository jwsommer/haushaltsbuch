/* Drive-Ordner laden: lädt einen Google-Drive-Ordner mit allen Unterordnern
   in einen Ordner auf dem Gerät (oder, wo das nicht geht, als ZIP-Datei). */
'use strict';
const VERSION='1.0.0';
const SCOPE='https://www.googleapis.com/auth/drive.readonly';
const API='https://www.googleapis.com/drive/v3';
const FOLDER='application/vnd.google-apps.folder';
const SHORTCUT='application/vnd.google-apps.shortcut';
const PARALLEL=3;
const $=s=>document.querySelector(s);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* Google-Dateien gibt es nicht als Datei, sie werden umgewandelt */
const PDF=['application/pdf','.pdf'];
const EXPORT={
  'application/vnd.google-apps.document':{office:['application/vnd.openxmlformats-officedocument.wordprocessingml.document','.docx'],pdf:PDF},
  'application/vnd.google-apps.spreadsheet':{office:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.xlsx'],pdf:PDF},
  'application/vnd.google-apps.presentation':{office:['application/vnd.openxmlformats-officedocument.presentationml.presentation','.pptx'],pdf:PDF},
  'application/vnd.google-apps.drawing':{office:['image/png','.png'],pdf:PDF},
  'application/vnd.google-apps.jam':{office:PDF,pdf:PDF},
};
const KIND={'application/vnd.google-apps.form':'Google-Formular','application/vnd.google-apps.site':'Google Sites','application/vnd.google-apps.map':'Google My Maps','application/vnd.google-apps.script':'Apps Script','application/vnd.google-apps.fusiontable':'Fusion Table'};

/* ---------- Anzeige-Hilfen ---------- */
const show=(id,on=true)=>{$(id).hidden=!on};
const fmtBytes=n=>{if(n==null)return '–';const u=['B','KB','MB','GB','TB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return (i?n.toFixed(n<10?1:0):n)+' '+u[i]};
const fmtNum=n=>n.toLocaleString('de-DE');
const fmtTime=s=>{if(!isFinite(s))return '–';s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h} h ${m} min`:m?`${m} min`:`${s} s`};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function stats(el,items){$(el).innerHTML=items.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}
function fail(e){console.error(e);const b=$('#err');b.textContent=e.message||String(e);b.hidden=false;b.scrollIntoView({behavior:'smooth',block:'nearest'})}
function clearFail(){$('#err').hidden=true}
function screen(name){for(const s of ['setup','login','pick','plan','run','done'])show('#'+s,s===name);clearFail();scrollTo(0,0)}

/* ---------- Anmeldung (Google Identity Services) ---------- */
const store={get cid(){return localStorage.getItem('dd.clientId')||''},set cid(v){v?localStorage.setItem('dd.clientId',v):localStorage.removeItem('dd.clientId')}};
let token=null,tokenExp=0,tokenClient=null,pending=null,reloginWait=null;

function gisReady(){
  return new Promise((res,rej)=>{const t0=Date.now();(function w(){
    if(window.google?.accounts?.oauth2)return res();
    if(Date.now()-t0>15000)return rej(new Error('Die Google-Anmeldung konnte nicht geladen werden. Besteht eine Internetverbindung?'));
    setTimeout(w,100)})()});
}
async function signIn(prompt){
  await gisReady();
  if(!tokenClient)tokenClient=google.accounts.oauth2.initTokenClient({client_id:store.cid,scope:SCOPE,
    callback:r=>pending&&pending.ok(r),error_callback:e=>pending&&pending.fail(e)});
  return new Promise((res,rej)=>{
    pending={
      ok:r=>{pending=null;if(r.error)return rej(new Error(authMsg(r.error,r.error_description)));
        if(!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE))return rej(new Error('Bitte bei der Anmeldung den Zugriff auf Google Drive erlauben (Häkchen setzen).'));
        token=r.access_token;tokenExp=Date.now()+(Number(r.expires_in||3600)-120)*1000;res()},
      fail:e=>{pending=null;const err=new Error(e.type==='popup_closed'?'Das Anmeldefenster wurde geschlossen.':e.type==='popup_failed_to_open'?'Das Anmeldefenster konnte nicht geöffnet werden.':(e.message||e.type));err.type=e.type;rej(err)}
    };
    tokenClient.requestAccessToken({prompt});
  });
}
function authMsg(code,desc){
  if(code==='access_denied')return 'Der Zugriff wurde nicht erlaubt.';
  if(/client|origin/i.test(code+' '+(desc||'')))return 'Google lehnt die Client-ID ab. Prüfe die Client-ID und die eingetragene JavaScript-Quelle ('+location.origin+').';
  return 'Anmeldung fehlgeschlagen: '+(desc||code);
}
/* liefert ein gültiges Token; ist es abgelaufen, wird still erneuert oder per Knopf nachgefragt */
async function ensureToken(){
  while(!token||Date.now()>tokenExp){
    if(run?.abort.signal.aborted)throw new DOMException('abgebrochen','AbortError');
    if(!reloginWait)reloginWait=(async()=>{
      // erst still erneuern; klappt das nicht (Fenster blockiert), per Knopf
      try{await Promise.race([signIn(''),sleep(20000).then(()=>{throw new Error('Zeitüberschreitung')})])}catch(e){
        show('#relogin');
        await new Promise(res=>{
          $('#reloginBtn').onclick=async()=>{try{await signIn('');res()}catch(err){fail(err)}};
          run?.abort.signal.addEventListener('abort',res,{once:true});
        });
        show('#relogin',false);
      }
    })().finally(()=>{reloginWait=null});
    await reloginWait;
  }
  return token;
}

/* ---------- Drive-Zugriff ---------- */
function isRateLimit(j){return (j?.error?.errors||[]).some(x=>/rateLimit|RateLimit|backendError/.test(x.reason||''))}
async function gfetch(url,tries=0){
  const t=await ensureToken();
  let r;
  try{r=await fetch(url,{headers:{Authorization:'Bearer '+t},signal:run?.abort.signal})}
  catch(e){
    if(e.name==='AbortError')throw e;
    if(tries<6){await sleep(Math.min(30000,1000*2**tries));return gfetch(url,tries+1)}
    throw new Error('Keine Verbindung zu Google Drive ('+e.message+')');
  }
  if(r.ok)return r;
  let j=null;try{j=await r.json()}catch{}
  if(r.status===401&&tries<3){tokenExp=0;return gfetch(url,tries+1)}
  if((r.status===429||r.status>=500||(r.status===403&&isRateLimit(j)))&&tries<7){await sleep(Math.min(60000,1000*2**tries+Math.random()*1000));return gfetch(url,tries+1)}
  const reason=j?.error?.errors?.[0]?.reason||'';
  let msg=j?.error?.message||('HTTP '+r.status);
  if(reason==='exportSizeLimitExceeded')msg='Zu groß zum Umwandeln (Google erlaubt höchstens 10 MB). Bitte in Drive selbst herunterladen.';
  else if(reason==='cannotDownloadFile'||reason==='cannotExportFile')msg='Der Besitzer hat das Herunterladen gesperrt.';
  else if(reason==='cannotDownloadAbusiveFile')msg='Google hat die Datei als schädlich markiert.';
  else if(r.status===404)msg='Nicht gefunden oder kein Zugriff.';
  const err=new Error(msg);err.status=r.status;throw err;
}
const q=o=>Object.entries(o).filter(([,v])=>v!=null).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
async function list(query,driveId,fields='id,name,mimeType,size,modifiedTime,driveId,shortcutDetails'){
  const out=[];let pageToken;
  do{
    const r=await gfetch(`${API}/files?`+q({q:query,pageSize:1000,pageToken,fields:`nextPageToken,files(${fields})`,
      supportsAllDrives:true,includeItemsFromAllDrives:true,corpora:driveId?'drive':'user',driveId:driveId||null,orderBy:'folder,name'}));
    const j=await r.json();out.push(...j.files);pageToken=j.nextPageToken;
  }while(pageToken);
  return out;
}
const children=(id,driveId,onlyFolders)=>list(`'${id}' in parents and trashed=false`+(onlyFolders?` and (mimeType='${FOLDER}' or (mimeType='${SHORTCUT}'))`:''),driveId);
async function getMeta(id){
  const r=await gfetch(`${API}/files/${encodeURIComponent(id)}?`+q({supportsAllDrives:true,fields:'id,name,mimeType,driveId,shortcutDetails'}));
  return r.json();
}

/* ---------- Ordner durchsuchen (Auswahl) ---------- */
let crumbs=[];      // [{id,name,driveId,virtual}]
let tab='browse';
const ROOTS=[{id:'root',name:'Meine Ablage'},{id:':shared',name:'Für mich freigegeben',virtual:true},{id:':drives',name:'Geteilte Ablagen',virtual:true}];

async function browse(stack){
  crumbs=stack;
  const ul=$('#folders');ul.innerHTML='<li class="empty">Wird geladen …</li>';
  $('#crumbs').innerHTML='';
  if(!stack.length){
    renderFolders(ROOTS.map(r=>({...r,mimeType:FOLDER,isRoot:true})));
    $('#takeHere').disabled=true;return;
  }
  const c=$('#crumbs');
  const home=document.createElement('button');home.type='button';home.textContent='Start';home.onclick=()=>browse([]);c.append(home);
  stack.forEach((s,i)=>{const sep=document.createElement('span');sep.textContent='›';c.append(sep);
    const b=document.createElement('button');b.type='button';b.textContent=s.name;b.onclick=()=>browse(stack.slice(0,i+1));c.append(b)});
  const top=stack[stack.length-1];
  $('#takeHere').disabled=!!top.virtual;
  try{
    if(top.driveId===undefined&&!top.virtual&&top.id!=='root')top.driveId=(await getMeta(top.id)).driveId||null;
    let items;
    if(top.id===':shared')items=await list(`sharedWithMe and mimeType='${FOLDER}' and trashed=false`);
    else if(top.id===':drives'){
      const out=[];let pageToken;
      do{const r=await gfetch(`${API}/drives?`+q({pageSize:100,pageToken}));const j=await r.json();out.push(...(j.drives||[]));pageToken=j.nextPageToken}while(pageToken);
      items=out.map(d=>({id:d.id,name:d.name,mimeType:FOLDER,driveId:d.id,isDrive:true}));
    }else items=(await children(top.id,top.driveId,true)).filter(f=>f.mimeType===FOLDER||f.shortcutDetails?.targetMimeType===FOLDER);
    if(crumbs!==stack)return;  // inzwischen woanders hin gewechselt
    renderFolders(items);
  }catch(e){ul.innerHTML='';fail(e)}
}
function renderFolders(items){
  const ul=$('#folders');ul.innerHTML='';
  if(!items.length){ul.innerHTML='<li class="empty">Keine Unterordner. Du kannst diesen Ordner herunterladen.</li>';return}
  for(const f of items){
    const li=document.createElement('li'),b=document.createElement('button');b.type='button';
    b.innerHTML=`<span class="ic${f.isDrive||f.virtual?' drive':''}"></span><span class="nm">${esc(f.name)}</span><span class="mute">›</span>`;
    b.onclick=()=>{
      const sc=f.mimeType===SHORTCUT?f.shortcutDetails:null;
      browse([...crumbs,{id:sc?sc.targetId:f.id,name:f.name,driveId:sc?undefined:(f.driveId||null),virtual:f.virtual}]);
    };
    li.append(b);ul.append(li);
  }
}
function folderIdFromText(t){
  t=t.trim();
  const m=t.match(/\/folders\/([\w-]{10,})/)||t.match(/[?&]id=([\w-]{10,})/)||t.match(/^([\w-]{10,})$/);
  return m?m[1]:null;
}

/* ---------- Ordner einlesen (vollständige Dateiliste) ---------- */
let scan=null; // {root:{id,name,driveId}, tree, files, bytes, google, skipped}
async function doScan(root){
  const me=Symbol();scanToken=me;
  const res={root,tree:{name:root.name,dirs:[],files:[]},files:0,bytes:0,google:0,skipped:[],folders:0};
  const seen=new Set();
  async function walk(id,driveId,node,path){
    if(seen.has(id))return false;seen.add(id);
    if(driveId===undefined)driveId=(await getMeta(id)).driveId||null;   // Ziel einer Verknüpfung
    const items=await children(id,driveId,false);
    if(scanToken!==me)throw new Error('abgebrochen');
    res.folders++;
    $('#scanInfo').textContent=`Ordner wird durchsucht … ${fmtNum(res.folders)} Ordner, ${fmtNum(res.files)} Dateien, ${fmtBytes(res.bytes)}`;
    const sub=[];
    for(const f of items){
      let mime=f.mimeType,fid=f.id,size=f.size!=null?Number(f.size):null,dId=f.driveId||driveId;
      if(mime===SHORTCUT){
        const sc=f.shortcutDetails;if(!sc?.targetId){res.skipped.push(path+f.name+' (Verknüpfung ohne Ziel)');continue}
        mime=sc.targetMimeType;fid=sc.targetId;size=null;dId=undefined;
      }
      if(mime===FOLDER){const d={name:f.name,dirs:[],files:[]};node.dirs.push(d);sub.push([fid,dId,d,path+f.name+'/']);continue}
      if(mime.startsWith('application/vnd.google-apps.')){
        if(!EXPORT[mime]){res.skipped.push(path+f.name+' ('+(KIND[mime]||'Google-Format ohne Download')+')');continue}
        res.google++;
      }else if(size!=null)res.bytes+=size;
      node.files.push({id:fid,name:f.name,mime,size,mtime:f.modifiedTime});
      res.files++;
    }
    for(const s of sub)if(await walk(...s)===false)node.dirs.splice(node.dirs.indexOf(s[2]),1);  // Ordner schon über anderen Weg geladen
  }
  await walk(root.id,root.driveId,res.tree,'');
  return res;
}
let scanToken=null;

/* Dateinamen für Android-Speicher und ZIP gültig machen */
function safe(name,isDir){
  let n=String(name).replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]/g,'_').trim().replace(/[. ]+$/,'');
  if(!n||n==='.'||n==='..')n='_';
  if(n.length>150){const dot=isDir?-1:n.lastIndexOf('.');const ext=dot>0&&n.length-dot<=10?n.slice(dot):'';n=n.slice(0,150-ext.length)+ext}
  return n;
}
function unique(used,name,isDir){
  const k=name.toLowerCase();if(!used.has(k)){used.add(k);return name}
  const dot=isDir?-1:name.lastIndexOf('.');const base=dot>0?name.slice(0,dot):name,ext=dot>0?name.slice(dot):'';
  for(let i=2;;i++){const n=`${base} (${i})${ext}`;if(!used.has(n.toLowerCase())){used.add(n.toLowerCase());return n}}
}
/* Baum → flache Liste mit Pfaden, je nach gewähltem Format */
function flatten(tree,fmt){
  const dirs=[],files=[];
  (function go(node,path){
    const used=new Set();
    for(const f of node.files){
      const ex=EXPORT[f.mime];let name=safe(f.name,false),exportMime=null;
      if(ex){const [m,ext]=ex[fmt];exportMime=m;if(!name.toLowerCase().endsWith(ext))name+=ext}
      files.push({...f,path,name:unique(used,name,false),exportMime});
    }
    for(const d of node.dirs){const nm=unique(used,safe(d.name,true),true);const p=[...path,nm];dirs.push(p);go(d,p)}
  })(tree,[]);
  return {dirs,files};
}

/* ---------- Ziel 1: Ordner auf dem Gerät (File System Access) ---------- */
const canDir=()=>'showDirectoryPicker' in window&&window.self===window.top;
class DirTarget{
  constructor(root){this.root=root;this.cache=new Map()}
  dir(path){
    let p=Promise.resolve(this.root),key='';
    for(const part of path){
      key+='/'+part.toLowerCase();
      if(!this.cache.has(key)){const parent=p;this.cache.set(key,parent.then(h=>h.getDirectoryHandle(part,{create:true})))}
      p=this.cache.get(key);
    }
    return p;
  }
  async exists(f){
    try{const d=await this.dir(f.path);const file=await (await d.getFileHandle(f.name)).getFile();
      return f.size!=null&&!f.exportMime?file.size===f.size:file.size>0}catch{return false}
  }
  async write(f,resp,onBytes){
    const d=await this.dir(f.path);
    const fh=await d.getFileHandle(f.name,{create:true});
    const w=await fh.createWritable();
    try{
      const rd=resp.body.getReader();
      for(;;){const {done,value}=await rd.read();if(done)break;await w.write(value);onBytes(value.byteLength)}
      await w.close();
    }catch(e){try{await w.abort()}catch{}throw e}
  }
  async finish(){}
}

/* ---------- Ziel 2: ZIP-Datei(en) im Download-Ordner ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(buf,crc){for(let i=0;i<buf.length;i++)crc=CRC[(crc^buf[i])&255]^(crc>>>8);return crc}
const enc=new TextEncoder();
function dosTime(iso){const d=iso?new Date(iso):new Date();const y=Math.max(1980,d.getFullYear());
  return {time:(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date:((y-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate()}}
const ZIP_LIMIT=1.8*1024**3,ZIP_MAX_ENTRIES=60000;
class ZipTarget{
  constructor(base){this.base=base;this.part=1;this.saved=[];this.reset()}
  reset(){this.parts=[];this.central=[];this.offset=0;this.count=0;this.dirsDone=new Set()}
  entry(name,data,crc,size,mtime,isDir){
    const nb=enc.encode(name),{time,date}=dosTime(mtime);
    const h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);
    h.setUint16(10,time,true);h.setUint16(12,date,true);h.setUint32(14,crc,true);h.setUint32(18,size,true);h.setUint32(22,size,true);
    h.setUint16(26,nb.length,true);h.setUint16(28,0,true);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);
    c.setUint16(12,time,true);c.setUint16(14,date,true);c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);
    c.setUint16(28,nb.length,true);c.setUint32(38,isDir?0x10:0,true);c.setUint32(42,this.offset,true);
    this.parts.push(h.buffer,nb);if(data)this.parts.push(data);
    this.central.push(c.buffer,nb);
    this.offset+=30+nb.length+size;this.count++;
  }
  ensureDirs(path){let p='';for(const d of path){p+=d+'/';if(!this.dirsDone.has(p)){this.dirsDone.add(p);this.entry(this.base+'/'+p,null,0,0,null,true)}}}
  async exists(){return false}
  async write(f,resp,onBytes){
    const chunks=[];let crc=0xFFFFFFFF,size=0;
    const rd=resp.body.getReader();
    for(;;){const {done,value}=await rd.read();if(done)break;crc=crc32(value,crc);chunks.push(value);size+=value.byteLength;onBytes(value.byteLength)}
    if(size>=0xFFFFFFFF)throw new Error('Größer als 4 GB, das geht nur mit „Ordner auf dem Gerät“.');
    const data=new Blob(chunks);chunks.length=0;
    if(this.count&&(this.offset+size>ZIP_LIMIT||this.count>=ZIP_MAX_ENTRIES))this.flush();
    this.ensureDirs(f.path);
    this.entry(this.base+'/'+[...f.path,f.name].join('/'),data,(crc^0xFFFFFFFF)>>>0,size,f.mtime,false);
  }
  addEmptyDir(path){this.ensureDirs(path)}
  flush(){
    if(!this.count)return;
    let cs=0;for(const x of this.central)cs+=x.byteLength;
    const e=new DataView(new ArrayBuffer(22));
    e.setUint32(0,0x06054b50,true);e.setUint16(8,this.count,true);e.setUint16(10,this.count,true);e.setUint32(12,cs,true);e.setUint32(16,this.offset,true);
    const blob=new Blob([...this.parts,...this.central,e.buffer],{type:'application/zip'});
    const name=this.part===1?`${this.base}.zip`:`${this.base} - Teil ${this.part}.zip`;
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),10*60*1000);
    this.saved.push(name);this.part++;this.reset();
  }
  async finish(){
    // bei mehreren Teilen ab Teil 2 die Ordner erneut anlegen, damit jedes ZIP für sich vollständig ist
    if(this.count===0&&this.part===1)this.entry(this.base+'/',null,0,0,null,true);
    this.flush();
  }
}

/* ---------- Download ---------- */
let run=null;
let wakeLock=null;
async function keepAwake(on){
  try{
    if(on&&'wakeLock' in navigator&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}
    if(!on&&wakeLock){await wakeLock.release();wakeLock=null}
  }catch{}
}
document.addEventListener('visibilitychange',()=>{if(run&&document.visibilityState==='visible')keepAwake(true)});
addEventListener('beforeunload',e=>{if(run){e.preventDefault();e.returnValue=''}});

async function start(){
  const fmt=document.querySelector('input[name=fmt]:checked').value;
  const {dirs,files}=flatten(scan.tree,fmt);
  const base=safe(scan.root.name,true);
  let target;
  if(canDir()){
    let picked;
    try{picked=await showDirectoryPicker({id:'drive-laden',mode:'readwrite',startIn:'documents'})}
    catch(e){if(e.name==='AbortError')return;throw e}
    if(await picked.requestPermission?.({mode:'readwrite'})==='denied')throw new Error('Ohne Schreibrecht kann nichts gespeichert werden.');
    target=new DirTarget(await picked.getDirectoryHandle(base,{create:true}));
    target.where=picked.name+'/'+base;
  }else{target=new ZipTarget(base);target.where='Downloads'}
  const skipExisting=canDir()&&$('#skipExisting').checked;

  run={abort:new AbortController(),t0:Date.now(),done:0,loaded:0,skippedExisting:0,bytes:0,errors:[],active:new Map(),total:files.length,
       totalBytes:files.reduce((s,f)=>s+(f.exportMime||f.size==null?0:f.size),0)};
  screen('run');$('#runTitle').textContent=`„${scan.root.name}“ wird heruntergeladen …`;
  await keepAwake(true);
  const tick=setInterval(paint,500);paint();
  try{
    if(target instanceof DirTarget)for(const d of dirs){if(run.abort.signal.aborted)break;await target.dir(d)}
    else for(const d of dirs)target.addEmptyDir(d);
    let i=0;
    await Promise.all(Array.from({length:PARALLEL},async()=>{
      while(i<files.length&&!run.abort.signal.aborted){
        const f=files[i++];const label=[...f.path,f.name].join('/');
        run.active.set(f,label);
        try{
          if(skipExisting&&await target.exists(f)){run.skippedExisting++;if(f.size&&!f.exportMime)run.bytes+=f.size}
          else{await fetchInto(target,f);run.loaded++}
        }catch(e){if(e.name!=='AbortError'&&!run.abort.signal.aborted)run.errors.push(label+': '+(e.message||e))}
        run.active.delete(f);run.done++;
      }
    }));
    await target.finish();
  }catch(e){if(e.name!=='AbortError')run.errors.push('Abbruch: '+(e.message||e))}
  finally{clearInterval(tick);await keepAwake(false)}
  const r=run;run=null;
  finished(r,target);
}
async function fetchInto(target,f){
  const url=f.exportMime?`${API}/files/${f.id}/export?`+q({mimeType:f.exportMime})
                        :`${API}/files/${f.id}?`+q({alt:'media',supportsAllDrives:true});
  for(let attempt=0;;attempt++){
    let got=0;
    try{
      const resp=await gfetch(url);
      await target.write(f,resp,n=>{got+=n;run.bytes+=n});
      return;
    }catch(e){
      run.bytes-=got;
      if(e.name==='AbortError'||run.abort.signal.aborted||e.status||attempt>=2)throw e;
      await sleep(2000*(attempt+1));   // Verbindung abgerissen: Datei neu laden
    }
  }
}
function paint(){
  if(!run)return;
  const secs=(Date.now()-run.t0)/1000,speed=run.bytes/Math.max(secs,1);
  const pctBytes=run.totalBytes?run.bytes/run.totalBytes:0,pctFiles=run.total?run.done/run.total:1;
  const pct=run.totalBytes>0?Math.min(1,0.8*pctBytes+0.2*pctFiles):pctFiles;
  $('#bar').style.width=(pct*100).toFixed(1)+'%';
  const rest=speed>0&&run.totalBytes>run.bytes?(run.totalBytes-run.bytes)/speed:NaN;
  stats('#runStats',[[`${fmtNum(run.done)} / ${fmtNum(run.total)}`,'Dateien'],[fmtBytes(run.bytes),'von '+fmtBytes(run.totalBytes)],
    [fmtBytes(speed)+'/s','Geschwindigkeit'],[fmtTime(rest),'Restzeit (ca.)'],...(run.errors.length?[[fmtNum(run.errors.length),'Fehler']]:[])]);
  $('#cur').innerHTML=[...run.active.values()].map(l=>`<div>${esc(l)}</div>`).join('');
}
function finished(r,target){
  screen('done');
  const cancelled=r.abort.signal.aborted;
  const where=target instanceof ZipTarget?(target.saved.length>1?`als ${target.saved.length} ZIP-Dateien im Ordner <b>Downloads</b> (${target.saved.map(esc).join(', ')})`:target.saved.length?`als <b>${esc(target.saved[0])}</b> im Ordner <b>Downloads</b>`:'')
    :`im Ordner <b>${esc(target.where)}</b>`;
  $('#doneMsg').innerHTML=`<div class="msg ${cancelled||r.errors.length?'err':'ok'}">${cancelled?'Abgebrochen. ':r.errors.length?'Fertig, aber nicht alles hat geklappt. ':'Alles heruntergeladen. '}${where?'Gespeichert '+where+'.':''}${cancelled&&target instanceof DirTarget?'<br>Zum Fortsetzen denselben Ordner noch einmal laden und denselben Speicherort wählen – Vorhandenes wird übersprungen.':''}</div>`;
  stats('#doneStats',[[fmtNum(r.loaded),'heruntergeladen'],...(r.skippedExisting?[[fmtNum(r.skippedExisting),'schon vorhanden']]:[]),[fmtBytes(r.bytes),'Datenmenge'],[fmtNum(r.errors.length),'Fehler'],[fmtTime((Date.now()-r.t0)/1000),'Dauer']]);
  $('#errBox').hidden=!r.errors.length;$('#errList').innerHTML=r.errors.map(e=>`<li>${esc(e)}</li>`).join('');
  $('#skipBox').hidden=!scan.skipped.length;$('#skipList').innerHTML=scan.skipped.map(e=>`<li>${esc(e)}</li>`).join('');
}

/* ---------- Ablauf ---------- */
async function chooseFolder(root){
  screen('plan');
  $('#planTitle').textContent='„'+root.name+'“';
  show('#planStats',false);show('#planBody',false);
  $('#scanInfo').textContent='Ordner wird durchsucht …';
  try{
    scan=await doScan(root);
    $('#scanInfo').textContent=scan.files?'':'Dieser Ordner enthält keine Dateien.';
    stats('#planStats',[[fmtNum(scan.files),'Dateien'],[fmtNum(scan.folders-1),'Unterordner'],[fmtBytes(scan.bytes),'Größe'+(scan.google?' (ohne Google-Dateien)':'')],
      ...(scan.google?[[fmtNum(scan.google),'Google-Dokumente']]:[]),...(scan.skipped.length?[[fmtNum(scan.skipped.length),'nicht herunterladbar']]:[])]);
    show('#planStats');show('#planBody',scan.files>0);
    show('#optFmt',scan.google>0);
    if(canDir()){
      $('#targetHint').innerHTML='Nach „Herunterladen“ wählst du einen Ordner auf dem Tablet, z. B. <b>Documents</b>. Darin wird der Ordner <b>„'+esc(safe(root.name,true))+'“</b> angelegt. (Android erlaubt nicht die oberste Ebene des Speichers und nicht direkt „Download“ – lege dort ggf. einen Unterordner an.)';
      show('#skipLbl');
    }else{
      $('#targetHint').innerHTML='Dieser Browser kann nicht direkt in einen Ordner speichern. Der Ordner wird als <b>ZIP-Datei</b> in <b>Downloads</b> gespeichert (bei sehr großen Ordnern in mehreren Teilen). Am besten in <b>Chrome</b> öffnen.';
      show('#skipLbl',false);
    }
  }catch(e){if(e.message!=='abgebrochen'){fail(e);$('#scanInfo').textContent='Der Ordner konnte nicht gelesen werden.';show('#planBody');show('#start',false)}}
}

function boot(){
  $('#ver').textContent='Version '+VERSION;
  $('#origin').textContent=location.origin;
  if(!store.cid)return screen('setup');
  if(!token)return screen('login');
  screen('pick');browse(crumbs.length?crumbs:[]);
}

$('#saveCid').onclick=()=>{
  const v=$('#cid').value.trim();
  if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v))return fail(new Error('Das sieht nicht wie eine Client-ID aus. Sie endet auf .apps.googleusercontent.com.'));
  store.cid=v;tokenClient=null;boot();
};
$('#resetCid').onclick=()=>{if(run)return;$('#cid').value=store.cid;token=null;tokenClient=null;show('#who',false);screen('setup')};
$('#signin').onclick=async()=>{
  try{await signIn('select_account');}catch(e){return fail(e)}
  show('#who');$('#whoTxt').textContent='Mit Google angemeldet';
  try{const r=await gfetch(`${API}/about?fields=user(emailAddress)`);const j=await r.json();$('#whoTxt').textContent='Angemeldet als '+j.user.emailAddress}catch{}
  boot();
};
$('#logout').onclick=()=>{
  if(run)return;
  if(token&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(token,()=>{});
  token=null;tokenExp=0;crumbs=[];show('#who',false);boot();
};
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{
  tab=b.dataset.tab;document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-current',x===b));
  show('#tabBrowse',tab==='browse');show('#tabLink',tab==='link');
});
$('#takeHere').onclick=()=>{const top=crumbs.at(-1);if(top&&!top.virtual)chooseFolder(top)};
$('#takeLink').onclick=async()=>{
  clearFail();
  const id=folderIdFromText($('#link').value);
  if(!id)return fail(new Error('Im Link wurde keine Ordner-ID gefunden.'));
  try{
    let m=await getMeta(id);
    if(m.mimeType===SHORTCUT&&m.shortcutDetails)m=await getMeta(m.shortcutDetails.targetId);
    if(m.mimeType!==FOLDER)return fail(new Error('Der Link zeigt auf eine Datei, nicht auf einen Ordner.'));
    chooseFolder({id:m.id,name:m.name,driveId:m.driveId});
  }catch(e){fail(e)}
};
$('#link').onkeydown=e=>{if(e.key==='Enter')$('#takeLink').click()};
$('#back').onclick=()=>{scanToken=null;screen('pick')};
$('#start').onclick=()=>start().catch(e=>{run=null;keepAwake(false);fail(e)});
$('#cancel').onclick=()=>{if(run&&confirm('Download wirklich abbrechen?'))run.abort.abort()};
$('#again').onclick=()=>{show('#start');screen('pick');browse(crumbs)};
boot();
