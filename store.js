/* Lokaler Datenspeicher (IndexedDB) und Abgleich mit Google Drive.
   Jeder Datensatz trägt _m (Zeitpunkt der letzten Änderung). Gelöschte bleiben
   als Grabstein {id,_del:1,_m} erhalten, damit das Löschen auf allen Geräten ankommt.
   Beim Abgleich gewinnt je Datensatz die neuere Änderung. */
'use strict';
const Store=(()=>{
  const COLS=['items','purchases','expenses','recurring'];
  const empty=()=>({v:1,cols:Object.fromEntries(COLS.map(c=>[c,{}])),meta:{}});
  let data=empty(),last=0,saveT=null;const subs=[];
  const now=()=>{const t=Date.now();last=t>last?t:last+1;return last};
  function idb(){return new Promise((res,rej)=>{const r=indexedDB.open('haushaltsbuch',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
  async function idbGet(k){const d=await idb();return new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
  async function idbSet(k,v){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
  function norm(d){
    const o=empty();if(!d||typeof d!=='object')return o;
    for(const c of COLS){const s=d.cols&&d.cols[c];if(s&&typeof s==='object')for(const [id,r] of Object.entries(s))if(r&&typeof r==='object')o.cols[c][id]={...r,id}}
    if(d.meta&&typeof d.meta==='object')for(const [k,m] of Object.entries(d.meta))if(m&&typeof m==='object'&&'v' in m)o.meta[k]={v:m.v,_m:+m._m||0};
    return o;
  }
  async function load(){
    let d=null;
    try{d=await idbGet('data')}catch(e){}
    if(!d)try{d=JSON.parse(localStorage.getItem('hb-data')||'null')}catch(e){}
    data=norm(d);
  }
  function persist(){
    clearTimeout(saveT);
    saveT=setTimeout(async()=>{try{await idbSet('data',data)}catch(e){try{localStorage.setItem('hb-data',JSON.stringify(data))}catch(_){}}},150);
  }
  function changed(local){persist();for(const f of subs)f(local)}
  const strip=r=>{const {_m,_del,...x}=r;return x};
  return {
    load,
    onChange(f){subs.push(f)},
    list(c){return Object.values(data.cols[c]).filter(r=>!r._del).map(strip)},
    put(c,rec){data.cols[c][rec.id]={...strip(rec),_m:now()};changed(true)},
    del(c,id){data.cols[c][id]={id,_del:1,_m:now()};changed(true)},
    getMeta(k){return data.meta[k]?data.meta[k].v:undefined},
    /* m=0 für Startwerte, damit gespeicherte Daten von anderen Geräten immer gewinnen */
    setMeta(k,v,m){data.meta[k]={v,_m:m===0?0:now()};changed(true)},
    snapshot(){return data},
    isEmpty(){return COLS.every(c=>!Object.keys(data.cols[c]).length)&&!Object.values(data.meta).some(m=>m._m)},
    /* fremden Stand einmischen; liefert, ob sich lokal etwas geändert hat und ob der fremde Stand veraltet ist */
    merge(remote){
      const r=norm(remote);let local=false,upload=false;
      for(const c of COLS){
        const L=data.cols[c],R=r.cols[c];
        for(const id of new Set([...Object.keys(L),...Object.keys(R)])){
          const a=L[id],b=R[id];
          if(!b){upload=true;continue}
          if(!a||b._m>a._m){L[id]=b;local=true;continue}
          if(a._m>b._m)upload=true;
        }
      }
      for(const k of new Set([...Object.keys(data.meta),...Object.keys(r.meta)])){
        const a=data.meta[k],b=r.meta[k];
        if(!b){upload=true;continue}
        if(!a||b._m>a._m){data.meta[k]=b;local=true;continue}
        if(a._m>b._m)upload=true;
      }
      /* sehr alte Grabsteine aufräumen */
      const old=Date.now()-180*864e5;
      for(const c of COLS)for(const [id,x] of Object.entries(data.cols[c]))if(x._del&&x._m<old){delete data.cols[c][id];upload=true}
      for(const x of Object.values(data.cols).flatMap(o=>Object.values(o)))if(x._m>last)last=x._m;
      if(local)changed(false);else persist();
      return {local,upload};
    }
  };
})();

const Sync=(()=>{
  const SCOPE='https://www.googleapis.com/auth/drive.file';
  const FILE='haushaltsbuch-daten.json',FOLDER='Haushaltsbuch';
  const cfg=window.HB_CONFIG||{};
  let tokenClient=null,token=null,tokenExp=0,state='init',lastOk=0,errMsg='',running=false,again=false,timer=null,pending=null;
  const subs=[];
  const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
  try{const t=JSON.parse(ls.get('hb-token')||'null');if(t&&t.exp>Date.now()+60e3){token=t.t;tokenExp=t.exp}}catch(e){}
  lastOk=+ls.get('hb-lastsync')||0;
  const user=()=>ls.get('hb-user')||'';
  function set(s,m){state=s;errMsg=m||'';for(const f of subs)f()}
  function waitFor(test,ms){return new Promise(res=>{const t0=Date.now();(function p(){if(test())return res(true);if(Date.now()-t0>ms)return res(false);setTimeout(p,150)})()})}
  async function init(){
    if(!cfg.clientId){set('nocfg');return}
    if(!ls.get('hb-signedin')){set('signedout');return}
    if(!navigator.onLine){set('offline');return}
    if(token&&tokenExp>Date.now()+60e3){schedule(0);return}
    set('needauth');
  }
  async function getClient(){
    if(tokenClient)return tokenClient;
    const ok=await waitFor(()=>window.google&&google.accounts&&google.accounts.oauth2,8000);
    if(!ok)throw new Error('Die Google-Anmeldung lädt nicht. Bist du online?');
    tokenClient=google.accounts.oauth2.initTokenClient({client_id:cfg.clientId,scope:SCOPE,callback:()=>{},error_callback:()=>{}});
    return tokenClient;
  }
  /* muss direkt aus einem Fingertipp heraus aufgerufen werden, sonst blockt der Browser das Google-Fenster */
  function signIn(){
    if(!cfg.clientId){set('nocfg');return Promise.resolve(false)}
    return new Promise(async res=>{
      let c;try{c=await getClient()}catch(e){set('error',e.message);return res(false)}
      c.callback=async r=>{
        if(r&&r.access_token){
          token=r.access_token;tokenExp=Date.now()+(+r.expires_in||3600)*1000;
          ls.set('hb-token',JSON.stringify({t:token,exp:tokenExp}));ls.set('hb-signedin','1');
          if(!user())fetchUser();
          res(true);schedule(0);
        }else{set(ls.get('hb-signedin')?'needauth':'signedout');res(false)}
      };
      c.error_callback=e=>{set(ls.get('hb-signedin')?'needauth':'signedout',e&&e.type==='popup_failed_to_open'?'Das Google-Fenster wurde blockiert. Bitte Pop-ups erlauben.':'');res(false)};
      c.requestAccessToken({prompt:ls.get('hb-signedin')?'':'consent',login_hint:user()||undefined});
    });
  }
  async function fetchUser(){
    try{const r=await api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)');const j=await r.json();if(j.user){ls.set('hb-user',j.user.emailAddress||'');ls.set('hb-username',j.user.displayName||'');set(state)}}catch(e){}
  }
  function signOut(){
    try{if(token&&window.google)google.accounts.oauth2.revoke(token,()=>{})}catch(e){}
    token=null;tokenExp=0;for(const k of ['hb-token','hb-signedin','hb-user','hb-username','hb-fileid','hb-lastsync'])ls.set(k,null);
    lastOk=0;set('signedout');
  }
  class AuthErr extends Error{}
  async function api(url,opt={}){
    if(!token||tokenExp<Date.now()+30e3)throw new AuthErr();
    const r=await fetch(url,{...opt,headers:{...(opt.headers||{}),Authorization:'Bearer '+token}});
    if(r.status===401){token=null;ls.set('hb-token',null);throw new AuthErr()}
    if(!r.ok&&r.status!==404){let m='';try{m=(await r.json()).error.message}catch(e){}throw new Error('Google Drive meldet: '+(m||r.status))}
    return r;
  }
  const q=s=>encodeURIComponent(s);
  async function findOrCreate(){
    let id=ls.get('hb-fileid');
    if(id){const r=await api(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed&supportsAllDrives=true`);if(r.ok){const j=await r.json();if(!j.trashed)return {id}}id=null}
    let r=await api(`https://www.googleapis.com/drive/v3/files?q=${q(`name='${FILE}' and trashed=false`)}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&spaces=drive`);
    let j=await r.json();
    if(j.files&&j.files.length){ls.set('hb-fileid',j.files[0].id);return {id:j.files[0].id}}
    r=await api(`https://www.googleapis.com/drive/v3/files?q=${q(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)}&fields=files(id)&spaces=drive`);
    j=await r.json();let folder=j.files&&j.files[0]&&j.files[0].id;
    if(!folder){r=await api('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:FOLDER,mimeType:'application/vnd.google-apps.folder'})});folder=(await r.json()).id}
    const b='hb'+Math.random().toString(36).slice(2);
    const body=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name:FILE,parents:[folder],mimeType:'application/json'})}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(Store.snapshot())}\r\n--${b}--`;
    r=await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body});
    id=(await r.json()).id;ls.set('hb-fileid',id);return {id,fresh:true};
  }
  async function syncNow(){
    if(running){again=true;return}
    if(!cfg.clientId||!ls.get('hb-signedin'))return;
    if(!navigator.onLine){set('offline');return}
    if(!token||tokenExp<Date.now()+30e3){set('needauth');return}
    running=true;set('syncing');
    try{
      const f=await findOrCreate();
      if(!f.fresh){
        const r=await api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`,{cache:'no-store'});
        if(r.status===404){ls.set('hb-fileid',null);throw new Error('Die Datei in Google Drive fehlt. Bitte noch einmal synchronisieren.')}
        let remote=null;try{remote=await r.json()}catch(e){}
        const m=Store.merge(remote);
        if(m.upload||!remote)await api(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media&supportsAllDrives=true`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(Store.snapshot())});
      }
      lastOk=Date.now();ls.set('hb-lastsync',String(lastOk));set('ok');
    }catch(e){
      if(e instanceof AuthErr)set('needauth');
      else if(!navigator.onLine||e instanceof TypeError)set('offline');
      else set('error',e.message);
    }finally{running=false;if(again){again=false;schedule(500)}}
  }
  function schedule(ms){clearTimeout(timer);timer=setTimeout(syncNow,ms==null?1500:ms)}
  Store.onChange(local=>{if(local&&ls.get('hb-signedin'))schedule()});
  window.addEventListener('online',()=>schedule(0));
  window.addEventListener('offline',()=>{if(ls.get('hb-signedin'))set('offline')});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule(0)});
  setInterval(()=>{if(document.visibilityState==='visible'&&state==='ok')syncNow()},60e3);

  /* gemeinsame Daten: eine von jemand anderem geteilte Datei über die Google-Dateiauswahl öffnen */
  async function pickShared(){
    if(!cfg.apiKey||!cfg.appId)throw new Error('Das Teilen ist noch nicht eingerichtet (API-Schlüssel fehlt in config.js).');
    if(!token||tokenExp<Date.now()+30e3){const ok=await signIn();if(!ok)return false}
    if(!window.gapi){await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://apis.google.com/js/api.js';s.onload=res;s.onerror=()=>rej(new Error('Die Google-Dateiauswahl lädt nicht.'));document.head.appendChild(s)})}
    await new Promise(res=>gapi.load('picker',res));
    return new Promise(res=>{
      const view=new google.picker.DocsView(google.picker.ViewId.DOCS).setQuery(FILE).setIncludeFolders(true).setOwnedByMe(false);
      const p=new google.picker.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(cfg.apiKey).setAppId(cfg.appId).setLocale('de')
        .setTitle('Geteilte Datei „'+FILE+'“ auswählen')
        .setCallback(d=>{
          if(d.action===google.picker.Action.PICKED){const doc=d.docs[0];ls.set('hb-fileid',doc.id);res(true);schedule(0)}
          else if(d.action===google.picker.Action.CANCEL)res(false);
        }).build();
      p.setVisible(true);
    });
  }
  function useOwn(){ls.set('hb-fileid',null);schedule(0)}
  return {
    init,signIn,signOut,syncNow:()=>syncNow(),schedule,pickShared,useOwn,
    onChange(f){subs.push(f)},
    get state(){return state},get error(){return errMsg},get lastOk(){return lastOk},
    get user(){return user()},get userName(){return ls.get('hb-username')||''},get fileId(){return ls.get('hb-fileid')||''},
    get configured(){return !!cfg.clientId},get canShare(){return !!(cfg.apiKey&&cfg.appId)}
  };
})();
