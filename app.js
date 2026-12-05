'use strict';
const BASE_CATS=[
  {k:'obst',n:'Obst & Gemüse',c:'#2e9d4a'},
  {k:'back',n:'Brot & Backwaren',c:'#b7772b'},
  {k:'milch',n:'Milch & Käse',c:'#3b82c4'},
  {k:'fleisch',n:'Fleisch & Fisch',c:'#d2453a'},
  {k:'vorrat',n:'Vorrat & Konserven',c:'#c49a12'},
  {k:'tk',n:'Tiefkühl',c:'#24a7b8'},
  {k:'getraenke',n:'Getränke',c:'#7a52c7'},
  {k:'suess',n:'Süßes & Snacks',c:'#d4508f'},
  {k:'drogerie',n:'Drogerie & Haushalt',c:'#6a7a8c'},
  {k:'sonst',n:'Sonstiges',c:'#8a8f7c'}];
let CATS=[],CMAP={},customCats=[];
const PAL=['#0f8a6a','#a0522d','#5b6ee1','#b03a6f','#8e44ad','#2c7fb8','#b8860b','#d35400'];
const GUESS={
  obst:'apfel äpfel banane birne orange zitrone limette traube erdbeer beere kiwi mango ananas melone tomate gurke salat paprika zwiebel knoblauch kartoffel möhre karotte zucchini brokkoli blumenkohl spinat pilz champignon lauch porree avocado kohl kräuter petersilie basilikum ingwer radieschen sellerie obst gemüse',
  back:'brot brötchen toast baguette croissant brezel laugen semmel kuchen zwieback knäcke',
  milch:'milch käse joghurt quark butter sahne schmand frischkäse mozzarella gouda parmesan feta eier margarine kefir',
  fleisch:'fleisch hack hähnchen huhn pute rind schwein wurst salami schinken speck lachs fisch thunfisch garnelen bratwurst aufschnitt',
  vorrat:'nudeln spaghetti reis mehl zucker salz pfeffer öl essig senf ketchup mayo brühe tomatenmark dose bohnen linsen müsli haferflocken kaffee tee honig marmelade nutella gewürz backpulver hefe',
  tk:'tiefkühl tk pizza eis pommes fischstäbchen',
  getraenke:'wasser saft bier wein cola limo sprudel schorle sekt',
  suess:'schokolade chips kekse gummibärchen bonbon nüsse süß snack',
  drogerie:'zahnpasta zahnbürste shampoo duschgel seife deo klopapier toilettenpapier küchenrolle taschentücher spülmittel waschmittel müllbeutel windeln creme rasier tabs schwamm reiniger putzmittel alufolie frischhaltefolie'};
document.documentElement.lang='de';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CHECK='<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
const BIN='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/></svg>';

function rebuildCats(){
  CATS=[...BASE_CATS,...customCats.map((c,i)=>({k:c.k,n:c.n,c:PAL[i%PAL.length],own:true}))].map(c=>({...c,h:esc(c.n)})).sort((a,b)=>a.n.localeCompare(b.n,'de'));
  CMAP=Object.fromEntries(CATS.map(c=>[c.k,c]));
  const v=$('cat').value;
  $('cat').innerHTML='<option value="">Kategorie automatisch</option>'+CATS.map(c=>`<option value="${esc(c.k)}">${c.h}</option>`).join('');
  $('cat').value=CMAP[v]?v:'';
}

function guess(name){
  const n=name.toLowerCase();
  for(const k in GUESS){if(GUESS[k].split(' ').some(w=>n.includes(w)))return k}
  return 'sonst';
}

let items=[];let shops=[];let cur='';let editing=null;let hide=false;let confirming=false;let shopConfirm=false;let selecting=false;const sel=new Set();let addingShop=false;
let mode='local';let db=null;let col=null;let metaRef=null;let catsRef=null;let catConfirm=null;let lastDel=null;let toastT=null;
const DEFAULT_SHOPS=['Aldi','Edeka','dm','Biohof'];
try{hide=localStorage.getItem('ez-hide')==='1';cur=localStorage.getItem('ez-shop')||''}catch(e){}
$('hide').checked=hide;

/* Speicher: alles liegt auf dem Gerät (IndexedDB) und wird mit Google Drive abgeglichen, siehe store.js */
const DEFAULT_SHOP_IDS=['s-aldi','s-edeka','s-dm','s-biohof'];
function loadAll(){
  items=Store.list('items');
  const c=Store.getMeta('cats');customCats=Array.isArray(c)?c:[];rebuildCats();
  const s=Store.getMeta('shops');
  if(Array.isArray(s)&&s.length)shops=s;
  else{shops=DEFAULT_SHOPS.map((n,i)=>({id:DEFAULT_SHOP_IDS[i],name:n}));Store.setMeta('shops',shops,0)}
  purchases=Store.list('purchases');exps=Store.list('expenses');recs=Store.list('recurring');
  const k=Store.getMeta('kinds');kindsCustom=k&&typeof k==='object'?k:{};
}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
async function put(it){Store.put('items',it)}
async function drop(id){Store.del('items',id)}
async function saveCats(list){customCats=list;rebuildCats();Store.setMeta('cats',list)}
async function saveShops(list){shops=list;Store.setMeta('shops',list)}
function showErr(){}
function shop(){return shops.find(s=>s.id===cur)||shops[0]}
function mine(){const s=shop();return s?items.filter(x=>x.shop===s.id):[]}

function addItem(name,qty,cat){
  name=name.trim();if(!name||!shop())return;
  const ex=mine().find(x=>!x.done&&x.name.toLowerCase()===name.toLowerCase());
  if(ex&&!qty){flash(`${ex.name} steht schon auf der Liste`);return}
  put({id:newId(),shop:shop().id,name,qty:(qty||'').trim(),cat:cat||guess(name),done:false,t:Date.now()});
}
async function addShop(name){
  name=name.trim().slice(0,30);addingShop=false;
  if(!name){render();return}
  if(shops.some(s=>s.name.toLowerCase()===name.toLowerCase())){flash(`${name} gibt es schon`);render();return}
  const src=mine();const s={id:'s'+newId(),name};
  await saveShops([...shops,s]);
  pick(s.id);
  for(const x of src)await put({...x,id:newId(),shop:s.id,done:false});
  flash(`${name} angelegt, mit der Liste von vorher`);
}
function pick(id){cur=id;sel.clear();confirming=false;shopConfirm=false;editing=null;try{localStorage.setItem('ez-shop',id)}catch(e){}render()}

