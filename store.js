/* Lokaler Datenspeicher (IndexedDB). Abgleich zwischen Geräten per Sicherungsdatei (Sichern/Laden).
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
