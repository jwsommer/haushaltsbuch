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
  let h=`<div class="mrow"><label for="rn">Geschäft umbenennen</label><div class="confirm"><input id="rn" value="${esc(s.name)}" maxlength="30" enterkeyhint="done"><button class="ghost" data-act="rename">Speichern</button></div></div>`;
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
  scanClick(a,b);areaClick(a,b);
  if(a==='pedit'){const p=purchases.find(x=>x.id===b.dataset.id);if(p&&Array.isArray(p.lines)&&p.lines.length){editWithLines(p)}else if(p){pmode='manual';render();pEdit=p.id;fillPurchSelects();$('pamt').value=((p.amount||0)/100).toFixed(2).replace('.',',');$('pdate').value=p.date;$('pshop').value=p.shop;$('pcat').value=CMAP[p.cat]?p.cat:'';$('pnote').value=p.note||'';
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
  if(scan.stage==='review'&&$('scanbox').innerHTML){document.querySelectorAll('#pmodes button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.pmode===pmode)));$('pform').hidden=pmode!=='manual';$('scanbox').hidden=pmode!=='scan'}
  else drawScan();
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


/* ---------- Kassenbon scannen ---------- */
let pmode='manual';try{if(localStorage.getItem('ez-pmode')==='scan')pmode='scan'}catch(e){}
/* Texterkennung läuft komplett auf dem Gerät (Tesseract.js, Deutsch). Das Foto verlässt das Gerät nicht. */
let scanOk=true,scan={stage:'idle'},scanRun=0,ocrWorker=null,ocrReady=null;
function catParts(p){
  const lines=Array.isArray(p.lines)?p.lines:[];
  if(!lines.length)return [[catName(p.cat)||'Ohne Kategorie',p.amount||0]];
  const out=[];let used=0;
  for(const l of lines){const v=Math.round(l.price||0);used+=v;out.push([catName(l.cat)||'Ohne Kategorie',v])}
  const rest=(p.amount||0)-used;if(rest)out.push([catName(p.cat)||'Ohne Kategorie',rest]);
  return out;
}
function sumCats(list){const m=new Map();for(const p of list)for(const [k,v] of catParts(p))m.set(k,(m.get(k)||0)+v);return [...m.entries()].filter(e=>e[1]).sort((a,b)=>b[1]-a[1])}
const cents=v=>{const n=typeof v==='number'?v:parseEuro(v);return isFinite(n)?n:NaN};
const euroIn=c=>isFinite(c)?(c/100).toFixed(2).replace('.',','):'';

function catOpts(sel){return CATS.map(c=>`<option value="${esc(c.k)}"${c.k===sel?' selected':''}>${c.h}</option>`).join('')}
function shopOpts(sel){let o=shops.map(s=>`<option value="${esc(s.id)}"${s.id===sel?' selected':''}>${esc(s.name)}</option>`).join('');if(sel&&!shops.some(s=>s.id===sel))o+=`<option value="${esc(sel)}" selected>${esc(scan.shopName||'Unbekannt')}</option>`;return o}
function matchShop(raw){
  if(!raw)return null;const r=String(raw).toLowerCase();
  return shops.find(s=>r.includes(s.name.toLowerCase())||s.name.toLowerCase().includes(r))||null;
}
function setPMode(m){pmode=m;try{localStorage.setItem('ez-pmode',m)}catch(e){}render()}

function drawScan(){
  const box=$('scanbox');
  document.querySelectorAll('#pmodes button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.pmode===pmode)));
  $('pform').hidden=pmode!=='manual';box.hidden=pmode!=='scan';
  if(pmode!=='scan')return;
  const pick=`<div class="scanbtns"><label class="add camlab">Foto vom Bon machen<input type="file" accept="image/*" capture="environment" data-scan="1"></label><label class="ghost camlab">Bild auswählen<input type="file" accept="image/*" data-scan="1"></label></div>`;
  if(scan.stage==='idle'||scan.stage==='error'){
    box.innerHTML=`<h2>Kassenbon scannen</h2><p class="muted">Fotografiere den Kassenbon gerade, flach und gut beleuchtet, möglichst ohne Schatten. Die Texterkennung läuft direkt auf diesem Gerät und liest Geschäft, Datum, Artikel und Preise. Vor dem Speichern kannst du alles prüfen und korrigieren. Ein Bon, der schon gespeichert ist, wird erkannt und nicht doppelt gezählt.</p>${scan.stage==='error'?`<p class="perr">${esc(scan.msg)}</p>`:''}${pick}`;return}
  if(scan.stage==='busy'){
    box.innerHTML=`<h2>Kassenbon scannen</h2><div class="busy">${scan.img?`<img src="${scan.img}" alt="Foto vom Kassenbon">`:''}<div><p><span class="spin"></span> <span id="scanprog">${esc(scan.prog||'Texterkennung startet …')}</span></p><p class="muted" style="font-size:14px">Beim ersten Mal wird die Texterkennung geladen (etwa 5 MB), danach geht es schneller und auch ohne Internet.</p><button type="button" class="ghost" data-act="scan-cancel">Abbrechen</button></div></div>`;return}
  if(scan.stage==='dup'){
    const d=scan.dup;
    box.innerHTML=`<h2>Diesen Bon gibt es schon</h2><div class="dupbox"><p><b>Der Kassenbon ist bereits gespeichert</b> und wurde deshalb nicht noch einmal erfasst.</p><p class="muted">${esc(shopName(d))} · ${esc(fmtDate(d.date))}${d.time?` · ${esc(d.time)} Uhr`:''} · <b>${eur(d.amount)}</b>${d.lines&&d.lines.length?` · ${d.lines.length} Posten`:''}</p></div>
    <div class="pbtns"><button type="button" class="ghost" data-act="dup-show" data-id="${esc(d.id)}">Gespeicherten Einkauf zeigen</button><button type="button" class="ghost" data-act="scan-discard">Fertig</button></div>${pick}`;return}
  /* review */
  const sumL=scan.lines.reduce((s,l)=>s+(isFinite(l.price)?l.price:0),0);
  const info=[scan.time?scan.time+' Uhr':'',scan.rid?'Bon-Nr. '+scan.rid:''].filter(Boolean).join(' · ');
  box.innerHTML=`<h2>${scan.editId?'Einkauf mit Posten ändern':'Bon prüfen und speichern'}</h2>
  ${scan.img&&!scan.editId?`<details class="ocrraw"><summary>Foto und erkannten Text ansehen</summary><img src="${scan.img}" alt="Foto vom Kassenbon"><pre>${esc(scan.text||'')}</pre></details>`:''}
  ${!scan.editId&&!scan.lines.length?`<p class="perr">Auf dem Foto wurden keine Artikel mit Preisen erkannt. Du kannst sie unten selbst eintragen oder ein schärferes Foto machen.</p>`:''}
  ${scan.shopRaw&&!scan.shopFound?`<p class="muted">Erkannt: „${esc(scan.shopRaw)}“. Wähle das passende Geschäft.</p>`:''}
  <div class="pgrid">
    <label>Geschäft<select id="sshop">${shopOpts(scan.shop)}</select></label>
    <label>Datum<input id="sdate" type="date" value="${esc(scan.date||today())}"></label>
  </div>
  ${info?`<p class="muted" style="margin:6px 0 0;font-size:14px">Auf dem Bon erkannt: ${esc(info)}</p>`:''}
  <div class="lines" id="slines">${scan.lines.map((l,i)=>`<div class="line" data-i="${i}">
    <input class="lname" value="${esc(l.name)}" aria-label="Artikel" maxlength="60">
    <input class="lprice" value="${euroIn(l.price)}" inputmode="decimal" aria-label="Preis in Euro" maxlength="10">
    <select class="lcat" aria-label="Kategorie">${catOpts(CMAP[l.cat]?l.cat:'sonst')}</select>
    <button type="button" class="lx" data-act="line-del" data-i="${i}" aria-label="Zeile entfernen">×</button></div>`).join('')}</div>
  <button type="button" class="ghost" data-act="line-add">+ Zeile</button>
  <div class="pgrid stot">
    <label>Summe laut Bon<input id="stotal" inputmode="decimal" value="${euroIn(scan.total)}" maxlength="12"></label>
    <div class="ssum"><span>Summe der Posten</span><b id="slsum">${eur(sumL)}</b></div>
  </div>
  <p class="perr" id="swarn"></p>
  <label class="wl">Notiz<input id="snote" maxlength="80" value="${esc(scan.note||'')}" placeholder="optional"></label>
  <div id="sdup"></div>
  <div class="pbtns"><button type="button" class="add" data-act="scan-save">${scan.editId?'Änderung speichern':'Einkauf speichern'}</button><button type="button" class="ghost" data-act="scan-discard">Verwerfen</button></div>`;
  checkSum();
}
function readScan(){
  if(scan.stage!=='review'||!$('sshop'))return;
  scan.shop=$('sshop').value;scan.date=$('sdate').value;scan.total=cents($('stotal').value);scan.note=$('snote').value;
  scan.lines=[...document.querySelectorAll('#slines .line')].map(r=>({name:r.querySelector('.lname').value.trim(),price:cents(r.querySelector('.lprice').value),cat:r.querySelector('.lcat').value}));
}
function checkSum(){
  if(!$('slsum'))return;
  const rows=[...document.querySelectorAll('#slines .line')];
  let sum=0,bad=0;for(const r of rows){const v=cents(r.querySelector('.lprice').value);if(isFinite(v))sum+=v;else if(r.querySelector('.lprice').value.trim())bad++}
  $('slsum').textContent=eur(sum);
  const tot=cents($('stotal').value);
  $('swarn').textContent=bad?'Ein Preis ist nicht lesbar. Bitte als Zahl eingeben, z. B. 1,99.':(isFinite(tot)&&tot!==sum?`Die Posten ergeben ${eur(sum)}, der Bon sagt ${eur(tot)}. Gespeichert wird die Summe laut Bon; prüf die Posten, wenn du magst.`:'');
}
const fmtDate=s=>{const d=new Date(s+'T12:00');return isNaN(d)?s:d.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'})};
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('load'));document.head.appendChild(s)})}
function setProg(t){scan.prog=t;const e=$('scanprog');if(e)e.textContent=t}
function getWorker(){
  if(ocrReady)return ocrReady;
  ocrReady=(async()=>{
    if(!window.Tesseract)await loadScript('vendor/tesseract.min.js');
    const base=new URL('vendor/',location.href).href;
    const w=await Tesseract.createWorker('deu',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base+'lang',workerBlobURL:false,
      logger:m=>{if(scan.stage!=='busy')return;
        if(m.status==='recognizing text')setProg(`Text wird erkannt … ${Math.round((m.progress||0)*100)} %`);
        else if(/load|initializ/i.test(m.status||''))setProg('Texterkennung wird geladen …')}});
    await w.setParameters({tessedit_pageseg_mode:'4',preserve_interword_spaces:'1',user_defined_dpi:'300'});
    ocrWorker=w;return w;
  })();
  ocrReady.catch(()=>{ocrReady=null});
  return ocrReady;
}
/* Foto vorbereiten: Graustufen, Kontrast strecken, passende Größe */
async function prepImage(file){
  const bmp=await createImageBitmap(file);
  const k=Math.min(1.6,2400/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bmp,0,0,c.width,c.height);
  const im=g.getImageData(0,0,c.width,c.height),d=im.data,h=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){const y=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000|0;d[i]=y;h[y]++}
  const n=d.length/4;let lo=0,hi=255,a=0;
  for(let i=0;i<256;i++){a+=h[i];if(a>n*.02){lo=i;break}}
  a=0;for(let i=255;i>=0;i--){a+=h[i];if(a>n*.02){hi=i;break}}
  const r=Math.max(1,hi-lo);
  for(let i=0;i<d.length;i+=4){const v=Math.max(0,Math.min(255,(d[i]-lo)*255/r));d[i]=d[i+1]=d[i+2]=v}
  g.putImageData(im,0,0);return c;
}
async function shrink(file){
  try{
    const bmp=await createImageBitmap(file);const k=Math.min(1,1200/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',.85));
  }catch(e){return file}
}
async function fileHash(blob){
  try{const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return [...new Uint8Array(h)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return ''}
}

/* ---- Bon-Text auswerten ---- */
const KNOWN_SHOPS=['Aldi Süd','Aldi Nord','Aldi','Lidl','Edeka','Rewe','Penny','Netto','Kaufland','dm','Rossmann','Müller','Norma','Globus','Real','Tegut','Famila','Marktkauf','Hit','Budni','Denns','Alnatura','Bio Company','Basic','Metro','Ikea','Obi','Bauhaus','Hornbach','Toom','Hagebaumarkt','Action','Tedi','Woolworth','Aral','Shell','Esso','Jet','Totalenergies','Apotheke','Bäckerei'];
const PRICE_RE=/(-?)\s?(\d{1,4})\s?[,.]\s?(\d{2})\s*(-)?\s*(?:€|eur)?\s*(?:[*#]?\s?[a-d0-9]{0,2}\s?[*#]?)?$/i;
const SKIP_RE=/(zwischensumme|zw\.?-?summe|\bsumme\b|\bsum\b|zu zahlen|zahlbetrag|gesamt|endbetrag|\btotal\b|mwst|m\s?w\s?st|\bust\b|steuer|\bnetto\b|\bbrutto\b|gegeben|rück\s?geld|rueckgeld|wechselgeld|\bbar\b|bargeld|ec[- ]?karte|kartenzahlung|girocard|maestro|visa|mastercard|kreditkarte|kontaktlos|payback|punkte|bonus|\btse\b|seriennummer|signatur|transaktion|kasse\b|kassierer|bediener|\bbon\b|\bbeleg\b|belegnr|datum|uhrzeit|\btel\b|telefon|www\.|ust-?id|st\.?-?nr|steuer-?nr|filiale|\bmarkt\b.*\d{3,}|vielen dank|öffnungszeit|terminal|genehmigung|autorisierung|\bbetrag\b|\beur\b\s*$)/i;
const TOTAL_RE=/(zu zahlen|zahlbetrag|endbetrag|gesamtbetrag|\bgesamt\b|\bsumme\b|\btotal\b|\bbetrag\b)/i;
const toCent=m=>{const v=(+m[2])*100+(+m[3]);return (m[1]||m[4])?-v:v};
function cleanName(s){
  s=s.replace(/^\d{4,}\s+/,'').replace(/\s+(?:€|eur)$/i,'').replace(/[|_~=<>{}\[\]]/g,' ').replace(/\s{2,}/g,' ').trim();
  s=s.replace(/\s+[a-d]$/i,'').replace(/[.,:;\-*]+$/,'').trim();
  if(s.length>3&&s===s.toUpperCase())s=s.toLowerCase().replace(/(^|[\s\-\/(])([a-zäöü])/g,(m,a,b)=>a+b.toUpperCase());
  return s.slice(0,60);
}
const letters=s=>(s.match(/[a-zäöüß]/gi)||[]).length;
function parseReceipt(text){
  const raw=String(text||'').split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
  const W=s=>' '+s.toLowerCase().replace(/[^a-zäöüß0-9]+/g,' ').trim()+' ';
  const head=W(raw.slice(0,12).join(' ')),full=W(raw.join(' '));
  let shopId=null,shopRaw='';
  for(const hay of [head,full]){if(shopId)break;for(const s of shops){const n=W(s.name);if(n.trim()&&hay.includes(n)){shopId=s.id;break}}}
  if(!shopId){for(const n of KNOWN_SHOPS)if(full.includes(W(n))){shopRaw=n;break}
    if(!shopRaw)shopRaw=(raw.find(l=>letters(l)>=3)||'').slice(0,40);
    const s=shops.find(x=>W(x.name).trim()&&W(shopRaw).includes(W(x.name)));if(s)shopId=s.id}
  /* Datum und Uhrzeit */
  let date='',time='';const nowY=new Date().getFullYear();
  for(const l of raw){
    const m=l.match(/\b(\d{1,2})\s?[.\-/]\s?(\d{1,2})\s?[.\-/]\s?(\d{4}|\d{2})\b/);
    if(m&&!date){let y=+m[3];if(y<100)y+=2000;const mo=+m[2],d=+m[1];
      if(y>=2000&&y<=nowY+1&&mo>=1&&mo<=12&&d>=1&&d<=31){date=`${y}-${pad(mo)}-${pad(d)}`;const t=l.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);if(t)time=pad(+t[1])+':'+t[2]}}
  }
  if(!time)for(const l of raw){const t=l.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/);if(t&&/uhr|zeit|\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2}|:[0-5]\d:/i.test(l)){time=pad(+t[1])+':'+t[2];break}}
  if(date>today())date='';
  /* Bon-Nummer */
  let rid='';
  const rm=raw.join('\n').match(/(?:bon|beleg|trans(?:aktion)?s?|vorgang|rechnung|quittung)[\s\-]*(?:nr|nummer|no)?\.?\s*[:#]?\s*(\d{3,})/i);
  if(rm)rid=rm[1];
  /* Summe */
  let total=NaN,totalIdx=-1;
  for(let i=0;i<raw.length;i++){const l=raw[i];
    if(TOTAL_RE.test(l)&&!/zwischen|zw\.|netto|mwst|steuer|ust|brutto|punkte|gegeben|rück/i.test(l)){
      let m=l.match(PRICE_RE);if(!m&&raw[i+1])m=raw[i+1].match(/^(-?)\s?(\d{1,4})\s?[,.]\s?(\d{2})(-)?/);
      if(m){total=toCent(m);totalIdx=i;break}}}
  /* Artikel */
  const lines=[];let pend='',lastWasItem=false;
  const end=totalIdx>=0?totalIdx:raw.length;
  for(let i=0;i<end;i++){
    const l=raw[i],m=l.match(PRICE_RE);
    if(SKIP_RE.test(l)){pend='';lastWasItem=false;continue}
    if(!m){if(letters(l)>=3&&!/^\d/.test(l))pend=l;else pend='';lastWasItem=false;continue}
    let name=l.slice(0,m.index).trim();
    const detail=/\d\s?[x×*]\s?\d|\/\s?kg|eur\s?\/|€\s?\/|\bstk\b|\bst\.?\s?x/i.test(name)||letters(name)<2;
    if(detail){
      if(pend&&!lastWasItem){name=pend}else{pend='';continue}
    }
    pend='';
    name=cleanName(name);if(letters(name)<2)continue;
    const price=toCent(m);
    if(Math.abs(price)>=100000)continue;
    const neg=price<0||/rabatt|coupon|gutschein|nachlass|preisvorteil|leergut|pfandrück|pfand zur/i.test(name);
    lines.push({name,price:neg?-Math.abs(price):price,cat:guess(name)});lastWasItem=true;
  }
  const sumL=lines.reduce((s,x)=>s+x.price,0);
  if(!isFinite(total)&&lines.length)total=sumL;
  return {shopId,shopRaw,date,time,rid,total,lines};
}
/* Ist dieser Bon schon gespeichert? strong = sicher derselbe Bon, weak = sehr wahrscheinlich */
function findDup(c){
  let weak=null;
  for(const p of purchases){
    if(c.editId&&p.id===c.editId)continue;
    if(c.ih&&p.ih&&p.ih===c.ih)return {p,strong:true};
    if(p.date!==c.date||p.amount!==c.amount)continue;
    if(c.rid&&p.rid){if(p.rid===c.rid)return {p,strong:true};continue}
    if(c.time&&p.time){if(p.time===c.time)return {p,strong:true};continue}
    if(p.shop===c.shop)weak=weak||p;
  }
  return weak?{p:weak,strong:false}:null;
}
async function runScan(file){
  if(!file)return;
  const run=++scanRun;
  const blob=await shrink(file);
  if(scan.img)URL.revokeObjectURL(scan.img);
  scan={stage:'busy',img:URL.createObjectURL(blob),prog:'Texterkennung startet …'};drawScan();
  try{
    const ih=await fileHash(file);
    const pre=purchases.find(p=>ih&&p.ih===ih);
    if(pre){scan={stage:'dup',dup:pre};drawScan();return}
    const [w,canvas]=await Promise.all([getWorker(),prepImage(file)]);
    if(run!==scanRun)return;
    setProg('Text wird erkannt …');
    const r=await w.recognize(canvas);
    if(run!==scanRun)return;
    const text=r.data.text||'';
    const p=parseReceipt(text);
    const date=p.date||today();
    const shopId=p.shopId||(p.shopRaw?'':'')||(shop()?shop().id:'');
    const total=isFinite(p.total)?p.total:NaN;
    const d=isFinite(total)?findDup({shop:shopId,date,amount:total,time:p.time,rid:p.rid,ih}):null;
    if(d&&d.strong){scan={stage:'dup',dup:d.p};drawScan();flash('Dieser Kassenbon ist schon gespeichert und wurde ignoriert');return}
    scan={stage:'review',img:scan.img,text,ih,shop:shopId,shopFound:!!p.shopId,shopRaw:p.shopRaw,date,time:p.time,rid:p.rid,total,lines:p.lines,note:''};
    drawScan();showDupHint();
  }catch(e){
    if(run!==scanRun)return;
    scan={stage:'error',msg:'Der Bon konnte gerade nicht gelesen werden. Beim allerersten Scan braucht das Gerät Internet, um die Texterkennung zu laden. Versuch es noch einmal oder trag den Einkauf manuell ein.'};
    drawScan();
  }
}
/* Hinweis im Prüfschritt, wenn es einen sehr ähnlichen Einkauf schon gibt */
function showDupHint(){
  const box=$('sdup');if(!box||scan.stage!=='review'||scan.editId)return;
  readScan();
  const amount=isFinite(scan.total)&&scan.total>0?scan.total:scan.lines.reduce((s,l)=>s+(isFinite(l.price)?l.price:0),0);
  const d=findDup({shop:scan.shop,date:scan.date,amount,time:scan.time,rid:scan.rid,ih:scan.ih});
  scan.dupHit=d;
  box.innerHTML=d?`<div class="dupbox"><p><b>${d.strong?'Dieser Bon ist schon gespeichert.':'Achtung, wahrscheinlich doppelt:'}</b> Am ${esc(fmtDate(d.p.date))} gibt es bei ${esc(shopName(d.p))} schon einen Einkauf über ${eur(d.p.amount)}${d.p.time?` (${esc(d.p.time)} Uhr)`:''}.</p>${d.strong?'<p class="muted">Er wird nicht noch einmal gespeichert.</p>':`<label class="chkrow"><input type="checkbox" id="sforce"> Das ist ein anderer Einkauf, trotzdem speichern</label>`}</div>`:'';
}
document.addEventListener('change',e=>{if(e.target.matches('input[data-scan]')){const f=e.target.files&&e.target.files[0];e.target.value='';runScan(f)}});
document.addEventListener('input',e=>{if(e.target.closest('#scanbox')&&(e.target.classList.contains('lprice')||e.target.id==='stotal'))checkSum()});
$('pmodes').addEventListener('click',e=>{const b=e.target.closest('[data-pmode]');if(b)setPMode(b.dataset.pmode)});
function scanClick(a,b){
  if(a==='scan-cancel'){scanRun++;scan={stage:'idle'};drawScan()}
  if(a==='line-add'){readScan();scan.lines.push({name:'',price:NaN,cat:'sonst'});drawScan();showDupHint();const r=document.querySelectorAll('#slines .lname');r[r.length-1]?.focus()}
  if(a==='line-del'){readScan();scan.lines.splice(+b.dataset.i,1);drawScan();showDupHint()}
  if(a==='scan-discard'){scan={stage:'idle'};drawScan()}
  if(a==='dup-show'){const p=purchases.find(x=>x.id===b.dataset.id);scan={stage:'idle'};if(p){pMonth=p.date.slice(0,7);render();setTimeout(()=>{const el=document.querySelector(`[data-act=pedit][data-id="${CSS.escape(p.id)}"]`);if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.closest('li').classList.add('flashrow')}},50)}else drawScan()}
  if(a==='scan-save'){
    readScan();
    const lines=scan.lines.filter(l=>l.name||isFinite(l.price)).map(l=>({name:l.name||'Artikel',price:isFinite(l.price)?l.price:0,cat:l.cat}));
    const sumL=lines.reduce((s,l)=>s+l.price,0);
    const amount=isFinite(scan.total)&&scan.total>0?scan.total:sumL;
    if(!(amount>0)){$('swarn').textContent='Bitte die Summe laut Bon eintragen.';return}
    if(!scan.shop){$('swarn').textContent='Bitte ein Geschäft wählen.';return}
    const date=scan.date||today();
    if(!scan.editId){
      const d=findDup({shop:scan.shop,date,amount,time:scan.time,rid:scan.rid,ih:scan.ih});
      const force=$('sforce')&&$('sforce').checked;
      if(d&&(d.strong||!force)){
        if(d.strong){scan={stage:'dup',dup:d.p};drawScan();flash('Dieser Kassenbon ist schon gespeichert und wurde ignoriert');return}
        showDupHint();$('sdup').scrollIntoView({block:'center',behavior:'smooth'});$('swarn').textContent='Bitte bestätige unten, dass es ein anderer Einkauf ist, oder verwirf den Bon.';return;
      }
    }
    const was=scan.editId;
    const extra=was?null:{src:'scan',time:scan.time||'',rid:scan.rid||'',ih:scan.ih||''};
    const p=savePurchase(amount,date,scan.shop,'',scan.note,scan.editId,lines,extra);
    pMonth=p.date.slice(0,7);if(scan.img)URL.revokeObjectURL(scan.img);scan={stage:'idle'};
    if(was)pmode='manual';
    render();drawScan();flash(was?'Einkauf geändert':`${eur(amount)} bei ${shopName(p)} mit ${lines.length} Posten gespeichert`);
  }
}
document.addEventListener('change',e=>{if(e.target.closest('#scanbox')&&['sshop','sdate','stotal'].includes(e.target.id))showDupHint()});
function editWithLines(p){
  pmode='scan';
  scan={stage:'review',editId:p.id,shop:p.shop,shopName:shopName(p),date:p.date,total:p.amount,lines:p.lines.map(l=>({...l})),note:p.note||''};
  render();drawScan();$('scanbox').scrollIntoView({block:'start',behavior:'smooth'});
}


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
    <h3>Je Bereich</h3><div class="bars">${areaTotals.map(([n,v,c])=>`<div class="brow"><span class="bn">${esc(n)}</span><span class="bt"><i style="width:${(v/Math.max(...areaTotals.map(x=>x[1]))*100).toFixed(1)}%;background:${c}"></i></span><span class="bv">${eur(v)}</span><span class="bp">${Math.round(v/total*100)} %</span></div>`).join('')}</div>
    ${pt?`<h3>Einkäufe je Geschäft</h3>${bars(sumBy(plist,shopName),pt)}`:''}
    ${pt&&cats.length&&(cats.length>1||cats[0][0]!=='Ohne Kategorie')?`<h3>Einkäufe je Kategorie</h3>${bars(cats,pt)}`:''}
    ${AREA_KEYS.map(kindBlock).join('')}
    <h3>Monatsübersicht</h3>
    <div class="scroll"><table class="mtab"><thead><tr><th>Monat</th>${rows.map(r=>`<th>${r.n==='Einkäufe'?'Eink.':r.n==='Haushalt'?'Haush.':r.n==='Wohnung'?'Wohn.':r.n}</th>`).join('')}<th>Summe</th></tr></thead><tbody>${mt.map((v,i)=>`<tr class="${v?'':'zero'}"><td>${MSHORT[i]}</td>${rows.map(r=>`<td>${byM[r.k][i]?EUR0.format(byM[r.k][i]/100).replace(/\s?€/,''):'–'}</td>`).join('')}<td><b>${v?EUR0.format(v/100):'–'}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>Gesamt</td>${rows.map(r=>`<td>${EUR0.format(byM[r.k].reduce((s,x)=>s+x,0)/100).replace(/\s?€/,'')}</td>`).join('')}<td>${EUR0.format(total/100)}</td></tr></tfoot></table></div>
    <p class="hint">Beträge in der Tabelle auf volle Euro gerundet.</p>`;
}

document.getElementById('views').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)});

/* ---------- Konto, Abgleich, Datensicherung ---------- */
let installEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;renderSync()});
const hm=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
function syncLabel(){
  const s=Sync.state;
  if(s==='nocfg')return ['local','Nur auf diesem Gerät'];
  if(s==='signedout')return ['warn','Mit Google anmelden'];
  if(s==='needauth')return ['warn','Abgleich pausiert · antippen'];
  if(s==='syncing')return ['busy','Gleiche ab …'];
  if(s==='ok')return ['ok','Gespeichert · '+hm(Sync.lastOk)];
  if(s==='offline')return ['off','Offline · später abgleichen'];
  if(s==='error')return ['warn','Abgleich-Fehler · antippen'];
  return ['busy','…'];
}
function renderSync(){
  const [k,t]=syncLabel();const b=$('syncbtn');
  b.className='syncpill '+k;b.innerHTML=`<i></i>${esc(t)}`;
  $('note').textContent=Sync.state==='nocfg'?'Die Daten werden auf diesem Gerät gespeichert.':Sync.state==='signedout'?'Die Daten liegen auf diesem Gerät. Melde dich mit Google an, damit sie in deinem Google Drive gesichert und auf allen Geräten gleich sind.':'Die Daten liegen auf diesem Gerät und im Google-Drive-Ordner „Haushaltsbuch“. Ohne Internet geht alles weiter, abgeglichen wird, sobald du wieder online bist.';
  if($('setdlg').open)renderSettings();
}
function renderSettings(){
  const s=Sync.state,on=!['nocfg','signedout'].includes(s);
  let h=`<h2>Konto und Daten</h2>`;
  if(s==='nocfg')h+=`<p>Der Abgleich mit Google Drive ist für diese App noch nicht eingerichtet. Alles wird nur auf diesem Gerät gespeichert.</p>`;
  else if(!on)h+=`<p>Melde dich mit deinem Google-Konto an. Die Daten werden dann in deinem Google Drive im Ordner „Haushaltsbuch“ gespeichert und auf allen Geräten abgeglichen, auf denen du dich anmeldest.</p><div class="pbtns"><button class="add" data-act="sync-in">Mit Google anmelden</button></div>`;
  else{
    h+=`<p>${Sync.user?`Angemeldet als <b>${esc(Sync.user)}</b>.`:'Mit Google angemeldet.'}<br>${s==='ok'?`Zuletzt abgeglichen um ${hm(Sync.lastOk)} Uhr.`:s==='offline'?'Gerade offline. Änderungen werden abgeglichen, sobald wieder Internet da ist.':s==='needauth'?'Die Anmeldung muss kurz erneuert werden.':s==='syncing'?'Wird gerade abgeglichen …':esc(Sync.error||'Der Abgleich hat nicht geklappt.')}</p>
    <div class="pbtns">${s==='needauth'||s==='error'?`<button class="add" data-act="sync-in">Anmeldung erneuern</button>`:''}<button class="ghost" data-act="sync-now">Jetzt abgleichen</button>${Sync.fileId?`<a class="ghost linkbtn" href="https://drive.google.com/file/d/${esc(Sync.fileId)}/view" target="_blank" rel="noopener">In Google Drive ansehen</a>`:''}</div>`;
    if(Sync.canShare)h+=`<h3>Gemeinsam nutzen</h3><p class="muted">Hat dir jemand den Ordner „Haushaltsbuch“ in Google Drive freigegeben? Dann öffne hier die geteilte Datei. Deine bisherigen Einträge auf diesem Gerät werden dabei hinzugefügt.</p><div class="pbtns"><button class="ghost" data-act="sync-pick">Geteilte Daten öffnen</button><button class="ghost" data-act="sync-own">Eigene Daten nutzen</button></div>`;
    h+=`<div class="pbtns" style="margin-top:14px"><button class="ghost warn" data-act="sync-out">Abmelden</button></div>`;
  }
  h+=`<h3>Datensicherung</h3><p class="muted">Speichert alle Daten als Datei, oder liest eine solche Datei ein. Eingelesene Daten werden zu den vorhandenen hinzugefügt, nichts wird überschrieben.</p>
  <div class="pbtns"><button class="ghost" data-act="exp-data">Sicherung herunterladen</button><label class="ghost camlab">Sicherung einlesen<input type="file" accept="application/json,.json" id="impfile"></label></div>`;
  if(installEvt)h+=`<h3>App installieren</h3><div class="pbtns"><button class="add" data-act="install">Auf diesem Gerät installieren</button></div>`;
  else if(!matchMedia('(display-mode: standalone)').matches)h+=`<h3>App installieren</h3><p class="muted">iPhone/iPad: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“. Android: im Chrome-Menü (⋮) „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p>`;
  h+=`<div class="pbtns" style="margin-top:18px"><button class="ghost" data-act="set-close">Schließen</button></div><p class="hint">Version ${esc(window.HB_VERSION||'')}</p>`;
  $('setbody').innerHTML=h;
}
function syncClick(a){
  if(a==='sync-open'){
    if(Sync.state==='signedout'||Sync.state==='needauth'){Sync.signIn();return}
    renderSettings();$('setdlg').showModal();
  }
  if(a==='set-close')$('setdlg').close();
  if(a==='sync-in')Sync.signIn();
  if(a==='sync-now')Sync.syncNow();
  if(a==='sync-out'){Sync.signOut();flash('Abgemeldet. Die Daten bleiben auf diesem Gerät.')}
  if(a==='sync-pick')Sync.pickShared().then(ok=>{if(ok)flash('Geteilte Daten werden geladen …')},e=>flash(e.message));
  if(a==='sync-own'){Sync.useOwn();flash('Eigene Daten werden geladen …')}
  if(a==='install'&&installEvt){installEvt.prompt();installEvt=null;renderSettings()}
  if(a==='exp-data'){
    const blob=new Blob([JSON.stringify(Store.snapshot())],{type:'application/json'});
    const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download=`haushaltsbuch-sicherung-${today()}.json`;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
  }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)syncClick(b.dataset.act)});
document.addEventListener('change',async e=>{
  if(e.target.id!=='impfile')return;const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{const j=JSON.parse(await f.text());if(!j||!j.cols)throw 0;Store.merge(j);Sync.schedule(0);loadAll();render();flash('Sicherung eingelesen')}
  catch(err){flash('Diese Datei ist keine Sicherung vom Haushaltsbuch.')}
});
$('setdlg').addEventListener('click',e=>{if(e.target===$('setdlg'))$('setdlg').close()});

Store.onChange(()=>{loadAll();render()});
Sync.onChange(renderSync);
(async()=>{
  await Store.load();
  loadAll();render();renderSync();
  Sync.init();
})();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