function parseQ(q){
  const m=String(q||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if(!q)return{n:1,u:'',ok:true};
  return m?{n:parseFloat(m[1].replace(',','.')),u:m[2],ok:true}:{ok:false};
}
function stepOf(u){return /^(g|ml|gramm)$/i.test(u)?100:1}
function fmtQ(n,u){if(n===1&&!u)return'';return String(Math.round(n*100)/100).replace('.',',')+(u?' '+u:'')}
function qctl(x){
  const id=esc(x.id);
  if(editing&&editing.id===x.id)return `<div class="q"><input id="qedit" data-id="${id}" value="${esc(editing.val)}" aria-label="Menge für ${esc(x.name)}" maxlength="20" enterkeyhint="done"></div>`;
  const p=parseQ(x.qty);
  const label=x.qty?esc(x.qty):'1';
  const pm=p.ok;
  return `<div class="q">${pm?`<button class="pm" data-act="dec" data-id="${id}" aria-label="weniger">−</button>`:''}<button class="qv${x.qty?'':' one'}" data-act="editq" data-id="${id}" aria-label="Menge ändern: ${label}">${label}</button>${pm?`<button class="pm" data-act="inc" data-id="${id}" aria-label="mehr">+</button>`:''}</div>`;
}
function bump(it,dir){
  const p=parseQ(it.qty);if(!p.ok)return;
  const st=stepOf(p.u);const n=p.n+dir*st;
  if(n<st&&dir<0)return;
  put({...it,qty:fmtQ(n,p.u)});
}
function commitEdit(){
  if(!editing)return;const e=editing;editing=null;
  const it=items.find(x=>x.id===e.id);
  const v=e.val.trim().slice(0,20);
  if(it&&v!==(it.qty||'')&&!(v==='1'&&!it.qty))put({...it,qty:v==='1'?'':v});else render();
}
function renderShops(){
  if(document.activeElement&&document.activeElement.id==='newshop')return;
  const s=shop();
  $('shops').innerHTML=shops.map(x=>{const n=items.filter(i=>i.shop===x.id&&!i.done).length;return `<button type="button" data-act="shop" data-id="${esc(x.id)}" aria-current="${s&&x.id===s.id}">${esc(x.name)}${n?`<span>${n}</span>`:''}</button>`}).join('')
    +(addingShop?`<input id="newshop" placeholder="Name, z. B. Lidl" maxlength="30" enterkeyhint="done" aria-label="Neues Geschäft">`:`<button type="button" class="addshop" data-act="addshop" aria-label="Geschäft hinzufügen">+ Geschäft</button>`);
  const ns=$('newshop');if(ns)ns.focus();
  const nav=$('shops'),a=nav.querySelector('[aria-current=true]');
  if(a&&!addingShop){const l=a.offsetLeft-nav.offsetLeft,r=l+a.offsetWidth;if(l<nav.scrollLeft)nav.scrollLeft=l;else if(r>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=r-nav.clientWidth}
}
function renderMore(done){
  if(document.activeElement&&['rn','nc'].includes(document.activeElement.id))return;
  const s=shop();if(!s){$('morebody').innerHTML='';return}
  let h=`<div class="mrow"><label>Artikelliste von ${esc(s.name)}</label><p>Sichert diese Liste als Datei, zum Beispiel in Google Drive, oder lädt eine gesicherte Liste in ${esc(s.name)}. Vorhandene Artikel bleiben, nur fehlende kommen dazu.</p><div class="confirm"><button class="ghost" data-act="list-save">Liste sichern</button><button class="ghost" data-act="list-load">Liste laden</button></div></div>`;
  h+=`<div class="mrow"><label for="rn">Geschäft umbenennen</label><div class="confirm"><input id="rn" value="${esc(s.name)}" maxlength="30" enterkeyhint="done"><button class="ghost" data-act="rename">Speichern</button></div></div>`;
  if(shops.length>1)h+=shopConfirm
    ?`<div class="mrow confirm"><span>${esc(s.name)} mit seiner ganzen Liste entfernen?</span><button class="ghost warn" data-act="delshop-yes">Ja, entfernen</button><button class="ghost" data-act="delshop-no">Abbrechen</button></div>`
    :`<div class="mrow"><button class="ghost warn" data-act="delshop">${esc(s.name)} entfernen</button></div>`;
  const own=CATS.filter(c=>c.own);
  h+=`<div class="mrow"><label for="nc">Neue Kategorie anlegen</label><div class="confirm"><input id="nc" placeholder="z. B. Lebensmittel allgemein" maxlength="30" enterkeyhint="done"><button class="ghost" data-act="addcat">Anlegen</button></div>`
    +(own.length?`<div class="owncats">${own.map(c=>catConfirm===c.k
      ?`<span class="confirm">${c.h} entfernen? Artikel darin kommen nach Sonstiges. <button class="ghost warn" data-act="delcat-yes" data-k="${esc(c.k)}">Ja</button><button class="ghost" data-act="delcat-no">Nein</button></span>`
      :`<span class="oc" style="--c:${c.c}">${c.h}<button data-act="delcat" data-k="${esc(c.k)}" aria-label="${c.h} entfernen">×</button></span>`).join('')}</div>`:'')+`</div>`;
  if(done)h+=confirming
    ?`<div class="mrow confirm"><span>${done} erledigte Artikel endgültig löschen?</span><button class="ghost warn" data-act="clear-yes">Ja, löschen</button><button class="ghost" data-act="clear-no">Abbrechen</button></div>`
    :`<div class="mrow"><p>Entfernt abgehakte Artikel ganz von dieser Liste. Zum normalen Neustart nach dem Einkauf reicht „Liste zurücksetzen“.</p><button class="ghost warn" data-act="clear">Erledigte löschen (${done})</button></div>`;
  $('morebody').innerHTML=h;
}
function renderSel(its0){
  for(const id of [...sel])if(!its0.some(x=>x.id===id))sel.delete(id);
  document.body.classList.toggle('selecting',selecting);
  $('selbtn').classList.toggle('on',selecting);$('selbtn').textContent=selecting?'Fertig':'Auswählen';
  $('selbar').hidden=!selecting;
  $('selcount').textContent=sel.size===1?'1 ausgewählt':sel.size+' ausgewählt';
  $('selcat').disabled=!sel.size;
  $('selcat').innerHTML=`<option value="">${sel.size?'In Kategorie verschieben …':'Artikel antippen zum Auswählen'}</option>`+CATS.map(c=>`<option value="${esc(c.k)}">${c.h}</option>`).join('');
}
function render(){
  document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.view===view)));
  $('zhead').hidden=view!=='zettel';$('zmain').hidden=view!=='zettel';
  $('vpurch').hidden=view!=='purch';$('vbook').hidden=view!=='book';$('varea').hidden=!AREAS[view];
  $('title').textContent=view==='zettel'?'Einkaufszettel':view==='purch'?'Einkäufe':AREAS[view]?AREAS[view].n:'Haushaltsbuch';
  if(AREAS[view]){document.body.classList.remove('selecting');$('selbar').hidden=true;renderArea();return}
  if(view==='purch'){document.body.classList.remove('selecting');$('selbar').hidden=true;renderPurch();return}
  if(view==='book'){document.body.classList.remove('selecting');$('selbar').hidden=true;renderBook();return}
  renderZettel();
}
function renderZettel(){
  renderShops();
  const its0=mine();
  renderSel(its0);
  const open=its0.filter(x=>!x.done).length,done=its0.length-open;
  $('count').innerHTML=its0.length?`<b>${open}</b> offen · ${done} erledigt`:'Noch leer';
  $('progbar').style.width=its0.length?(done/its0.length*100)+'%':'0';
  if(document.activeElement?.id!=='oamt'){
    const s0=shop();
    $('clearbox').innerHTML=done?`<button class="reset" data-act="reset">↺ Liste zurücksetzen</button>`
      :(offerBuy&&s0&&offerBuy===s0.id?`<div class="offer"><span>Einkauf bei ${esc(s0.name)} fertig? Wenn du magst, trag gleich den Betrag ein.</span><input id="oamt" inputmode="decimal" placeholder="Betrag in €" maxlength="12" enterkeyhint="done"><button class="ghost" data-act="offer-save">Speichern</button><button class="ghost" data-act="offer-no">Nein danke</button></div>`:'');
  }
  if(!done)confirming=false;
  renderMore(done);
  const shown=its0.filter(x=>!(hide&&x.done));
  const sn=shop()?esc(shop().name):'';
  if(!its0.length){
    $('list').innerHTML=`<div class="empty"><svg viewBox="0 0 120 90" aria-hidden="true"><path d="M20 30h80l-8 52H28z" fill="#17693a" opacity=".15"/><path d="M20 30h80l-8 52H28z" fill="none" stroke="#17693a" stroke-width="3" stroke-linejoin="round"/><path d="M40 30c0-14 8-22 20-22s20 8 20 22" fill="none" stroke="#17693a" stroke-width="3" stroke-linecap="round"/><circle cx="48" cy="56" r="7" fill="#d2453a"/><path d="M62 48h18v18H62z" fill="#f2b705"/><circle cx="74" cy="44" r="6" fill="#2e9d4a"/></svg><strong>Der Zettel für ${sn} ist leer</strong>Tippe oben einen Artikel ein.</div>`;
    return;
  }
  if(!shown.length){$('list').innerHTML=`<div class="empty"><strong>Alles erledigt</strong>${done} Artikel sind abgehakt und ausgeblendet.</div>`;return}
  $('list').innerHTML=CATS.map(c=>{
    const its=shown.filter(x=>(CMAP[x.cat]?x.cat:'sonst')===c.k).sort((a,b)=>(a.done-b.done)||String(a.name).localeCompare(String(b.name),'de',{sensitivity:'base'}));
    if(!its.length)return'';
    const left=its.filter(x=>!x.done).length;
    return `<section class="cat" style="--c:${c.c}"><h2><span class="dot"></span>${c.h} <small>${left?left+' offen':'fertig'}</small></h2><ul>${its.map(x=>`<li class="${x.done?'done':''}${sel.has(x.id)?' sel':''}"><button class="chk" data-act="${selecting?'pick':'toggle'}" data-id="${esc(x.id)}" aria-pressed="${selecting?sel.has(x.id):x.done}"><span class="box">${CHECK}</span><span class="nm">${esc(x.name)}</span></button>${qctl(x)}<label class="mv" title="Kategorie ändern"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 4h7l7 7-6 6-7-7V4z"/><circle cx="7" cy="8" r="1.3" fill="currentColor" stroke="none"/></svg><select data-id="${esc(x.id)}" aria-label="Kategorie von ${esc(x.name)} ändern">${CATS.map(k=>`<option value="${esc(k.k)}"${k.k===(CMAP[x.cat]?x.cat:'sonst')?' selected':''}>${k.h}</option>`).join('')}</select></label><button class="del" data-act="del" data-id="${esc(x.id)}" aria-label="${esc(x.name)} löschen">${BIN}</button></li>`).join('')}</ul></section>`;
  }).join('');
  const qi=$('qedit');if(qi&&document.activeElement!==qi){qi.focus();const l=qi.value.length;try{qi.setSelectionRange(l,l)}catch(e){}}
}

function flash(msg,undo){
  $('toastmsg').textContent=msg;$('undo').hidden=!undo;$('toast').hidden=false;
  clearTimeout(toastT);toastT=setTimeout(()=>{$('toast').hidden=true;lastDel=null},5000);
}

$('f').addEventListener('submit',e=>{
  e.preventDefault();
  addItem($('name').value,$('qty').value,$('cat').value);
  $('name').value='';$('qty').value='';$('cat').value='';$('name').focus();
});
$('hide').addEventListener('change',e=>{hide=e.target.checked;try{localStorage.setItem('ez-hide',hide?'1':'0')}catch(_){}render()});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const a=b.dataset.act,it=items.find(x=>x.id===b.dataset.id);
  const doneMine=()=>mine().filter(x=>x.done);
  if(a==='shop')pick(b.dataset.id);
  if(a==='offer-no'){offerBuy=null;render()}
  if(a==='offer-save'){const amt=parseEuro($('oamt').value);if(!(amt>0)){$('oamt').focus();$('oamt').placeholder='Betrag, z. B. 23,45';return}
    const p=savePurchase(amt,today(),offerBuy,'','',null);offerBuy=null;$('oamt').blur();render();flash(`${eur(amt)} bei ${shopName(p)} gespeichert`)}
  if(a==='pm'){const [y,m]=pMonth.split('-').map(Number);const d=new Date(y,m-1+Number(b.dataset.d),1);pMonth=d.getFullYear()+'-'+pad(d.getMonth()+1);render()}
  if(a==='by'){bYear+=Number(b.dataset.d);render()}
  if(a==='bmonth'){pMonth=bYear+'-'+pad(+b.dataset.m+1);setView('purch')}
  areaClick(a,b);
  if(a==='pedit'){const p=purchases.find(x=>x.id===b.dataset.id);if(p){render();pEdit=p.id;fillPurchSelects();$('pamt').value=((p.amount||0)/100).toFixed(2).replace('.',',');$('pdate').value=p.date;$('pshop').value=p.shop;$('pcat').value=CMAP[p.cat]?p.cat:'';$('pnote').value=p.note||'';
    $('pftitle').textContent='Einkauf ändern';$('psave').textContent='Änderung speichern';$('pcancel').hidden=false;$('perr').textContent='';$('pform').scrollIntoView({block:'start',behavior:'smooth'})}}
  if(a==='pdel'){const p=purchases.find(x=>x.id===b.dataset.id);if(p){lastDelP=p;lastDel=null;if(pEdit===p.id)resetPForm();dropP(p.id);flash(`Einkauf über ${eur(p.amount)} gelöscht`,true)}}
  if(a==='addcat'){const v=$('nc').value.trim().slice(0,30);$('nc').blur();if(!v)return;
    if(CATS.some(c=>c.n.toLowerCase()===v.toLowerCase())){flash(`${v} gibt es schon`);return}
    $('nc').value='';saveCats([...customCats,{k:'c_'+newId(),n:v}]);flash(`Kategorie ${v} angelegt`)}
  if(a==='delcat'){catConfirm=b.dataset.k;render()}
  if(a==='delcat-no'){catConfirm=null;render()}
  if(a==='delcat-yes'){const k=b.dataset.k;catConfirm=null;saveCats(customCats.filter(c=>c.k!==k))}
  if(a==='selmode'){selecting=!selecting;sel.clear();editing=null;render()}
  if(a==='pick'&&it){sel.has(it.id)?sel.delete(it.id):sel.add(it.id);render()}
  if(a==='selall'){const m=mine().filter(x=>!(hide&&x.done));if(m.every(x=>sel.has(x.id)))sel.clear();else m.forEach(x=>sel.add(x.id));render()}
  if(a==='addshop'){addingShop=true;render()}
  if(a==='toggle'&&it)put({...it,done:!it.done});
  if(a==='inc'&&it)bump(it,1);
  if(a==='dec'&&it)bump(it,-1);
  if(a==='editq'&&it){editing={id:it.id,val:it.qty||''};render()}
  if(a==='del'&&it){lastDel=[it];drop(it.id);flash(`${it.name} gelöscht`,true)}
  if(a==='clear'){confirming=true;render()}
  if(a==='reset'){offerBuy=shop()?shop().id:null;const d=doneMine();lastDel=d;(async()=>{for(const x of d)await put({...x,done:false})})();flash(`${d.length} Häkchen entfernt, Liste ist bereit`,true)}
  if(a==='clear-no'){confirming=false;$('more').open=false;render()}
  if(a==='clear-yes'){confirming=false;const d=doneMine();lastDel=d;(async()=>{for(const x of d)await drop(x.id)})();render();flash(`${d.length} erledigte gelöscht`,true)}
  if(a==='rename'){const v=$('rn').value.trim().slice(0,30);const s=shop();if(v&&s&&v!==s.name){$('rn').blur();saveShops(shops.map(x=>x.id===s.id?{...x,name:v}:x));flash(`Umbenannt in ${v}`)}}
  if(a==='delshop'){shopConfirm=true;render()}
  if(a==='delshop-no'){shopConfirm=false;render()}
  if(a==='delshop-yes'){const s=shop();shopConfirm=false;$('more').open=false;const d=mine();const rest=shops.filter(x=>x.id!==s.id);
    (async()=>{await saveShops(rest);pick(rest[0].id);for(const x of d)await drop(x.id)})();flash(`${s.name} entfernt`)}
});
document.addEventListener('input',e=>{if(e.target.id==='qedit'&&editing)editing.val=e.target.value});
document.addEventListener('keydown',e=>{
  if(e.target.id==='newshop'){if(e.key==='Enter'){e.preventDefault();const v=e.target.value;e.target.blur();addShop(v)}if(e.key==='Escape'){addingShop=false;e.target.blur();render()}return}
  if(e.target.id==='oamt'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=offer-save]').click();return}
  if(e.target.id==='nc'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=addcat]').click();return}
  if(e.target.id==='rn'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=rename]').click();return}
  if(e.target.id!=='qedit')return;if(e.key==='Enter'){e.preventDefault();commitEdit()}if(e.key==='Escape'){editing=null;render()}});
document.addEventListener('focusout',e=>{
  if(e.target.id==='qedit')setTimeout(()=>{if(editing&&document.activeElement?.id!=='qedit')commitEdit()},0);
  if(e.target.id==='newshop'){const v=e.target.value;setTimeout(()=>{if(addingShop){if(v.trim())addShop(v);else{addingShop=false;render()}}},0)}
});
$('selcat').addEventListener('change',async e=>{
  const k=e.target.value;if(!k||!sel.size)return;
  const list=items.filter(x=>sel.has(x.id));const before=list.map(x=>({...x}));
  sel.clear();lastDel=before;
  for(const x of list)if(x.cat!==k)await put({...x,cat:k});
  render();flash(`${list.length} Artikel → ${CMAP[k].n}`,true);
});
document.addEventListener('change',e=>{const sel=e.target.closest('.mv select');if(!sel)return;const it=items.find(x=>x.id===sel.dataset.id);if(it&&sel.value!==it.cat){put({...it,cat:sel.value});flash(`${it.name} → ${CMAP[sel.value].n}`)}});
$('undo').addEventListener('click',async()=>{
  if(lastDelX){const x=lastDelX;lastDelX=null;$('toast').hidden=true;await putX(x.w,x.o);return}
  if(lastDelP){const p=lastDelP;lastDelP=null;$('toast').hidden=true;await putP(p);return}
  const d=lastDel;lastDel=null;$('toast').hidden=true;if(!d)return;
  for(const x of d)await put(x);
});


/* ---------- Einkäufe & Haushaltsbuch ---------- */
let purchases=[];let pcol=null;let view='zettel';let pEdit=null;let offerBuy=null;let lastDelP=null;
const EUR=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const EUR0=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0});
const eur=c=>EUR.format((c||0)/100);
const MONTHS=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const MSHORT=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const pad=n=>String(n).padStart(2,'0');
function today(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
let pMonth=today().slice(0,7);let bYear=+today().slice(0,4);
try{const v=localStorage.getItem('ez-view');if(['zettel','purch','book','wohnung','haushalt','auto'].includes(v))view=v}catch(e){}
function parseEuro(v){
  v=String(v).trim().replace(/[€\s]/g,'');if(!v)return NaN;
  if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');
  const n=Number(v);return isFinite(n)?Math.round(n*100):NaN;
}
function shopName(p){const s=shops.find(x=>x.id===p.shop);return s?s.name:(p.shopName||'Unbekannt')}
function catName(k){return k&&CMAP[k]?CMAP[k].n:''}
async function putP(p){Store.put('purchases',p)}
async function dropP(id){Store.del('purchases',id)}
function savePurchase(amount,date,shopId,cat,note,id,lines,extra){
  const s=shops.find(x=>x.id===shopId);
  const old=id?purchases.find(x=>x.id===id):null;
  const p={id:id||newId(),date,shop:shopId,shopName:s?s.name:(old?old.shopName:''),amount,cat:cat||'',note:(note||'').trim().slice(0,80),t:Date.now()};
  for(const k of ['src','time','rid','ih'])if(old&&old[k])p[k]=old[k];
  if(extra)for(const k in extra)if(extra[k])p[k]=extra[k];
  const L=lines||(old&&old.lines);if(Array.isArray(L)&&L.length)p.lines=L;
  putP(p);return p;
}
function setView(v){
  view=v;selecting=false;sel.clear();editing=null;kindConfirm=null;
  if(AREAS[v]){resetAForm();aMonth=curYM();if($('kinds'))$('kinds').open=false}
  try{localStorage.setItem('ez-view',v)}catch(e){}
  render();window.scrollTo(0,0);
}
function sumBy(list,key){const m=new Map();for(const p of list){const k=key(p);m.set(k,(m.get(k)||0)+(p.amount||0))}return [...m.entries()].sort((a,b)=>b[1]-a[1])}
function bars(rows,total,col){
  const max=Math.max(1,...rows.map(r=>r[1]));
  return `<div class="bars">${rows.map(([n,v])=>`<div class="brow"><span class="bn">${esc(n)}</span><span class="bt"><i style="width:${Math.max(0,v/max*100).toFixed(1)}%${col?`;background:${col}`:''}"></i></span><span class="bv">${eur(v)}</span><span class="bp">${total?Math.round(v/total*100):0} %</span></div>`).join('')}</div>`;
}
function fillPurchSelects(){
  const a=document.activeElement&&document.activeElement.id;
  if(a!=='pshop'){const v=$('pshop').value;
    let opts=shops.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    const ed=pEdit&&purchases.find(x=>x.id===pEdit);
    if(ed&&!shops.some(s=>s.id===ed.shop))opts+=`<option value="${esc(ed.shop)}">${esc(shopName(ed))}</option>`;
    $('pshop').innerHTML=opts;
    $('pshop').value=[...$('pshop').options].some(o=>o.value===v)?v:(shop()?shop().id:'');}
  if(a!=='pcat'){const v=$('pcat').value;
    $('pcat').innerHTML='<option value="">Ohne Kategorie</option>'+CATS.map(c=>`<option value="${esc(c.k)}">${c.h}</option>`).join('');
    $('pcat').value=CMAP[v]?v:'';}
}
function renderPurch(){
  fillPurchSelects();
  if(!$('pdate').value)$('pdate').value=today();
  const [y,m]=pMonth.split('-').map(Number);
  $('pmlabel').textContent=`${MONTHS[m-1]} ${y}`;
  const list=purchases.filter(p=>String(p.date).slice(0,7)===pMonth).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.t-a.t);
  const total=list.reduce((s,p)=>s+(p.amount||0),0);
  $('count').innerHTML=`${MONTHS[m-1]}: <b>${eur(total)}</b>`;
  if(!list.length){$('psum').innerHTML='';$('plist').innerHTML=`<div class="empty"><strong>Keine Einkäufe im ${MONTHS[m-1]}</strong>Trag oben ein, was du ausgegeben hast. Summen und Haushaltsbuch rechnen sich dann von selbst.</div>`;return}
  $('psum').innerHTML=`<div class="figs"><div><span>Summe</span><b>${eur(total)}</b></div><div><span>Einkäufe</span><b>${list.length}</b></div><div><span>Ø je Einkauf</span><b>${eur(Math.round(total/list.length))}</b></div></div>
    <h3>Je Geschäft</h3>${bars(sumBy(list,shopName),total)}`;
  $('plist').innerHTML=`<h3>Alle Einkäufe im ${MONTHS[m-1]}</h3><ul class="plist">${list.map(p=>{
    const d=new Date(p.date+'T12:00');const ds=isNaN(d)?esc(p.date):d.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'});
    const sub=[p.lines&&p.lines.length?p.lines.length+' Posten':'',catName(p.cat),p.note].filter(Boolean).map(esc).join(' · ');
    return `<li><button class="prow-b" data-act="pedit" data-id="${esc(p.id)}"><span class="pd">${ds}</span><span class="ps"><b>${esc(shopName(p))}</b>${sub?`<small>${sub}</small>`:''}</span><span class="pa">${eur(p.amount)}</span></button><button class="del" data-act="pdel" data-id="${esc(p.id)}" aria-label="Einkauf löschen">${BIN}</button></li>`}).join('')}</ul>`;
}
function resetPForm(){
  pEdit=null;$('pamt').value='';$('pnote').value='';$('pcat').value='';$('perr').textContent='';
  $('pftitle').textContent='Einkauf erfassen';$('psave').textContent='Einkauf speichern';$('pcancel').hidden=true;
}
$('pform').addEventListener('submit',e=>{
  e.preventDefault();
  const amt=parseEuro($('pamt').value);
  if(!(amt>0)){$('perr').textContent='Bitte einen Betrag eingeben, zum Beispiel 23,45.';$('pamt').focus();return}
  const date=$('pdate').value||today();
  if(!$('pshop').value){$('perr').textContent='Bitte ein Geschäft wählen.';return}
  const was=pEdit;
  const p=savePurchase(amt,date,$('pshop').value,$('pcat').value,$('pnote').value,pEdit);
  resetPForm();pMonth=date.slice(0,7);$('pamt').blur();render();
  flash(was?'Einkauf geändert':`${eur(amt)} bei ${shopName(p)} gespeichert`);
});
$('pcancel').addEventListener('click',()=>{resetPForm();render()});


function catParts(p){
  const lines=Array.isArray(p.lines)?p.lines:[];
  if(!lines.length)return [[catName(p.cat)||'Ohne Kategorie',p.amount||0]];
  const out=[];let used=0;
  for(const l of lines){const v=Math.round(l.price||0);used+=v;out.push([catName(l.cat)||'Ohne Kategorie',v])}
  const rest=(p.amount||0)-used;if(rest)out.push([catName(p.cat)||'Ohne Kategorie',rest]);
  return out;
}
function sumCats(list){const m=new Map();for(const p of list)for(const [k,v] of catParts(p))m.set(k,(m.get(k)||0)+v);return [...m.entries()].filter(e=>e[1]).sort((a,b)=>b[1]-a[1])}
const euroIn=c=>isFinite(c)?(c/100).toFixed(2).replace('.',','):'';



/* ---------- Wohnung, Haushalt, Auto ---------- */
const AREAS={
  wohnung:{n:'Wohnung',c:'#2c7fb8',kinds:['Miete','Nebenkosten','Strom','Gas & Heizung','Wasser','Internet & Telefon','Rundfunkbeitrag','Reparaturen','Einrichtung','Sonstiges']},
  haushalt:{n:'Haushalt',c:'#b8860b',kinds:['Versicherungen','Geräte','Reinigung','Kleidung','Gesundheit','Abos & Mitgliedschaften','Garten','Geschenke','Sonstiges']},
  auto:{n:'Auto',c:'#8e44ad',kinds:['Tanken','Versicherung','Kfz-Steuer','Werkstatt & Wartung','TÜV','Reifen','Parken & Maut','Waschen & Pflege','Kredit & Leasing','Sonstiges']}};
const AREA_KEYS=Object.keys(AREAS);
let exps=[],recs=[],kindsCustom={},ecol=null,rcol=null,kindsRef=null;
let aMonth=today().slice(0,7),aEdit=null,lastDelX=null,kindConfirm=null;
const curYM=()=>today().slice(0,7);
function kindsOf(a){const c=kindsCustom[a];return Array.isArray(c)&&c.length?c:AREAS[a].kinds}
function sortedKinds(a){const k=kindsOf(a).filter(x=>x!=='Sonstiges').sort((x,y)=>x.localeCompare(y,'de'));return [...k,'Sonstiges']}
const XCOL={rec:'recurring',exp:'expenses'};
async function putX(w,o){Store.put(XCOL[w],o)}
async function dropX(w,id){Store.del(XCOL[w],id)}
async function saveKinds(a,list){kindsCustom={...kindsCustom,[a]:list};Store.setMeta('kinds',kindsCustom)}
/* all costs of one area in one month: one-off entries plus fixed monthly costs (never for future months) */
function areaMonth(a,ym){
  const one=exps.filter(x=>x.area===a&&String(x.date).slice(0,7)===ym);
  const fixed=ym>curYM()?[]:recs.filter(r=>r.area===a&&r.from<=ym&&(!r.until||ym<=r.until)).map(r=>({id:'r'+r.id+ym,rec:r.id,area:a,date:ym+'-'+pad(Math.min(28,r.day||1)),amount:r.amount,kind:r.kind,note:r.note,fixed:true}));
  return [...fixed,...one];
}
function ymAdd(ym,d){const [y,m]=ym.split('-').map(Number);const t=new Date(y,m-1+d,1);return t.getFullYear()+'-'+pad(t.getMonth()+1)}
function ymLabel(ym){const [y,m]=ym.split('-').map(Number);return `${MONTHS[m-1]} ${y}`}

function fillAreaForm(){
  const a=view;
  if(document.activeElement?.id!=='akind'){const v=$('akind').value;$('akind').innerHTML=sortedKinds(a).map(k=>`<option>${esc(k)}</option>`).join('');if(sortedKinds(a).includes(v))$('akind').value=v}
  if(!$('adate').value)$('adate').value=today();
}
function resetAForm(){
  aEdit=null;$('aamt').value='';$('anote').value='';$('arec').checked=false;$('aerr').textContent='';$('adate').value=today();
  $('aftitle').textContent='Ausgabe erfassen';$('asave').textContent='Speichern';$('acancel').hidden=true;$('adel').hidden=true;
}
function renderArea(){
  const a=view,A=AREAS[a];
  fillAreaForm();
  document.documentElement.style.setProperty('--ac',A.c);
  $('amlabel').textContent=ymLabel(aMonth);
  const list=areaMonth(a,aMonth).sort((x,y)=>String(y.date).localeCompare(String(x.date)));
  const total=list.reduce((s,x)=>s+(x.amount||0),0);
  const [,m]=aMonth.split('-').map(Number);
  $('count').innerHTML=`${MONTHS[m-1]}: <b>${eur(total)}</b>`;
  const active=recs.filter(r=>r.area===a&&(!r.until||r.until>=curYM())).sort((x,y)=>x.kind.localeCompare(y.kind,'de'));
  const fixSum=active.reduce((s,r)=>s+r.amount,0);
  $('afixed').innerHTML=`<h3>Feste monatliche Kosten${active.length?` <small>${eur(fixSum)} im Monat</small>`:''}</h3>`+(active.length
    ?`<ul class="plist" style="border-color:${A.c}">${active.map(r=>`<li><button class="prow-b" data-act="redit" data-id="${esc(r.id)}"><span class="pd">${r.day?`am ${r.day}.`:'monatl.'}</span><span class="ps"><b>${esc(r.kind)}</b><small>${[r.note,'seit '+ymLabel(r.from)].filter(Boolean).map(esc).join(' · ')}</small></span><span class="pa">${eur(r.amount)}</span></button><button class="ghost endbtn" data-act="rend" data-id="${esc(r.id)}">Beenden</button></li>`).join('')}</ul>`
    :`<p class="muted">Noch keine. Hake beim Erfassen „Jeden Monat“ an, zum Beispiel für ${a==='wohnung'?'Miete oder Strom-Abschlag':a==='auto'?'Versicherung oder Leasing':'Versicherungen oder Abos'}. Sie zählen dann jeden Monat automatisch mit.</p>`);
  if(!list.length){$('asum').innerHTML='';$('alist').innerHTML=`<div class="empty"><strong>Keine Ausgaben im ${MONTHS[m-1]}</strong>Trag oben ein, was für ${A.n==='Auto'?'das Auto':A.n==='Wohnung'?'die Wohnung':'den Haushalt'} angefallen ist.</div>`;return}
  $('asum').innerHTML=`<h3>${MONTHS[m-1]} je Art</h3>${bars(sumBy(list,x=>x.kind||'Sonstiges'),total,A.c)}`;
  $('alist').innerHTML=`<h3>Alle Ausgaben im ${MONTHS[m-1]}</h3><ul class="plist" style="border-color:${A.c}">${list.map(x=>{
    const d=new Date(x.date+'T12:00');const ds=isNaN(d)?esc(x.date):d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'});
    return `<li><button class="prow-b" data-act="${x.fixed?'redit':'aedit'}" data-id="${esc(x.fixed?x.rec:x.id)}"><span class="pd">${x.fixed?'fest':ds}</span><span class="ps"><b>${esc(x.kind)}</b>${x.note?`<small>${esc(x.note)}</small>`:''}</span><span class="pa">${eur(x.amount)}</span></button>${x.fixed?'<span class="del"></span>':`<button class="del" data-act="adel" data-id="${esc(x.id)}" aria-label="Ausgabe löschen">${BIN}</button>`}</li>`}).join('')}</ul>`;
  renderKinds();
}
function renderKinds(){
  if(['newkind'].includes(document.activeElement?.id))return;
  const a=view;
  $('kindsbody').innerHTML=`<p class="muted">Diese Arten stehen bei ${esc(AREAS[a].n)} zur Auswahl.</p><div class="owncats">${sortedKinds(a).map(k=>k==='Sonstiges'?`<span class="oc" style="--c:${AREAS[a].c}">Sonstiges</span>`:kindConfirm===k
    ?`<span class="confirm">${esc(k)} entfernen? Bisherige Einträge behalten ihren Namen. <button class="ghost warn" data-act="kind-yes" data-k="${esc(k)}">Ja</button><button class="ghost" data-act="kind-no">Nein</button></span>`
    :`<span class="oc" style="--c:${AREAS[a].c}">${esc(k)}<button data-act="kind-del" data-k="${esc(k)}" aria-label="${esc(k)} entfernen">×</button></span>`).join('')}</div>
    <div class="mrow confirm"><input id="newkind" placeholder="Neue Art, z. B. Hausrat" maxlength="30" enterkeyhint="done"><button class="ghost" data-act="kind-add">Hinzufügen</button></div>`;
}
$('aform').addEventListener('submit',e=>{
  e.preventDefault();
  const a=view,amt=parseEuro($('aamt').value);
  if(!(amt>0)){$('aerr').textContent='Bitte einen Betrag eingeben, zum Beispiel 49,90.';$('aamt').focus();return}
  const date=$('adate').value||today(),kind=$('akind').value||'Sonstiges',note=$('anote').value.trim().slice(0,80);
  const ym=date.slice(0,7),day=+date.slice(8,10);
  if($('arec').checked){
    const old=aEdit&&aEdit.w==='rec'?recs.find(r=>r.id===aEdit.id):null;
    if(old&&old.from<ym&&(old.amount!==amt||old.kind!==kind)){
      /* a change from a later month keeps the old amount for the months before */
      putX('rec',{...old,until:ymAdd(ym,-1)});
      putX('rec',{id:newId(),area:a,amount:amt,kind,note,day,from:ym,until:old.until||null,t:Date.now()});
      flash(`Ab ${ymLabel(ym)} gilt ${eur(amt)}`);
    }else{
      putX('rec',{id:old?old.id:newId(),area:a,amount:amt,kind,note,day,from:old&&old.from<ym?old.from:ym,until:old?old.until||null:null,t:Date.now()});
      flash(old?'Feste Kosten geändert':`${kind}: ${eur(amt)} jeden Monat ab ${ymLabel(ym)}`);
    }
    if(aEdit&&aEdit.w==='exp')dropX('exp',aEdit.id);
  }else{
    putX('exp',{id:aEdit&&aEdit.w==='exp'?aEdit.id:newId(),area:a,date,amount:amt,kind,note,t:Date.now()});
    if(aEdit&&aEdit.w==='rec'){flash('Gespeichert. Die festen Kosten bleiben bestehen; beende sie mit „Beenden“.')}
    else flash(aEdit?'Ausgabe geändert':`${eur(amt)} für ${kind} gespeichert`);
  }
  aMonth=ym;resetAForm();$('aamt').blur();render();
});
$('acancel').addEventListener('click',()=>{resetAForm();render()});
function areaClick(a,b){
  if(a==='am'){aMonth=ymAdd(aMonth,Number(b.dataset.d));render()}
  if(a==='aedit'){const x=exps.find(e=>e.id===b.dataset.id);if(!x)return;aEdit={w:'exp',id:x.id};fillAreaForm();
    $('aamt').value=euroIn(x.amount);$('adate').value=x.date;$('akind').value=x.kind;$('anote').value=x.note||'';$('arec').checked=false;
    $('aftitle').textContent='Ausgabe ändern';$('asave').textContent='Änderung speichern';$('acancel').hidden=false;$('adel').hidden=true;$('aform').scrollIntoView({block:'start',behavior:'smooth'})}
  if(a==='redit'){const r=recs.find(e=>e.id===b.dataset.id);if(!r)return;aEdit={w:'rec',id:r.id};fillAreaForm();
    $('aamt').value=euroIn(r.amount);$('adate').value=(r.from<curYM()?curYM():r.from)+'-'+pad(Math.min(28,r.day||1));$('akind').value=r.kind;$('anote').value=r.note||'';$('arec').checked=true;
    $('aftitle').textContent='Feste Kosten ändern';$('asave').textContent='Änderung speichern';$('acancel').hidden=false;$('adel').hidden=false;
    $('aerr').textContent='Ein neuer Betrag gilt ab dem Monat im Datum; die Monate davor behalten den alten.';$('aform').scrollIntoView({block:'start',behavior:'smooth'})}
  if(a==='adel'){const x=exps.find(e=>e.id===b.dataset.id);if(x){lastDelX={w:'exp',o:x};lastDel=null;lastDelP=null;dropX('exp',x.id);flash(`${eur(x.amount)} für ${x.kind} gelöscht`,true)}}
  if(a==='rend'){const r=recs.find(e=>e.id===b.dataset.id);if(r){lastDelX={w:'rec',o:r};lastDel=null;lastDelP=null;putX('rec',{...r,until:curYM()});flash(`${r.kind} endet nach ${MONTHS[+curYM().slice(5)-1]}`,true)}}
  if(a==='rdel'){const r=aEdit&&aEdit.w==='rec'?recs.find(e=>e.id===aEdit.id):null;if(r){lastDelX={w:'rec',o:r};lastDel=null;lastDelP=null;resetAForm();dropX('rec',r.id);flash(`${r.kind} ganz gelöscht, auch aus den Vormonaten`,true)}}
  if(a==='kind-del'){kindConfirm=b.dataset.k;render()}
  if(a==='kind-no'){kindConfirm=null;render()}
  if(a==='kind-yes'){const k=b.dataset.k;kindConfirm=null;saveKinds(view,kindsOf(view).filter(x=>x!==k))}
  if(a==='kind-add'){const v=$('newkind').value.trim().slice(0,30);$('newkind').blur();if(!v)return;
    if(kindsOf(view).some(k=>k.toLowerCase()===v.toLowerCase())){flash(`${v} gibt es schon`);return}
    $('newkind').value='';saveKinds(view,[...kindsOf(view),v]);flash(`Art ${v} hinzugefügt`)}
}
document.addEventListener('keydown',e=>{if(e.target.id==='newkind'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=kind-add]').click()}});

/* ---------- Haushaltsbuch über alle Bereiche ---------- */
function renderBook(){
  $('bylabel').textContent=String(bYear);
  const Y=String(bYear);
  const plist=purchases.filter(p=>String(p.date).slice(0,4)===Y);
  const rows=[{k:'purch',n:'Einkäufe',c:'var(--band)'},...AREA_KEYS.map(k=>({k,n:AREAS[k].n,c:AREAS[k].c}))];
  const byM={};for(const r of rows)byM[r.k]=Array(12).fill(0);
  for(const p of plist){const mi=+String(p.date).slice(5,7)-1;if(mi>=0&&mi<12)byM.purch[mi]+=p.amount||0}
  const areaAll={};
  for(const k of AREA_KEYS){areaAll[k]=[];for(let i=0;i<12;i++){const l=areaMonth(k,Y+'-'+pad(i+1));areaAll[k].push(...l);byM[k][i]=l.reduce((s,x)=>s+(x.amount||0),0)}}
  const mt=Array(12).fill(0).map((_,i)=>rows.reduce((s,r)=>s+byM[r.k][i],0));
  const total=mt.reduce((s,v)=>s+v,0);
  const prevY=String(bYear-1);
  let prev=purchases.filter(p=>String(p.date).slice(0,4)===prevY).reduce((s,p)=>s+(p.amount||0),0);
  for(const k of AREA_KEYS)for(let i=0;i<12;i++)prev+=areaMonth(k,prevY+'-'+pad(i+1)).reduce((s,x)=>s+(x.amount||0),0);
  $('count').innerHTML=`${bYear}: <b>${eur(total)}</b>`;
  if(!total){$('bsum').innerHTML=`<div class="empty"><strong>Für ${bYear} gibt es noch keine Ausgaben</strong>Das Haushaltsbuch füllt sich automatisch mit allem, was du unter Einkäufe, Wohnung, Haushalt und Auto einträgst.</div>`;return}
  const now=today(),curY=+now.slice(0,4);
  const months=bYear<curY?12:bYear===curY?+now.slice(5,7):12;
  const avg=Math.round(total/Math.max(1,months));
  const max=Math.max(1,...mt);
  const diff=prev?Math.round((total-prev)/prev*100):null;
  const areaTotals=rows.map(r=>[r.n,byM[r.k].reduce((s,v)=>s+v,0),r.c]).filter(r=>r[1]);
  const pt=byM.purch.reduce((s,v)=>s+v,0);
  const cats=sumCats(plist);
  const kindBlock=k=>{const l=areaAll[k];const t=l.reduce((s,x)=>s+(x.amount||0),0);return t?`<h3>${AREAS[k].n} je Art</h3>${bars(sumBy(l,x=>x.kind||'Sonstiges'),t,AREAS[k].c)}`:''};
  $('bsum').innerHTML=`<div class="figs"><div><span>Jahressumme</span><b>${eur(total)}</b></div><div><span>Ø pro Monat</span><b>${eur(avg)}</b></div>${diff!==null?`<div><span>zum Vorjahr</span><b class="${diff>0?'up':'down'}">${diff>0?'+':''}${diff} %</b></div>`:''}</div>
    <h3>Ausgaben je Monat</h3>
    <div class="legend">${rows.filter(r=>byM[r.k].some(v=>v)).map(r=>`<span><i style="background:${r.c}"></i>${r.n}</span>`).join('')}</div>
    <div class="mchart">${mt.map((v,i)=>`<button class="mc${v?'':' zero'}" data-act="bmonth" data-m="${i}" aria-label="${MONTHS[i]}: ${eur(v)}"><span class="mv2">${v?EUR0.format(v/100).replace(/\s?€/,''):''}</span><span class="mstack" style="height:${(v/max*100).toFixed(1)}%">${rows.map(r=>byM[r.k][i]?`<i style="flex:${byM[r.k][i]};background:${r.c}"></i>`:'').reverse().join('')}</span><span class="ml">${MSHORT[i]}</span></button>`).join('')}</div>
    <p class="hint">Tippe auf einen Monat, um die Einkäufe dieses Monats zu sehen.</p>
    ${compareBlock(Y,prevY)}
    <h3>Je Bereich</h3><div class="bars">${areaTotals.map(([n,v,c])=>`<div class="brow"><span class="bn">${esc(n)}</span><span class="bt"><i style="width:${(v/Math.max(...areaTotals.map(x=>x[1]))*100).toFixed(1)}%;background:${c}"></i></span><span class="bv">${eur(v)}</span><span class="bp">${Math.round(v/total*100)} %</span></div>`).join('')}</div>
    ${pt?`<h3>Einkäufe je Geschäft</h3>${bars(sumBy(plist,shopName),pt)}`:''}
    ${pt&&cats.length&&(cats.length>1||cats[0][0]!=='Ohne Kategorie')?`<h3>Einkäufe je Kategorie</h3>${bars(cats,pt)}`:''}
    ${AREA_KEYS.map(kindBlock).join('')}
    <h3>Monatsübersicht</h3>
    <div class="scroll"><table class="mtab"><thead><tr><th>Monat</th>${rows.map(r=>`<th>${r.n==='Einkäufe'?'Eink.':r.n==='Haushalt'?'Haush.':r.n==='Wohnung'?'Wohn.':r.n}</th>`).join('')}<th>Summe</th></tr></thead><tbody>${mt.map((v,i)=>`<tr class="${v?'':'zero'}"><td>${MSHORT[i]}</td>${rows.map(r=>`<td>${byM[r.k][i]?EUR0.format(byM[r.k][i]/100).replace(/\s?€/,''):'–'}</td>`).join('')}<td><b>${v?EUR0.format(v/100):'–'}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>Gesamt</td>${rows.map(r=>`<td>${EUR0.format(byM[r.k].reduce((s,x)=>s+x,0)/100).replace(/\s?€/,'')}</td>`).join('')}<td>${EUR0.format(total/100)}</td></tr></tfoot></table></div>
    <p class="hint">Beträge in der Tabelle auf volle Euro gerundet.</p>`;
}

/* ---------- Jahresvergleich: aufsummierte Monatsausgaben, laufendes Jahr gegen Vorjahr ---------- */
function yearMonths(Y){
  const m=Array(12).fill(0);
  for(const p of purchases)if(String(p.date).slice(0,4)===Y){const i=+String(p.date).slice(5,7)-1;if(i>=0&&i<12)m[i]+=p.amount||0}
  for(const k of AREA_KEYS)for(let i=0;i<12;i++)m[i]+=areaMonth(k,Y+'-'+pad(i+1)).reduce((s,x)=>s+(x.amount||0),0);
  return m;
}
function cumYear(Y){
  const now=today(),cy=+now.slice(0,4),cm=+now.slice(5,7),y=+Y;
  const upTo=y<cy?12:y===cy?cm:0,m=yearMonths(Y);let sum=0;
  return m.map((v,i)=>i<upTo?(sum+=v):null);
}
function niceMax(v){const e=Math.pow(10,Math.floor(Math.log10(Math.max(v,1))));for(const f of [1,2,2.5,5,10])if(f*e>=v)return f*e;return 10*e}
function compareBlock(Y,P){
  const cur=cumYear(Y),prv=cumYear(P);
  const lastC=cur.reduce((a,v,i)=>v===null?a:i,-1),lastP=prv.reduce((a,v,i)=>v===null?a:i,-1);
  const hasP=lastP>=0&&prv[lastP]>0;
  const maxV=Math.max(1,...cur.filter(v=>v!==null),...prv.filter(v=>v!==null));
  const top=niceMax(maxV/100),ticks=4;
  const W=640,H=320,L=70,R=76,T=20,B=36,pw=W-L-R,ph=H-T-B;
  const X=i=>L+i*pw/11,Yp=c=>T+ph-(c/100)/top*ph;
  const path=a=>a.map((v,i)=>v===null?'':`${i&&a[i-1]!==null?'L':'M'}${X(i).toFixed(1)} ${Yp(v).toFixed(1)}`).join(' ');
  const grid=Array.from({length:ticks+1},(_,k)=>{const v=top*k/ticks,y=Yp(v*100).toFixed(1);
    return `<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L-8}" y="${(+y+4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--mute)">${EUR0.format(v)}</text>`}).join('');
  const xl=MSHORT.map((m,i)=>`<text x="${X(i).toFixed(1)}" y="${H-12}" text-anchor="middle" font-size="12" fill="var(--mute)">${m}</text>`).join('');
  const C1='#1f9d5a',C2='#e08a1e';
  const line=(a,col,dash)=>a.some(v=>v!==null)?`<path d="${path(a)}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${dash?' stroke-dasharray="7 5"':''}/>`:'';
  const ly={};
  if(lastC>=0)ly.c=Yp(cur[lastC])+4;
  if(lastP>=0&&hasP)ly.p=Yp(prv[lastP])+4;
  if(ly.c!==undefined&&ly.p!==undefined&&Math.abs(ly.c-ly.p)<17){if(ly.c<=ly.p){ly.c=ly.p-17>=T?ly.p-17:ly.c;if(Math.abs(ly.c-ly.p)<17)ly.p=ly.c+17}else{ly.p=ly.c-17>=T?ly.c-17:ly.p;if(Math.abs(ly.c-ly.p)<17)ly.c=ly.p+17}}
  const dot=(a,last,col,y)=>last>=0?`<circle cx="${X(last).toFixed(1)}" cy="${Yp(a[last]).toFixed(1)}" r="5" fill="${col}"/><text x="${(X(last)+10).toFixed(1)}" y="${y.toFixed(1)}" font-size="13" font-weight="700" fill="${col}">${EUR0.format(a[last]/100)}</text>`:'';
  let txt='';
  if(lastC>=0&&hasP){
    const a=cur[lastC],b=prv[lastC];
    if(b>0&&lastC<=lastP){const d=a-b;txt=`<p class="hint">Bis ${MONTHS[lastC]}: ${Y} ${eur(a)}, ${P} ${eur(b)}. Das sind ${eur(Math.abs(d))} ${d>0?'mehr':d<0?'weniger':'gleich viel'} als im Vorjahr.</p>`}
  }else if(!hasP)txt=`<p class="hint">Für ${P} gibt es keine Ausgaben zum Vergleichen.</p>`;
  const alt=`Liniendiagramm: aufsummierte Ausgaben je Monat, ${Y} gegen ${P}`;
  return `<h3>Jahresvergleich: aufsummierte Ausgaben</h3>
    <div class="legend"><span><i style="background:${C1}"></i>${Y}</span>${hasP?`<span><i style="background:${C2}"></i>${P}</span>`:''}</div>
    <div class="cmp"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${alt}">${grid}${xl}${hasP?line(prv,C2,true):''}${line(cur,C1)}${hasP?dot(prv,lastP,C2,ly.p):''}${dot(cur,lastC,C1,ly.c)}</svg></div>${txt}`;
}

document.getElementById('views').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)});

/* ---------- Sichern und Laden (manueller Abgleich, z. B. über Google Drive) ---------- */
let installEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;renderSync()});
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const dmy=t=>new Date(t).toLocaleDateString('de-DE',{day:'numeric',month:'short'});
const dmyt=t=>new Date(t).toLocaleString('de-DE',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
function unsaved(){const c=+lsGet('hb-lastchange')||0,b=+lsGet('hb-lastbackup')||0;return c>b}
function renderSync(){
  const b=$('syncbtn'),last=+lsGet('hb-lastbackup')||0,u=unsaved();
  b.className='syncpill '+(u?'warn':'ok');
  b.innerHTML=`<i></i>${u?(last?'Änderungen sichern':'Daten sichern'):'Gesichert · '+esc(dmy(last))}`;
  $('note').textContent='Die Daten werden auf diesem Gerät gespeichert. Mit „Sichern“ legst du eine Kopie ab, zum Beispiel in Google Drive.';
  if($('setdlg').open)renderSettings();
}
function backupFile(){
  const name=`haushaltsbuch-${today()}.json`,txt=JSON.stringify(Store.snapshot());
  for(const type of ['application/json','text/plain']){
    const f=new File([txt],name,{type});
    if(navigator.canShare&&navigator.canShare({files:[f]}))return {f,share:true};
  }
  return {f:new File([txt],name,{type:'application/json'}),share:false};
}
function download(f){
  const u=URL.createObjectURL(f),l=document.createElement('a');l.href=u;l.download=f.name;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
/* Manche Tablets (z. B. Lenovo) schließen den Datei-Dialog sofort wieder.
   Geht er schneller zu, als ein Mensch tippen kann, merken wir uns das und nehmen beim nächsten Mal einen anderen Weg. */
const FAST=1500;
const canPick=()=>'showSaveFilePicker' in window&&window.self===window.top&&lsGet('hb-nopick')!=='1';
function pickFailed(){lsSet('hb-nopick','1');if($('setdlg').open)renderSettings();flash('Der Speicherdialog hat sich gleich wieder geschlossen. Bitte noch einmal tippen, dann geht es über einen anderen Weg.')}
async function savePicked(f){
  const t0=Date.now();
  try{
    const h=await showSaveFilePicker({suggestedName:f.name,types:[{description:'Haushaltsbuch-Sicherung',accept:{'application/json':['.json']}}]});
    const w=await h.createWritable();await w.write(f);await w.close();markSaved();flash('Sicherung gespeichert');
  }catch(e){
    if(e&&e.name==='AbortError'){if(Date.now()-t0<FAST)pickFailed();return}
    download(f);markSaved();flash('Sicherung heruntergeladen');
  }
}
function markSaved(){lsSet('hb-lastbackup',String(Date.now()));renderSync()}
function renderSettings(){
  const last=+lsGet('hb-lastbackup')||0,sh=backupFile().share,pk=canPick();
  let h=`<h2>Sichern und Laden</h2>
  <p>Alles wird auf diesem Gerät gespeichert, auch ohne Internet. ${last?`Zuletzt gesichert am ${esc(dmyt(last))} Uhr.`:'Noch keine Sicherung gemacht.'}${unsaved()&&last?' Seitdem gibt es Änderungen.':''}</p>
  <h3>Sichern</h3>
  <p class="muted">${pk?'Öffnet einen Speicherdialog. Wähle dort „Drive“ (oder einen anderen Ordner), am besten einen Ordner „Haushaltsbuch“, und tippe auf „Speichern“.':sh?'Speichert alle Daten in einer Datei. Im Menü, das sich öffnet, wählst du „Drive“ (Android) oder „In Dateien sichern“ und dort Google Drive (iPhone/iPad), am besten in einen Ordner „Haushaltsbuch“.':'Lädt alle Daten als Datei herunter. Leg sie am besten in Google Drive in einen Ordner „Haushaltsbuch“.'}</p>
  <div class="pbtns"><button class="add" data-act="bk-save">Jetzt sichern</button>${sh||pk?`<button class="ghost" data-act="bk-dl">Nur herunterladen</button>`:''}</div>
  <h3>Laden</h3>
  <p class="muted">Nur nötig, wenn Daten verloren gingen oder du ein neues Gerät hast. Wähle die neueste Sicherungsdatei, zum Beispiel aus Google Drive. Sie wird mit den Daten auf diesem Gerät zusammengeführt.</p>
  <div class="pbtns"><button class="ghost" data-act="bk-load">Sicherung laden</button></div><p class="hint">Hier kannst du auch eine einzelne Artikelliste laden. Sie kommt in das Geschäft mit gleichem Namen.</p>
`;
  if(lsGet('hb-nopick')==='1'||+lsGet('hb-openway'))h+=`<p class="hint">Der Datei-Dialog hatte sich auf diesem Gerät sofort geschlossen, deshalb wird ein anderer Weg benutzt. <button class="ghost" data-act="pick-reset">Zurücksetzen</button></p>`;
  if(installEvt)h+=`<h3>App installieren</h3><div class="pbtns"><button class="add" data-act="install">Auf diesem Gerät installieren</button></div>`;
  else if(!matchMedia('(display-mode: standalone)').matches)h+=`<h3>App installieren</h3><p class="muted">iPhone/iPad: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“. Android: im Chrome-Menü (⋮) „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p>`;
  h+=`<div class="pbtns" style="margin-top:18px"><button class="ghost" data-act="set-close">Schließen</button></div><p class="hint">Version ${esc(window.HB_VERSION||'')}</p>`;
  $('setbody').innerHTML=h;
}
function syncClick(a){
  if(a==='sync-open'){renderSettings();$('setdlg').showModal()}
  if(a==='set-close')$('setdlg').close();
  if(a==='install'&&installEvt){installEvt.prompt();installEvt=null;renderSettings()}
  if(a==='bk-dl'){download(backupFile().f);markSaved();flash('Sicherung heruntergeladen')}
  if(a==='bk-load'){importMode='all';openFile()}
  if(a==='list-load'){importMode='list';openFile()}
  if(a==='pick-reset'){lsSet('hb-nopick','');lsSet('hb-openway','');renderSettings();flash('Dateiauswahl zurückgesetzt')}
  if(a==='list-save'){const s=shop();if(s)saveAny(listFile(s),'Liste von '+s.name,false)}
  if(a==='bk-save'){
    const {f,share}=backupFile();
    if(canPick()){savePicked(f);return}
    if(share)navigator.share({files:[f],title:'Haushaltsbuch-Sicherung'}).then(()=>{markSaved();flash('Sicherung gespeichert')},e=>{if(e&&e.name!=='AbortError'){download(f);markSaved();flash('Sicherung heruntergeladen')}});
    else{download(f);markSaved();flash('Sicherung heruntergeladen')}
  }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)syncClick(b.dataset.act)});
/* ---------- Laden: ganze Sicherung oder einzelne Artikelliste ---------- */
let importMode='all';
const nrm=s=>String(s||'').trim().toLowerCase();
function fileFrom(txt,name){
  for(const type of ['application/json','text/plain']){const f=new File([txt],name,{type});if(navigator.canShare&&navigator.canShare({files:[f]}))return {f,share:true}}
  return {f:new File([txt],name,{type:'application/json'}),share:false};
}
/* Speichern: Speicherdialog, sonst Teilen-Menü, sonst Download */
function saveAny({f,share},what,isBackup){
  const ok=m=>{if(isBackup)markSaved();flash(m)};
  if(canPick()){
    const t0=Date.now();
    (async()=>{try{const h=await showSaveFilePicker({suggestedName:f.name,types:[{description:what,accept:{'application/json':['.json']}}]});const w=await h.createWritable();await w.write(f);await w.close();ok(what+' gespeichert')}
      catch(e){if(e&&e.name==='AbortError'){if(Date.now()-t0<FAST)pickFailed();return}download(f);ok(what+' heruntergeladen')}})();return;
  }
  if(share){navigator.share({files:[f],title:what}).then(()=>ok(what+' gespeichert'),e=>{if(e&&e.name!=='AbortError'){download(f);ok(what+' heruntergeladen')}});return}
  download(f);ok(what+' heruntergeladen');
}
function listFile(s){
  const its=items.filter(x=>x.shop===s.id).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de')).map(x=>({name:x.name,qty:x.qty||'',cat:x.cat}));
  const used=new Set(its.map(x=>x.cat));
  const txt=JSON.stringify({type:'hb-liste',v:1,shop:s.name,date:today(),items:its,cats:customCats.filter(c=>used.has(c.k))},null,1);
  const slug=nrm(s.name).replace(/[^a-z0-9äöüß]+/g,'-').replace(/^-+|-+$/g,'')||'liste';
  return fileFrom(txt,`einkaufsliste-${slug}.json`);
}
/* eine Artikelliste in ein Geschäft laden: fehlende Artikel kommen dazu, vorhandene bleiben */
function importList(j,target){
  let s=target;
  if(!s){s=shops.find(x=>nrm(x.name)===nrm(j.shop));
    if(!s){s={id:'s'+newId(),name:String(j.shop||'Geladene Liste').slice(0,30)};Store.setMeta('shops',[...shops,s])}}
  const catMap={};const add=[];
  for(const c of Array.isArray(j.cats)?j.cats:[]){
    if(!c||!c.k)continue;
    const same=CATS.find(x=>x.k===c.k)||CATS.find(x=>nrm(x.n)===nrm(c.n));
    if(same)catMap[c.k]=same.k;else add.push({k:c.k,n:String(c.n||'Eigene Kategorie').slice(0,30)});
  }
  if(add.length)Store.setMeta('cats',[...customCats,...add]);
  const have=new Set(items.filter(x=>x.shop===s.id).map(x=>nrm(x.name)));
  let n=0,skip=0;
  for(const x of Array.isArray(j.items)?j.items:[]){
    const name=String(x&&x.name||'').trim().slice(0,60);if(!name)continue;
    if(have.has(nrm(name))){skip++;continue}
    have.add(nrm(name));
    const cat=catMap[x.cat]||x.cat;
    Store.put('items',{id:newId(),shop:s.id,name,qty:String(x.qty||'').slice(0,20),cat:CMAP[cat]||add.some(c=>c.k===cat)?cat:guess(name),done:false,t:Date.now()});n++;
  }
  pick(s.id);if(view!=='zettel')setView('zettel');
  return `${n} Artikel in ${s.name} geladen`+(skip?`, ${skip} waren schon da`:'');
}
/* ganze Sicherung zusammenführen. Geschäfte, Kategorien und Arten werden vereinigt,
   gleichnamige Geschäfte zusammengelegt, damit keine Artikel unsichtbar werden. */
function importBackup(j){
  const before=shops.slice(),beforeCats=customCats.slice(),beforeKinds=JSON.parse(JSON.stringify(kindsCustom||{}));
  const rs=j.meta&&j.meta.shops&&Array.isArray(j.meta.shops.v)?j.meta.shops.v.filter(x=>x&&x.id):[];
  const map={};
  for(const r of rs){if(before.some(x=>x.id===r.id))continue;const l=before.find(x=>nrm(x.name)===nrm(r.name));if(l)map[r.id]=l.id}
  for(const c of ['items','purchases'])for(const x of Object.values(j.cols[c]||{}))if(x&&map[x.shop])x.shop=map[x.shop];
  const nItems=Object.values(j.cols.items||{}).filter(x=>x&&!x._del).length;
  const m=Store.merge(j);
  loadAll();
  /* Geschäfte vereinigen */
  const list=shops.slice();let ch=false;
  for(const s of [...before,...rs]){
    if(map[s.id]||list.some(x=>x.id===s.id))continue;
    if(!items.some(i=>i.shop===s.id))continue;
    const twin=list.find(x=>nrm(x.name)===nrm(s.name));
    if(twin){for(const i of items.filter(i=>i.shop===s.id))Store.put('items',{...i,shop:twin.id});continue}
    list.push({id:s.id,name:s.name});ch=true;
  }
  /* Artikel ohne bekanntes Geschäft sichtbar machen */
  const lost=items.filter(i=>!list.some(s=>s.id===i.shop));
  if(lost.length){const s={id:'s'+newId(),name:'Ohne Geschäft'};list.push(s);ch=true;for(const i of lost)Store.put('items',{...i,shop:s.id})}
  if(ch)Store.setMeta('shops',list);
  /* Kategorien und Arten vereinigen */
  const rc=j.meta&&j.meta.cats&&Array.isArray(j.meta.cats.v)?j.meta.cats.v:[];
  const cl=customCats.slice();let cc=false;
  for(const c of [...beforeCats,...rc])if(c&&c.k&&!cl.some(x=>x.k===c.k)){cl.push(c);cc=true}
  if(cc)Store.setMeta('cats',cl);
  const rk=j.meta&&j.meta.kinds&&j.meta.kinds.v||{};const kl=JSON.parse(JSON.stringify(kindsCustom||{}));let kc=false;
  for(const src of [beforeKinds,rk])for(const [a,arr] of Object.entries(src||{}))if(Array.isArray(arr)){if(!Array.isArray(kl[a]))kl[a]=[];for(const k of arr)if(!kl[a].includes(k)){kl[a].push(k);kc=true}}
  if(kc)Store.setMeta('kinds',kl);
  loadAll();render();renderSync();
  const nShops=new Set(Object.values(j.cols.items||{}).filter(x=>x&&!x._del).map(x=>x.shop)).size;
  return m.local||ch||cc||kc?`Sicherung geladen: ${nItems} Artikel aus ${nShops} Geschäft${nShops===1?'':'en'}`:'Alles war schon aktuell';
}
/* Datei öffnen. Drei Wege, falls einer auf dem Gerät sofort zugeht:
   0 = normale Dateiauswahl, 1 = System-Dialog „Dateien“, 2 = Dateiauswahl nur für .json */
const canOpenPick=()=>'showOpenFilePicker' in window&&window.self===window.top;
function openWay(){let w=+lsGet('hb-openway')||0;if(w===1&&!canOpenPick())w=2;return w%3}
function openFailed(w){let n=(w+1)%3;if(n===1&&!canOpenPick())n=2;lsSet('hb-openway',String(n));if($('setdlg').open)renderSettings();
  flash('Die Dateiauswahl hat sich gleich wieder geschlossen. Bitte noch einmal tippen, dann geht es über einen anderen Weg.')}
let openT0=0,openW=0;
async function openFile(){
  const w=openWay();openT0=Date.now();openW=w;
  if(w===1){
    try{const [h]=await showOpenFilePicker({multiple:false});const f=await h.getFile();if(f)importFile(f)}
    catch(e){if(e&&e.name==='AbortError'&&Date.now()-openT0<FAST)openFailed(w)}
    return;
  }
  const inp=$('impfile');
  if(w===2)inp.setAttribute('accept','.json,application/json,text/plain');else inp.removeAttribute('accept');
  inp.click();
}
$('impfile').addEventListener('cancel',()=>{if(Date.now()-openT0<FAST)openFailed(openW)});
$('impfile').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';if(f)importFile(f);
});
async function importFile(f){
  let j=null;
  try{j=JSON.parse((await f.text()).replace(/^﻿/,''))}catch(err){}
  try{
    if(j&&j.type==='hb-liste'){const msg=importList(j,importMode==='list'?shop():null);$('setdlg').open&&$('setdlg').close();flash(msg);return}
    if(j&&j.cols&&typeof j.cols==='object'){
      if(importMode==='list'){/* ganze Sicherung im Zettel gewählt: nur die Artikel dieses Geschäfts holen */
        const rs=j.meta&&j.meta.shops&&j.meta.shops.v||[];const s=shop();const r=rs.find(x=>nrm(x.name)===nrm(s.name));
        const its=Object.values(j.cols.items||{}).filter(x=>x&&!x._del&&(r?x.shop===r.id:true));
        flash(importList({items:its,cats:j.meta&&j.meta.cats&&j.meta.cats.v||[]},s));return}
      const msg=importBackup(j);$('setdlg').open&&$('setdlg').close();flash(msg);return}
    throw 0;
  }catch(err){flash('Diese Datei ist keine Sicherung vom Haushaltsbuch ('+(f.name||'ohne Name')+').')}
}
$('setdlg').addEventListener('click',e=>{if(e.target===$('setdlg'))$('setdlg').close()});

Store.onChange(local=>{if(local)lsSet('hb-lastchange',String(Date.now()));loadAll();render();renderSync()});
(async()=>{
  await Store.load();
  loadAll();render();renderSync();
})();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
