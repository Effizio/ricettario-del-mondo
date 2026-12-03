/* Il Ricettario del Mondo — logica dell'applicazione */
(function(){
"use strict";
/* Il Ricettario del Mondo — Autore: Davide Miocic */
const VERSIONE = "2.0";
const AUTORE = "Davide Miocic";
const REPO = "Effizio/ricettario-del-mondo";
const UPD_DEFAULT = "https://raw.githubusercontent.com/"+REPO+"/main/aggiornamento.json";
const UPD_VECCHIO = "https://raw.githubusercontent.com/Effizio/ricettario-aggiornamenti/main/aggiornamento.json";
const IS_ANDROID = !!window.AndroidApp;
// Versione scaricata dal Play Store: gli aggiornamenti dell'app li gestisce Google Play
const IS_PLAY = IS_ANDROID && typeof window.AndroidApp.canale === "function" && window.AndroidApp.canale() === "play";
const KINDS = ["ricette","alimenti","conservazione","patogeni"];

/* ---------------- Archivio locale ---------------- */
const LS = {
  get(k,d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ toast("Spazio di archiviazione pieno: riduci le foto caricate"); return false; } }
};
let user = LS.get("rm_user", {});
KINDS.forEach(k => { if(!Array.isArray(user[k])) user[k] = []; });
let favs = LS.get("rm_fav", []);
let imgCache = LS.get("rm_img", {});
let saveImgTimer = null;
const IDB = (()=>{ let dbp=null;
  const open=()=>dbp||(dbp=new Promise((res,rej)=>{ const r=indexedDB.open("ricettario",1); r.onupgradeneeded=()=>r.result.createObjectStore("img"); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }));
  const tx=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{ const t=db.transaction("img",mode); const rq=fn(t.objectStore("img")); t.oncomplete=()=>res(rq&&rq.result); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error); }));
  return { get:k=>tx("readonly",st=>st.get(k)), set:(k,v)=>tx("readwrite",st=>st.put(v,k)), del:k=>tx("readwrite",st=>st.delete(k)) }; })();
const objUrls = {};
async function idbUrl(key){ if(objUrls[key]) return objUrls[key]; const b=await IDB.get(key); if(!b) return null; return objUrls[key]=URL.createObjectURL(b); }
function blobToDataURL(b){ return new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.readAsDataURL(b); }); }
async function dataURLToBlob(d){ return (await fetch(d)).blob(); }
let remote = LS.get("rm_remote", null);
let offIdx = LS.get("rm_off", {});
let offSt = Object.assign({auto:true, ricette:0, quotaGiorno:"", ultimo:0}, LS.get("rm_offst", {}));
function saveOff(){ LS.set("rm_off", offIdx); LS.set("rm_offst", offSt); }
let updCfg = Object.assign({url:UPD_DEFAULT, auto:true, last:0, esito:""}, LS.get("rm_updcfg", {}));
if(updCfg.url===UPD_VECCHIO) updCfg.url=UPD_DEFAULT;
function saveUpdCfg(){ LS.set("rm_updcfg", updCfg); }
function saveUser(){ return LS.set("rm_user", user); }
function saveFavs(){ LS.set("rm_fav", favs); }
function saveImgCache(){ clearTimeout(saveImgTimer); saveImgTimer = setTimeout(()=>LS.set("rm_img", imgCache), 400); }

const D = {};
function reload(){
  KINDS.forEach(kind=>{
    const map = new Map();
    (window.DB[kind]||[]).forEach(x=>map.set(x.id, Object.assign({_src:"base"}, x)));
    ((window.DB.aggiornamenti||{})[kind]||[]).forEach(x=>map.set(x.id, Object.assign({_src:"agg"}, x)));
    ((remote||{})[kind]||[]).forEach(x=>{ if(x && x.id && x.nome) map.set(x.id, Object.assign({_src:"online"}, x)); });
    user[kind].forEach(x=>map.set(x.id, Object.assign({_src: map.has(x.id) ? "mod" : "user"}, x)));
    D[kind] = [...map.values()];
    if(kind==="ricette"){ const nomi=new Set(); D[kind].forEach(r=>{ if(!String(r.id).startsWith("web-")){ if(r.en) nomi.add(norm(r.en)); nomi.add(norm(r.nome)); } });
      D[kind]=D[kind].filter(r=>!String(r.id).startsWith("web-") || !(nomi.has(norm(r.en||"")) || nomi.has(norm(r.nome)))); }
    if(kind==="ricette") D[kind].forEach(r=>{ r._cont = r.cont || contOf(r.paese); r._all = allergeniDi(r); });
    if(kind==="alimenti"){ const ex=window.DB.alimentiExtra||{}; D[kind].forEach(a=>{ const e=ex[a.id]; if(e) for(const k in e) if(a[k]===undefined||a[k]==="") a[k]=e[k]; }); }
    if(kind==="conservazione"){ const sg=window.DB.consSegni||{}; D[kind].forEach(c=>{ if(!c.segni && sg[c.id]) c.segni=sg[c.id]; }); }
  });
}
const ALL_EX = {
  latte:/latte di cocco|latte di soia|bevanda di soia|burro di arachidi|burro di cacao|latte condensato di cocco/g,
  glutine:/pasta di (?:gamberi|curry|tamarindo|achiote|mandorle|peperoncin\w*|miso|fave|sesamo|laksa)|farina di (?:mais|riso|ceci|grano saraceno|castagne|mandorle|cocco|manioca)|farina di mais bianca precotta|fecola di manioca|senza glutine|noodles di riso|spaghetti di riso|spaghetti di patata/g,
  "frutta-guscio":/noce moscata|latte di cocco|noce di cocco/g,
  soia:/germogli di soia/g };
const ALL_RX = (window.DB.allergeni||[]).map(a=>({id:a.id, rx:new RegExp("\\b(?:"+a.kw+")","i")}));
function allergeniDi(r){ if(Array.isArray(r.allergeni)) return r.allergeni; const t = norm((r.ingr||[]).join(" | ")); return ALL_RX.filter(a=>a.rx.test(ALL_EX[a.id] ? t.replace(ALL_EX[a.id]," ") : t)).map(a=>a.id); }
const MESI = ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
function diStagione(st,m){ const t=norm(st); if(/import/.test(t)) return false; if(/^tutto l.anno/.test(t)) return true;
  const ms=[]; t.replace(/[a-z]+/g,w=>{ const i=MESI.indexOf(w); if(i>=0) ms.push(i); return w; }); if(!ms.length) return false;
  if(ms.length===1) return ms[0]===m; const a=ms[0], b=ms[1]; return a<=b ? (m>=a&&m<=b) : (m>=a||m<=b); }
function find(kind,id){ return (D[kind]||[]).find(x=>x.id===id); }

/* ---------------- Utilità ---------------- */
const $ = s => document.querySelector(s);
const view = $("#view");
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function norm(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); }
function fmtTempo(m){ m=+m||0; if(m<60) return m+" min"; const h=Math.floor(m/60), r=m%60; return h+" h"+(r?" "+r+" min":""); }
function slug(s){ return norm(s).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50) || ("r"+Date.now()); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }
function go(p){ location.hash = "#/"+p; }
function isFav(id){ return favs.includes(id); }
function favBtn(id){ return `<button class="fav-btn" data-fav="${esc(id)}" title="Aggiungi ai preferiti">${isFav(id)?"❤️":"🤍"}</button>`; }
function uniq(a){ return [...new Set(a)]; }
function count(arr,key){ const m={}; arr.forEach(x=>{ m[x[key]]=(m[x[key]]||0)+1; }); return m; }
function dayIndex(n){ const d=new Date(); const k=d.getFullYear()*1000+Math.floor((d-new Date(d.getFullYear(),0,0))/864e5); return k % n; }

const PORTALI = [["GialloZafferano","giallozafferano.it","it"],["Cucchiaio d'Argento","cucchiaio.it","it"],["Fatto in casa da Benedetta","fattoincasadabenedetta.it","it"],["Cookist","cookist.it","it"],["Misya","misya.info","it"],["Allrecipes","allrecipes.com","en"],["BBC Good Food","bbcgoodfood.com","en"],["Marmiton","marmiton.org","en"]];
const CAT_EMOJI = {"Primi piatti":"🍝","Secondi di carne":"🍖","Secondi di pesce":"🐟","Piatti unici":"🥘","Antipasti e insalate":"🥗","Zuppe":"🍲","Dolci":"🍰","Pizza e pane":"🍕","Salse":"🥣","Contorni e verdure":"🥦"};
const CONT = {"Europa":["Italia","Francia","Spagna","Portogallo","Germania","Austria","Svizzera","Belgio","Regno Unito","Irlanda","Svezia","Norvegia","Polonia","Russia","Ucraina","Ungheria","Grecia","Paesi Bassi","Croazia","Ucraina / Est Europa","Turchia / Grecia"],
  "Asia":["Giappone","Cina","Thailandia","India","India / Regno Unito","Corea del Sud","Vietnam","Indonesia","Malesia","Filippine","Turchia"],
  "Medio Oriente":["Libano","Medio Oriente","Israele","Iran"],
  "Africa":["Marocco","Egitto","Etiopia","Nigeria","Sudafrica","Nord Africa","Tunisia","Kenya"],
  "Nord America":["Stati Uniti","Canada","Messico","Stati Uniti / Messico","Messico / Stati Uniti","Cuba","Giamaica"],
  "Sud America":["Brasile","Argentina","Perù","Colombia","Colombia / Venezuela"],
  "Oceania":["Australia","Australia / Nuova Zelanda","Nuova Zelanda"]};
const CONT_EMOJI = {"Europa":"🏰","Asia":"🏯","Medio Oriente":"🕌","Africa":"🌍","Nord America":"🗽","Sud America":"🌎","Oceania":"🦘","Internazionale":"🌐"};
function contOf(p){ for(const c in CONT){ if(CONT[c].includes(p)) return c; } return "Internazionale"; }
const ALI_EMOJI = {"Verdura":"🥦","Frutta":"🍎","Cereali":"🌾","Legumi":"🫘","Carne":"🥩","Pesce":"🐟","Uova e latticini":"🧀","Grassi e condimenti":"🫒","Frutta secca":"🌰","Erbe e spezie":"🌿","Bevande":"☕"};

/* ---------------- Foto (Wikipedia / TheMealDB, con cache) ---------------- */
let running = 0; const waiting = [];
function limit(fn){ return new Promise((res,rej)=>{ const run=()=>{ running++; fn().then(res,rej).finally(()=>{ running--; if(waiting.length) waiting.shift()(); }); }; running<4 ? run() : waiting.push(run); }); }
class NetErr extends Error{}
async function getJSON(url){
  let r; try{ r = await fetch(url); }catch(e){ throw new NetErr("rete"); }
  if(!r.ok){ if(r.status>=500 || r.status===429) throw new NetErr("server"); return null; }
  return r.json();
}
async function wikiImg(lang,title){
  if(!title) return null;
  const j = await getJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g,"_"))}`);
  if(j && j.thumbnail && j.thumbnail.source) return {t:j.thumbnail.source, o:(j.originalimage&&j.originalimage.source)||j.thumbnail.source};
  return null;
}
async function mealImg(name){
  const j = await getJSON("https://www.themealdb.com/api/json/v1/1/search.php?s="+encodeURIComponent(name));
  const m = j && j.meals && j.meals[0];
  return m && m.strMealThumb ? {t:m.strMealThumb, o:m.strMealThumb} : null;
}
const inflight = {};
function resolveImg(kind,item){
  if(item.img && String(item.img).startsWith("idb:")) return idbUrl(item.img.slice(4)).then(u=>u?{t:u,o:u}:null).catch(()=>null);
  const ok = kind+":"+item.id;
  if(offIdx[ok] && !(item.img && !/^https?:/i.test(item.img))) return idbUrl("auto:"+ok).then(u=>u?{t:u,o:u}:resolveNet(kind,item)).catch(()=>resolveNet(kind,item));
  return resolveNet(kind,item);
}
function resolveNet(kind,item){
  if(item.img) return Promise.resolve({t:item.img, o:item.img});
  const key = kind+":"+item.id+":"+(item.wiki||"");
  if(key in imgCache) return Promise.resolve(imgCache[key]);
  if(inflight[key]) return inflight[key];
  return inflight[key] = (async()=>{
    try{
      let r = await limit(()=>wikiImg("it", item.wiki||item.nome));
      if(!r && kind==="ricette" && item.en) r = await limit(()=>mealImg(item.en));
      if(!r && item.en) r = await limit(()=>wikiImg("en", item.en));
      imgCache[key] = r; saveImgCache(); return r;
    }catch(e){ return null; } finally{ delete inflight[key]; }
  })();
}
function sized(url,w){ return /\/thumb\//.test(url) ? url.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`) : url; }
function phHTML(kind,item,extra,cls){
  return `<div class="ph ${cls||""}" data-k="${kind}" data-id="${esc(item.id)}"><span class="emo">${item.emoji||"🍽️"}</span>${extra||""}</div>`;
}
const io = ("IntersectionObserver" in window) ? new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ io.unobserve(e.target); loadPh(e.target); } }),{rootMargin:"400px"}) : null;
function hydrate(root){ (root||document).querySelectorAll(".ph[data-k]:not([data-h])").forEach(el=>{ el.dataset.h=1; io ? io.observe(el) : loadPh(el); }); }
async function loadPh(el){
  const item = find(el.dataset.k, el.dataset.id); if(!item) return;
  const r = await resolveImg(el.dataset.k, item); if(!r) return;
  const big = el.classList.contains("big");
  const im = new Image(); im.alt = item.nome||""; im.decoding="async";
  const first = big ? sized(r.o===r.t? r.t : r.t, 1280) : sized(r.t, 640);
  const fallbacks = [r.t, r.o].filter(u=>u && u!==first);
  im.onload = ()=>{ im.classList.add("ok"); el.classList.add("has-img"); };
  im.onerror = ()=>{ const n=fallbacks.shift(); if(n) im.src=n; else im.remove(); };
  im.src = first; el.appendChild(im);
}

/* ---------------- Router ---------------- */
const routes = {home, ricette:listRicette, ricetta:showRicetta, alimenti:listAlimenti, alimento:showAlimento,
  conservazione:showCons, sicurezza:listPat, allergeni:showAllergeni, traduttore:showTraduttore, modifica:modificaScheda, nuovo:nuovaScheda, "aggiorna-tutto":()=>{ GTab="offline"; history.replaceState(null,"","#/gestisci"); gestisci(); setTimeout(async()=>{ await scaricaTutto(true); GTab="offline"; if(location.hash==="#/gestisci") gestisci(); },800); }, patogeno:showPat, preferiti, gestisci, cerca};
let lastRoute = "";
function route(){
  const h = decodeURIComponent(location.hash.replace(/^#\/?/,"")) || "home";
  const parts = h.split("/"); const r = parts.shift(); const arg = parts.join("/");
  document.querySelectorAll("#nav a").forEach(a=>{
    const map={ricetta:"ricette",alimento:"alimenti",patogeno:"sicurezza"};
    a.classList.toggle("on", a.dataset.r === (map[r]||r));
  });
  if(r==="ricette" && !arg && lastRoute!=="ricetta"){ RF.noall.clear(); RF.cat.clear(); RF.paese.clear(); RF.diff.clear(); RF._cont.clear(); RF.q=""; RF.tmax=999; }
  lastRoute = r;
  (routes[r]||home)(arg);
  hydrate(view);
  if(!(r==="conservazione" && arg)) window.scrollTo(0,0);
}
window.addEventListener("hashchange", route);

document.addEventListener("click", e=>{
  const f = e.target.closest("[data-fav]");
  if(f){ e.stopPropagation(); e.preventDefault(); const id=f.dataset.fav;
    if(isFav(id)){ favs=favs.filter(x=>x!==id); toast("Rimossa dai preferiti"); } else { favs.push(id); toast("Aggiunta ai preferiti ❤️"); }
    saveFavs(); document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach(b=>b.innerHTML=isFav(id)?"❤️":"🤍");
    if(location.hash.startsWith("#/preferiti")) route(); return; }
  const rp = e.target.closest("[data-ripristina]");
  if(rp){ e.stopPropagation(); const [k,id]=rp.dataset.ripristina.split("/"); if(confirm("Ripristinare il contenuto originale? Le tue modifiche andranno perse.")){ user[k]=user[k].filter(x=>x.id!==id); saveUser(); reload(); toast("Ripristinato"); route(); } return; }
  const el = e.target.closest("[data-elimina]");
  if(el){ e.stopPropagation(); const [k,id]=el.dataset.elimina.split("/"); if(confirm("Eliminare definitivamente questa scheda?")){ user[k]=user[k].filter(x=>x.id!==id); favs=favs.filter(x=>x!==id); saveFavs(); saveUser(); reload(); toast("Eliminata"); go({ricette:"ricette",alimenti:"alimenti",conservazione:"conservazione",patogeni:"sicurezza"}[k]); } return; }
  const g = e.target.closest("[data-go]");
  if(g){ e.preventDefault(); go(g.dataset.go); }
});
const q = $("#q");
q.addEventListener("keydown", e=>{ if(e.key==="Enter" && q.value.trim()){ go("cerca/"+encodeURIComponent(q.value.trim())); } });

/* ---------------- Card ---------------- */
function recipeCard(r){
  return `<article class="card" data-go="ricetta/${esc(r.id)}">
    ${phHTML("ricette", r, `<span class="flag">${r.flag||""} ${esc(r.paese||"")}</span>${r._src==="online"?`<span class="flag" style="left:auto;right:58px;background:#2f7d4f;color:#fff">🆕 Novità</span>`:""}`)}${favBtn(r.id)}
    <div class="card-b"><span class="cat">${esc(r.cat||"")}</span><h3>${esc(r.nome)}</h3><p>${esc(r.desc||"")}</p>
    <div class="meta"><span>⏱ ${fmtTempo(r.tempo)}</span><span class="diff-${esc(r.diff)}">● ${esc(r.diff||"")}</span><span>👥 ${esc(r.porz||"")}</span></div></div></article>`;
}
function foodCard(a){
  return `<article class="card" data-go="alimento/${esc(a.id)}">${phHTML("alimenti", a)}
    <div class="card-b"><span class="cat">${esc(a.cat)}</span><h3>${esc(a.nome)}</h3>
    <div class="meta"><span>🔥 ${a.kcal} kcal</span><span>💪 ${a.prot} g prot.</span></div></div></article>`;
}
function pathCard(p){
  const t = (p.tipo||"").split(" ")[0];
  return `<article class="card path-card t-${t}" data-go="patogeno/${esc(p.id)}">${phHTML("patogeni", p)}
    <div class="card-b"><span><span class="tipo tipo-${t}">${esc(p.tipo)}</span></span><h3>${esc(p.nome)}</h3>
    <p>${esc(p.alimenti)}</p><div class="meta"><span>⏳ ${esc(p.incubazione)}</span>${sev(p.gravita)}</div></div></article>`;
}
function sev(n){ n=+n||1; return `<span class="sev" title="Gravità">${[1,2,3].map(i=>`<i class="${i<=n?"on":""}"></i>`).join("")} ${["","lieve","moderata","alta"][n]}</span>`; }

/* ---------------- HOME ---------------- */
function home(){
  const R = D.ricette; const today = R[dayIndex(R.length)];
  const cats = count(R,"cat"); const paesi = count(R,"paese");
  const topIds = ["pizza-margherita","carbonara","sushi-maki","tiramisu","paella","pad-thai","tikka-masala","hamburger"];
  const top = topIds.map(id=>find("ricette",id)).filter(Boolean);
  const ali = D.alimenti.slice().sort(()=>Math.random()-.5).slice(0,6);
  view.innerHTML = `
  <section class="hero"><div class="hero-bg" id="heroBg"></div><div class="hero-in">
    <span class="kicker">La cucina di tutto il mondo, in italiano</span>
    <h1>Cosa cuciniamo oggi?</h1>
    <p>Le ricette più famose del pianeta spiegate passo passo, con le schede degli alimenti, la guida alla conservazione e alla sicurezza alimentare.</p>
    <form class="hero-search" id="hs" style="margin-bottom:12px"><input placeholder="Es. carbonara, pollo, dolci al cioccolato…"><button>Cerca</button></form>
    <a class="btn ghost sm" href="#/gestisci" style="background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.3)">➕ Aggiungi una tua ricetta</a>
    <div class="hero-stats"><div><b>${R.length}</b><span>Ricette</span></div><div><b>${Object.keys(paesi).length}</b><span>Paesi</span></div><div><b>${D.alimenti.length}</b><span>Alimenti</span></div><div><b>${D.patogeni.length}</b><span>Schede sicurezza</span></div><div><b>${(window.DB.allergeni||[]).length}</b><span>Allergeni</span></div></div>
  </div></section>

  <div class="wrap">
  <section class="section"><div class="h-sec"><div><span class="kicker">Ricetta del giorno</span><h2>Oggi ti proponiamo</h2></div></div>
    <div class="feature" data-go="ricetta/${esc(today.id)}">${phHTML("ricette",today,favBtn(today.id),"big")}
      <div class="feature-b"><span class="kicker">${today.flag||""} ${esc(today.paese)} · ${esc(today.cat)}</span><h3>${esc(today.nome)}</h3><p>${esc(today.desc)}</p>
      <div class="meta"><span>⏱ ${fmtTempo(today.tempo)}</span><span class="diff-${esc(today.diff)}">● ${esc(today.diff)}</span><span>👥 ${today.porz} persone</span></div>
      <div><span class="btn">Vai alla ricetta →</span></div></div></div></section>

  ${(()=>{ const nov=D.ricette.filter(x=>x._src==="online"); return nov.length?`<section class="section"><div class="h-sec"><div><span class="kicker">🆕 Aggiornamento online ${esc((remote&&remote.versione)||"")}</span><h2>Le novità nel ricettario</h2>${remote&&remote.note?`<p>${esc(remote.note)}</p>`:""}</div><a class="more" href="#/gestisci/online-agg">Dettagli →</a></div><div class="grid">${nov.slice(0,8).map(recipeCard).join("")}</div></section>`:""; })()}
  <section class="section"><div class="h-sec"><div><h2>Sfoglia per categoria</h2><p>Dall'antipasto al dolce</p></div><a class="more" href="#/ricette">Tutte le ricette →</a></div>
    <div class="cat-tiles">${Object.keys(cats).sort().map(c=>`<div class="cat-tile" data-go="ricette/cat/${esc(c)}"><span class="e">${CAT_EMOJI[c]||"🍽️"}</span><b>${esc(c)}</b><small>${cats[c]} ricette</small></div>`).join("")}</div></section>

  <section class="section"><div class="h-sec"><div><span class="kicker">I grandi classici</span><h2>Le ricette più famose al mondo</h2></div><a class="more" href="#/ricette">Vedi tutte →</a></div>
    <div class="grid">${top.map(recipeCard).join("")}</div></section>

  <section class="section"><div class="h-sec"><div><h2>Il giro del mondo in cucina</h2><p>Scegli un paese</p></div></div>
    <div class="cat-tiles" style="margin-bottom:18px">${Object.entries(count(R,"_cont")).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<div class="cat-tile" data-go="ricette/cont/${esc(c)}"><span class="e">${CONT_EMOJI[c]||"🌐"}</span><b>${esc(c)}</b><small>${n} ricette</small></div>`).join("")}</div>
    <div class="chips">${Object.keys(paesi).sort().map(p=>{ const f=R.find(r=>r.paese===p).flag||""; return `<span class="chip" data-go="ricette/paese/${esc(p)}">${f} ${esc(p)} <span class="n">${paesi[p]}</span></span>`; }).join("")}</div></section>

  <section class="section"><div class="h-sec"><div><span class="kicker">Enciclopedia</span><h2>Conosci gli alimenti</h2><p>Valori nutrizionali, stagionalità, proprietà e usi in cucina</p></div><a class="more" href="#/alimenti">Tutti gli alimenti →</a></div>
    <div class="grid sm">${ali.map(foodCard).join("")}</div></section>

  <section class="section"><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="feature" style="grid-template-columns:1fr" data-go="conservazione"><div class="feature-b"><span class="kicker">Guida pratica</span><h3>❄️ Conservare i cibi</h3><p>Quanto dura in frigo, in freezer e in dispensa: ${D.conservazione.length} schede e le regole d'oro per non sprecare e mangiare sicuro.</p><div><span class="btn green">Apri la guida →</span></div></div></div>
    <div class="feature" style="grid-template-columns:1fr" data-go="sicurezza"><div class="feature-b"><span class="kicker">Sicurezza alimentare</span><h3>🦠 Virus, batteri e parassiti</h3><p>Norovirus, Salmonella, Listeria, Anisakis, muffe e tossine: ${D.patogeni.length} schede su dove si nascondono, sintomi e come prevenirli.</p><div><span class="btn">Scopri di più →</span></div></div></div>
    <div class="feature" style="grid-template-columns:1fr" data-go="allergeni"><div class="feature-b"><span class="kicker">Allergie e intolleranze</span><h3>⚠️ I 14 allergeni</h3><p>Dove si trovano, dove si nascondono e quali ricette li contengono. Nel ricettario puoi filtrare le ricette "senza" un allergene.</p><div><span class="btn ghost">Apri la guida →</span></div></div></div>
  </div></section>
  </div>`;
  $("#hs").addEventListener("submit", e=>{ e.preventDefault(); const v=e.target.querySelector("input").value.trim(); if(v) go("cerca/"+encodeURIComponent(v)); });
  resolveImg("ricette", today).then(r=>{ if(r){ const bg=$("#heroBg"); if(bg){ const u=sized(r.t,1280); const im=new Image(); im.onload=()=>bg.style.backgroundImage=`url("${u}")`; im.onerror=()=>bg.style.backgroundImage=`url("${r.o}")`; im.src=u; } } });
}

/* ---------------- RICETTE ---------------- */
const RF = {q:"", cat:new Set(), paese:new Set(), diff:new Set(), _cont:new Set(), noall:new Set(), tmax:999, sort:"nome"};
function listRicette(arg){
  if(arg){ const [k,...v]=arg.split("/"); const val=v.join("/"); RF.cat.clear(); RF.paese.clear(); RF.diff.clear(); RF._cont.clear(); RF.q=""; RF.tmax=999;
    if(k==="cat") RF.cat.add(val); if(k==="paese") RF.paese.add(val); if(k==="cont") RF._cont.add(val); }
  const R = D.ricette;
  const group = (key,label,set,emojiMap)=>{ const c=count(R,key); return `<h4>${label}</h4>`+Object.keys(c).sort().map(v=>`<label class="opt"><input type="checkbox" data-f="${key}" value="${esc(v)}" ${set.has(v)?"checked":""}> ${emojiMap?(emojiMap[v]||""):""} ${esc(v)}<span class="n">${c[v]}</span></label>`).join(""); };
  view.innerHTML = `<div class="wrap section">
    <div class="h-sec"><div><span class="kicker">Ricettario</span><h2>Tutte le ricette</h2><p>Filtra per categoria, paese, difficoltà e tempo</p></div><a class="btn" href="#/gestisci">+ Aggiungi ricetta</a></div>
    <div class="list-layout">
      <aside class="filters">
        <h4>Cerca</h4><input class="inp" id="fq" placeholder="Nome o ingrediente…" value="${esc(RF.q)}">
        ${group("_cont","Continente",RF._cont,CONT_EMOJI)}
        ${group("cat","Categoria",RF.cat,CAT_EMOJI)}
        ${group("diff","Difficoltà",RF.diff)}
        <h4>Tempo massimo: <span id="tl">${RF.tmax>=999?"qualsiasi":fmtTempo(RF.tmax)}</span></h4>
        <input type="range" id="ft" min="15" max="250" step="5" value="${Math.min(RF.tmax,250)}">
        <div style="max-height:320px;overflow:auto">${group("paese","Paese",RF.paese)}</div>
        <h4>🚫 Senza allergeni</h4>${(window.DB.allergeni||[]).map(a=>`<label class="opt"><input type="checkbox" data-noall value="${a.id}" ${RF.noall.has(a.id)?"checked":""}> ${a.emoji} senza ${esc(a.nome.toLowerCase())}</label>`).join("")}
        <div style="margin-top:14px"><button class="btn ghost sm" id="freset">Azzera filtri</button></div>
      </aside>
      <div><div class="toolbar"><span class="count" id="cnt"></span>
        <select id="fs"><option value="nome">Ordina: A–Z</option><option value="tempo">Più veloci</option><option value="diff">Più facili</option><option value="paese">Per paese</option></select></div>
        <div class="grid" id="rg"></div></div>
    </div></div>`;
  $("#fs").value = RF.sort;
  const draw = ()=>{
    const nq = norm(RF.q); const dOrd={Facile:1,Media:2,Difficile:3};
    let list = R.filter(r=>(!RF.cat.size||RF.cat.has(r.cat)) && (!RF.paese.size||RF.paese.has(r.paese)) && (!RF.diff.size||RF.diff.has(r.diff)) && (!RF._cont.size||RF._cont.has(r._cont)) && ![...RF.noall].some(x=>r._all.includes(x)) && (+r.tempo||0)<=RF.tmax
      && (!nq || norm(r.nome+" "+r.desc+" "+(r.ingr||[]).join(" ")+" "+r.paese).includes(nq)));
    const s = RF.sort;
    list.sort((a,b)=> s==="tempo" ? a.tempo-b.tempo : s==="diff" ? (dOrd[a.diff]||2)-(dOrd[b.diff]||2) : s==="paese" ? a.paese.localeCompare(b.paese) : a.nome.localeCompare(b.nome));
    $("#cnt").textContent = list.length+" ricett"+(list.length===1?"a":"e");
    $("#rg").innerHTML = list.length ? list.map(recipeCard).join("") : `<div class="empty" style="grid-column:1/-1"><div class="e">🍽️</div>Nessuna ricetta trovata con questi filtri.</div>`;
    hydrate($("#rg"));
  };
  view.querySelectorAll("[data-f]").forEach(cb=>cb.addEventListener("change",()=>{ const set=RF[cb.dataset.f]; cb.checked?set.add(cb.value):set.delete(cb.value); draw(); }));
  view.querySelectorAll("[data-noall]").forEach(cb=>cb.addEventListener("change",()=>{ cb.checked?RF.noall.add(cb.value):RF.noall.delete(cb.value); draw(); }));
  $("#fq").addEventListener("input", e=>{ RF.q=e.target.value; draw(); });
  $("#ft").addEventListener("input", e=>{ const v=+e.target.value; RF.tmax = v>=250?999:v; $("#tl").textContent = RF.tmax>=999?"qualsiasi":fmtTempo(v); draw(); });
  $("#fs").addEventListener("change", e=>{ RF.sort=e.target.value; draw(); });
  $("#freset").addEventListener("click", ()=>{ RF.noall.clear(); RF.cat.clear(); RF.paese.clear(); RF.diff.clear(); RF._cont.clear(); RF.q=""; RF.tmax=999; listRicette(); hydrate(view); });
  draw();
}

const PAT_KEYS = {salmonella:/salmonell|uova crude|uova fresch/i, anisakis:/anisakis|abbattut/i, norovirus:/norovirus/i, "epatite-a":/epatite a|frutti di bosco surgelati/i, ecoli:/e\. ?coli|macinat/i,
  campylobacter:/campylobacter|pollo crudo|pollame/i, "bacillus-cereus":/bacillus|riso cotto/i, "clostridium-perfringens":/perfringens|avanzi/i, vibrio:/vibrio/i, listeria:/listeria/i, "clostridium-botulinum":/botulin|sott'olio/i};
function showRicetta(id){
  const r = find("ricette", id);
  if(!r){ view.innerHTML = `<div class="wrap empty"><div class="e">🤷</div>Ricetta non trovata. <a href="#/ricette">Torna alle ricette</a></div>`; return; }
  const txt = (r.note||"")+" "+(r.ingr||[]).join(" ")+" "+(r.passi||[]).join(" ");
  const pats = Object.keys(PAT_KEYS).filter(k=>PAT_KEYS[k].test(txt)).map(k=>find("patogeni",k)).filter(Boolean);
  const simili = D.ricette.filter(x=>x.cat===r.cat && x.id!==r.id).slice(0,4);
  view.innerHTML = `
  <div class="detail-hero">${phHTML("ricette", r, "", "big")}
    <div class="in"><div class="crumbs"><a href="#/home">Home</a> › <a href="#/ricette">Ricette</a> › <a href="#/ricette/cat/${esc(r.cat)}">${esc(r.cat)}</a></div>
    <h1>${esc(r.nome)}</h1>
    <div class="badges"><span class="badge">${r.flag||"🌍"} ${esc(r.paese)}</span><span class="badge">⏱ ${fmtTempo(r.tempo)}</span><span class="badge">● ${esc(r.diff)}</span><span class="badge">👥 ${esc(r.porz)} porzioni</span>${r._src!=="base"?`<span class="badge">${r._src==="online"?"":"✏️ "}${r._src==="mod"?"modificata da te":r._src==="agg"?"aggiornamento":r._src==="online"?"🆕 aggiornamento online":"ricetta tua"}</span>`:""}</div></div>
  </div>
  <div class="wrap"><div class="detail-body">
    <aside><div class="panel"><h3>🧺 Ingredienti</h3><p class="small-muted" style="margin-top:-8px">Per ${esc(r.porz)} persone · tocca per spuntare</p>
      <ul class="ingr">${(r.ingr||[]).map(i=>`<li><span class="ck">✓</span><span>${esc(i)}</span></li>`).join("")}</ul></div>
      ${(()=>{ const al=(r._all||[]).map(id=>(window.DB.allergeni||[]).find(a=>a.id===id)).filter(Boolean); return `<div class="panel" style="margin-top:18px"><h3>⚠️ Allergeni</h3>${al.length?`<div class="safety-links">${al.map(a=>`<span class="pill gold" data-go="allergeni/${a.id}">${a.emoji} ${esc(a.nome)}</span>`).join("")}</div>`:`<p style="margin:0">Nessuno dei 14 allergeni principali rilevato negli ingredienti.</p>`}<p class="small-muted" style="margin:10px 0 0">Rilevamento automatico e indicativo: controlla sempre le etichette dei prodotti che usi.</p></div>`; })()}
      <div class="panel no-print" style="margin-top:18px"><h3>🔎 Sui portali di cucina</h3><p class="small-muted" style="margin:-6px 0 10px">Confronta questa ricetta con le versioni dei grandi siti (si apre nel browser):</p><div class="safety-links">${PORTALI.map(([n,d,lng])=>`<a class="pill" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent("site:"+d+" "+(lng==="en"?(r.en||r.nome):r.nome))}">${esc(n)}</a>`).join("")}</div></div>
      ${pats.length?`<div class="panel" style="margin-top:18px"><h3>🛡️ Sicurezza</h3><p class="small-muted" style="margin:0">Schede utili per questa ricetta:</p><div class="safety-links">${pats.map(p=>`<span class="pill red" data-go="patogeno/${p.id}">${p.emoji} ${esc(p.nome.split(" (")[0])}</span>`).join("")}</div></div>`:""}
    </aside>
    <div>
      <div class="actions">
        <button class="btn" data-fav="${esc(r.id)}" id="favbig">${isFav(r.id)?"❤️":"🤍"}</button>
        <button class="btn ghost" id="pr">🖨️ Stampa</button>
        <button class="btn ghost" id="cp">📋 Copia testo</button>
        ${daTradurre(r)?`<button class="btn green" id="trad">🌐 Traduci in italiano</button>`:""}
        <button class="btn ghost" data-go="gestisci/modifica/${esc(r.id)}">✏️ Modifica</button>
        <button class="btn ghost" id="foto">🖼️ Foto</button>
        ${r._src==="mod"?`<button class="btn ghost" id="restore">↩️ Ripristina originale</button>`:""}
        ${r._src==="user"?`<button class="btn ghost" id="del">🗑️ Elimina</button>`:""}
      </div>
      <p class="lead">${esc(r.desc)}</p>
      <div class="panel"><h3>👩‍🍳 Procedimento</h3><ol class="steps">${(r.passi||[]).map(p=>`<li><p>${esc(p)}</p></li>`).join("")}</ol>
      ${r.note?`<div class="note"><b>💡 Il consiglio</b>${esc(r.note)}</div>`:""}</div>
    </div>
  </div>
  ${simili.length?`<section class="section no-print" style="padding-top:0"><div class="h-sec"><h2>Potrebbe piacerti anche</h2></div><div class="grid">${simili.map(recipeCard).join("")}</div></section>`:""}
  </div>`;
  view.querySelectorAll(".ingr li,.steps li").forEach(li=>li.addEventListener("click",()=>li.classList.toggle("done")));
  $("#pr").onclick = ()=>window.print();
  $("#foto").onclick = ()=>cambiaFoto("ricette", r);
  const tb=$("#trad"); if(tb) tb.onclick=async()=>{ tb.disabled=true; tb.textContent="Traduzione in corso…"; const res=await traduciRicetta(r); if(res.ok){ toast(res.online?"Ricetta tradotta ✔":"Tradotta con il dizionario offline: rivedila"); route(); } else { tb.disabled=false; tb.textContent="🌐 Traduci in italiano"; toast(res.msg); } };
  $("#cp").onclick = ()=>{ const t=`${r.nome} (${r.paese})\n\n${r.desc}\n\nINGREDIENTI (${r.porz} persone)\n- ${(r.ingr||[]).join("\n- ")}\n\nPROCEDIMENTO\n${(r.passi||[]).map((p,i)=>(i+1)+". "+p).join("\n")}${r.note?"\n\nConsiglio: "+r.note:""}`;
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast("Ricetta copiata negli appunti"),()=>toast("Copia non riuscita")); };
  const rs=$("#restore"); if(rs) rs.onclick=()=>{ if(confirm("Ripristinare la versione originale della ricetta?")){ user.ricette=user.ricette.filter(x=>x.id!==r.id); saveUser(); reload(); route(); toast("Ricetta ripristinata"); } };
  const dl=$("#del"); if(dl) dl.onclick=()=>{ if(confirm("Eliminare definitivamente questa ricetta?")){ user.ricette=user.ricette.filter(x=>x.id!==r.id); favs=favs.filter(x=>x!==r.id); saveFavs(); saveUser(); reload(); go("ricette"); toast("Ricetta eliminata"); } };
}

/* ---------------- ALIMENTI ---------------- */
const AF = {q:"", cat:"", stag:false};
const KW = {pasta:"pasta|spaghetti|maccheroni|bucatini|trofie|tonnarelli|lasagne|noodles|tagliatelle", farina:"farina", "olio-evo":"olio", pane:"pane|pangrattato|pita|panini?",
  pollo:"pollo|pollame", sale:"sale", noci:"noci", pesca:"pesche|pesca", arancia:"arance|arancia|arancio", avena:"avena", "prosciutto-crudo":"prosciutto", riso:"riso", funghi:"funghi|champignon|shiitake", uovo:"uova|uovo|tuorli?|albumi"};
function foodRegex(a){
  if(KW[a.id]) return new RegExp("\\b(?:"+KW[a.id]+")\\b","i");
  const w = norm(a.nome.replace(/\(.*?\)/g,"").trim().split(/\s+/)[0]);
  const stem = w.length>3 ? w.slice(0,-1) : w;
  return new RegExp("\\b"+stem+"\\w{0,2}\\b","i");
}
function listAlimenti(){
  const cats = count(D.alimenti,"cat");
  view.innerHTML = `<div class="wrap section">
    <div class="h-sec"><div><span class="kicker">Enciclopedia</span><h2>Gli alimenti</h2><p>Valori medi indicativi per 100 g di parte edibile</p></div><a class="btn" href="#/nuovo/alimenti">➕ Nuovo alimento</a></div>
    <div class="toolbar"><input class="inp" id="aq" style="max-width:340px" placeholder="Cerca un alimento…" value="${esc(AF.q)}"><span class="chip ${AF.stag?"on":""}" id="astag">📅 Di stagione ora (${MESI[new Date().getMonth()]})</span><span class="count" id="acnt"></span></div>
    <div class="chips" style="margin-bottom:22px"><span class="chip ${AF.cat?"":"on"}" data-c="">Tutti <span class="n">${D.alimenti.length}</span></span>${Object.keys(cats).sort().map(c=>`<span class="chip ${AF.cat===c?"on":""}" data-c="${esc(c)}">${ALI_EMOJI[c]||""} ${esc(c)} <span class="n">${cats[c]}</span></span>`).join("")}</div>
    <div class="grid sm" id="ag"></div></div>`;
  const draw=()=>{ const nq=norm(AF.q); const mm=new Date().getMonth(); const l=D.alimenti.filter(a=>(!AF.cat||a.cat===AF.cat)&&(!AF.stag||(diStagione(a.stagione||"",mm)&&["Verdura","Frutta","Legumi","Pesce"].includes(a.cat)))&&(!nq||norm(a.nome+" "+a.desc).includes(nq))).sort((a,b)=>a.nome.localeCompare(b.nome));
    $("#acnt").textContent=l.length+" alimenti"; $("#ag").innerHTML=l.map(foodCard).join("")||`<div class="empty" style="grid-column:1/-1"><div class="e">🥕</div>Nessun alimento trovato.</div>`; hydrate($("#ag")); };
  view.querySelectorAll("[data-c]").forEach(c=>c.onclick=()=>{ AF.cat=c.dataset.c; view.querySelectorAll("[data-c]").forEach(x=>x.classList.toggle("on",x===c)); draw(); });
  $("#aq").oninput=e=>{ AF.q=e.target.value; draw(); };
  $("#astag").onclick=()=>{ AF.stag=!AF.stag; $("#astag").classList.toggle("on",AF.stag); draw(); };
  draw();
}
function showAlimento(id){
  const a = find("alimenti", id);
  if(!a){ view.innerHTML=`<div class="wrap empty"><div class="e">🤷</div>Alimento non trovato.</div>`; return; }
  const ep=a.prot*4, ec=a.carb*4, eg=a.grassi*9, tot=(ep+ec+eg)||1;
  const rx = foodRegex(a);
  const ric = D.ricette.filter(r=>(r.ingr||[]).some(i=>rx.test(norm(i)))).slice(0,8);
  const cons = a.cons && find("conservazione", a.cons);
  view.innerHTML = `
  <div class="detail-hero">${phHTML("alimenti", a, "", "big")}<div class="in"><div class="crumbs"><a href="#/home">Home</a> › <a href="#/alimenti">Alimenti</a> › ${esc(a.cat)}</div><h1>${a.emoji||""} ${esc(a.nome)}</h1>
    <div class="badges"><span class="badge">${ALI_EMOJI[a.cat]||""} ${esc(a.cat)}</span><span class="badge">📅 ${esc(a.stagione)}</span><span class="badge">🔥 ${a.kcal} kcal / 100 g</span></div></div></div>
  <div class="wrap"><div class="detail-body">
    <aside><div class="panel"><h3>📊 Valori nutrizionali</h3><div class="kcal-big">${a.kcal} <small>kcal per 100 g</small></div>
      <div class="macro-bar"><div class="c-p" style="width:${ep/tot*100}%"></div><div class="c-c" style="width:${ec/tot*100}%"></div><div class="c-g" style="width:${eg/tot*100}%"></div></div>
      <div class="legend"><span><i class="c-p"></i>Proteine ${Math.round(ep/tot*100)}%</span><span><i class="c-c"></i>Carboidrati ${Math.round(ec/tot*100)}%</span><span><i class="c-g"></i>Grassi ${Math.round(eg/tot*100)}%</span></div>
      <table class="nutri" style="margin-top:12px"><tr><td>Energia</td><td>${a.kcal} kcal</td></tr><tr><td>Proteine</td><td>${a.prot} g</td></tr><tr><td>Carboidrati</td><td>${a.carb} g</td></tr><tr><td>Grassi</td><td>${a.grassi} g</td></tr><tr><td>Fibre</td><td>${a.fibre} g</td></tr></table>
      <p class="small-muted">Valori medi indicativi: variano per varietà, provenienza e lavorazione.</p></div></aside>
    <div>${azioniScheda("alimenti", a)}<p class="lead">${esc(a.desc)}</p>
      <div class="info-grid">
        <div class="info-box"><h4>📅 Stagionalità</h4><p>${esc(a.stagione)}</p></div>
        <div class="info-box"><h4>💚 Proprietà</h4><p>${esc(a.proprieta)}</p></div>
        <div class="info-box"><h4>🍳 In cucina</h4><p>${esc(a.usi)}</p></div>
        ${a.ricco?`<div class="info-box"><h4>🧪 Nutrienti principali</h4><p>${esc(a.ricco)}</p>${a.ig?`<p class="small-muted" style="margin-top:6px">Indice glicemico indicativo: <b>${esc(a.ig)}</b></p>`:""}</div>`:""}
        ${a.scelta?`<div class="info-box"><h4>🛒 Come sceglierlo</h4><p>${esc(a.scelta)}</p></div>`:""}
        <div class="info-box"><h4>⚠️ Allergeni</h4><p>${a.allergeni?esc(a.allergeni):"Non è tra i 14 allergeni principali."}</p></div>
        <div class="info-box"><h4>❄️ Conservazione</h4>${cons?`<p><b>Frigo:</b> ${esc(cons.frigo)}<br><b>Freezer:</b> ${esc(cons.freezer)}<br><b>Dispensa:</b> ${esc(cons.dispensa)}</p>${cons.segni?`<div class="trash"><b>🗑️ Quando buttarlo:</b> ${esc(cons.segni)}</div>`:""}<p style="margin-top:8px"><a class="pill" href="#/conservazione/${esc(cons.id)}">Scheda completa →</a></p>`:`<p>Vedi la guida alla conservazione.</p>`}</div>
      </div>
      ${(()=>{ const ids=uniq((a.rischi||[]).concat(cons?cons.rischi||[]:[])); const ps=ids.map(i=>find("patogeni",i)).filter(Boolean); return ps.length?`<div class="panel" style="margin-top:18px"><h3>🦠 Rischi per la sicurezza</h3><p class="small-muted" style="margin-top:-6px">Virus, batteri, parassiti o tossine che questo alimento può veicolare se conservato o cucinato male:</p><div class="safety-links">${ps.map(p=>`<span class="pill red" data-go="patogeno/${p.id}">${p.emoji} ${esc(p.nome.split(" (")[0])}</span>`).join("")}</div></div>`:""; })()}
      ${ric.length?`<div class="h-sec" style="margin-top:30px"><h2>Ricette con ${esc(a.nome.toLowerCase())}</h2></div><div class="grid">${ric.map(recipeCard).join("")}</div>`:""}
    </div></div></div>`;
  legaAzioni("alimenti", a);
}

/* ---------------- CONSERVAZIONE ---------------- */
function showCons(openId){
  const groups = uniq(D.conservazione.map(c=>c.gruppo));
  const gEmoji = {"Carne e pesce":"🥩","Uova e latticini":"🧀","Frutta e verdura":"🥦","Dispensa":"🏺","Cibi cotti":"🍲"};
  view.innerHTML = `<div class="wrap section">
    <div class="h-sec"><div><span class="kicker">Guida pratica</span><h2>Conservazione dei cibi</h2><p>Frigorifero, congelatore e dispensa: tempi indicativi per alimenti freschi e integri. Fa sempre fede l'etichetta.</p></div><a class="btn" href="#/nuovo/conservazione">➕ Nuova scheda</a></div>
    <div class="rules">${(window.DB.regole||[]).map(r=>`<div class="rule"><span class="e">${r.e}</span><h4>${esc(r.t)}</h4><p>${esc(r.x)}</p></div>`).join("")}</div>
    <div class="toolbar" style="margin-top:30px"><input class="inp" id="cq" style="max-width:380px" placeholder="Cerca: uova, pesce, riso cotto…"><button class="btn ghost sm" id="openall">Apri tutte</button></div>
    <div id="cl">${groups.map(g=>`<div class="cons-group" data-g="${esc(g)}"><h3>${gEmoji[g]||"📦"} ${esc(g)}</h3>${D.conservazione.filter(c=>c.gruppo===g).map(consCard).join("")}</div>`).join("")}</div>
  </div>`;
  view.querySelectorAll(".cons-head").forEach(h=>h.onclick=()=>h.parentElement.classList.toggle("open"));
  $("#openall").onclick=()=>{ const all=view.querySelectorAll(".cons-card"); const anyClosed=[...all].some(c=>!c.classList.contains("open")); all.forEach(c=>c.classList.toggle("open",anyClosed)); };
  $("#cq").oninput=e=>{ const n=norm(e.target.value); view.querySelectorAll(".cons-card").forEach(c=>{ const it=find("conservazione",c.dataset.id); const fn=D.alimenti.filter(a=>a.cons===it.id).map(a=>a.nome).join(" "); c.style.display=!n||norm(it.nome+" "+it.consigli+" "+fn).includes(n)?"":"none"; });
    view.querySelectorAll(".cons-group").forEach(g=>g.style.display=[...g.querySelectorAll(".cons-card")].some(c=>c.style.display!=="none")?"":"none"); };
  if(openId){ const el=view.querySelector(`.cons-card[data-id="${CSS.escape(openId)}"]`); if(el){ el.classList.add("open","hl"); setTimeout(()=>el.scrollIntoView({behavior:"smooth",block:"start"}),60); } }
}
function consCard(c){
  const risks=(c.rischi||[]).map(id=>find("patogeni",id)).filter(Boolean);
  return `<div class="cons-card" data-id="${esc(c.id)}"><div class="cons-head"><span class="e">${c.emoji||"📦"}</span><div><b>${esc(c.nome)}</b>${c.dove?`<div class="small-muted">📍 ${esc(c.dove)}</div>`:""}</div><span class="arrow">▼</span></div>
    <div class="cons-cols"><div><h5 class="t-fr">🧊 Frigorifero</h5><p>${esc(c.frigo)}</p></div><div><h5 class="t-fz">❄️ Congelatore</h5><p>${esc(c.freezer)}</p></div><div><h5 class="t-di">🏺 Dispensa</h5><p>${esc(c.dispensa)}</p></div></div>
    <div class="cons-more"><div class="mini-actions"><a class="btn ghost sm" href="#/modifica/conservazione/${esc(c.id)}">✏️ Modifica</a>${c._src==="mod"?`<button class="btn ghost sm" data-ripristina="conservazione/${esc(c.id)}">↩️ Ripristina originale</button>`:""}${c._src==="user"?`<button class="btn ghost sm" data-elimina="conservazione/${esc(c.id)}">🗑️ Elimina</button>`:""}</div><p>💡 ${esc(c.consigli)}</p>${c.segni?`<div class="trash"><b>🗑️ Quando buttarlo:</b> ${esc(c.segni)}</div>`:""}${(()=>{ const f=D.alimenti.filter(a=>a.cons===c.id); return f.length?`<div class="safety-links" style="margin-top:10px">${f.map(a=>`<span class="pill" data-go="alimento/${a.id}">${a.emoji} ${esc(a.nome)}</span>`).join("")}</div>`:""; })()}${risks.length?`<div class="safety-links">${risks.map(p=>`<span class="pill red" data-go="patogeno/${p.id}">${p.emoji} ${esc(p.nome.split(" (")[0])}</span>`).join("")}</div>`:""}</div></div>`;
}

/* ---------------- VIRUS / BATTERI / PARASSITI ---------------- */
let PF = "";
function listPat(){
  const tipi = uniq(D.patogeni.map(p=>p.tipo));
  view.innerHTML = `<div class="wrap section">
    <div class="h-sec"><div><span class="kicker">Sicurezza alimentare</span><h2>Virus, batteri e parassiti negli alimenti</h2><p>Cosa sono, in quali cibi si nascondono, i sintomi e come prevenirli</p></div><a class="btn" href="#/nuovo/patogeni">➕ Nuova scheda</a></div>
    <div class="alert"><span class="e">⚠️</span><div><b>Informazioni generali a scopo divulgativo.</b> Non sostituiscono il parere del medico. In caso di sintomi gravi (sangue nelle feci, febbre alta, disidratazione, disturbi della vista o della deglutizione) contatta subito il medico o chiama il 112/118. Donne in gravidanza, bambini piccoli, anziani e immunodepressi sono più a rischio.</div></div>
    <div class="btn-row" style="margin-top:14px"><a class="btn ghost" href="#/allergeni">⚠️ Allergeni alimentari</a><a class="btn ghost" href="#/conservazione">❄️ Guida alla conservazione</a></div>
    <div class="h-sec" style="margin-top:30px"><div><h2 style="font-size:24px">Le 5 chiavi per alimenti più sicuri</h2><p>Le regole dell'Organizzazione Mondiale della Sanità</p></div></div>
    <div class="keys">${(window.DB.chiaviOMS||[]).map((k,i)=>`<div class="key"><div class="n">${i+1}</div><span class="e">${k.e}</span><h4>${esc(k.t)}</h4><p>${esc(k.x)}</p></div>`).join("")}</div>
    <div class="chips" style="margin:30px 0 20px"><span class="chip ${PF?"":"on"}" data-t="">Tutti</span>${tipi.map(t=>`<span class="chip ${PF===t?"on":""}" data-t="${esc(t)}">${t==="Virus"?"🦠":t==="Parassita"?"🪱":t==="Micotossina"?"🍄":t==="Prione"?"🧠":t.startsWith("Tossina")?"☠️":"🧫"} ${esc(t)}</span>`).join("")}</div>
    <div class="grid" id="pg"></div></div>`;
  const draw=()=>{ $("#pg").innerHTML=D.patogeni.filter(p=>!PF||p.tipo===PF).map(pathCard).join(""); hydrate($("#pg")); };
  view.querySelectorAll("[data-t]").forEach(c=>c.onclick=()=>{ PF=c.dataset.t; view.querySelectorAll("[data-t]").forEach(x=>x.classList.toggle("on",x===c)); draw(); });
  draw();
}
function showPat(id){
  const p = find("patogeni", id);
  if(!p){ view.innerHTML=`<div class="wrap empty"><div class="e">🤷</div>Scheda non trovata.</div>`; return; }
  const cons = D.conservazione.filter(c=>(c.rischi||[]).includes(p.id));
  const ric = D.ricette.filter(r=>PAT_KEYS[p.id] && PAT_KEYS[p.id].test((r.note||"")+" "+(r.ingr||[]).join(" "))).slice(0,4);
  const t=(p.tipo||"").split(" ")[0];
  view.innerHTML = `
  <div class="detail-hero">${phHTML("patogeni", p, "", "big")}<div class="in"><div class="crumbs"><a href="#/home">Home</a> › <a href="#/sicurezza">Virus e batteri</a></div><h1>${esc(p.nome)}</h1>
   <div class="badges"><span class="badge">${p.emoji} ${esc(p.tipo)}</span><span class="badge">⏳ Incubazione ${esc(p.incubazione)}</span><span class="badge">📆 Durata ${esc(p.durata)}</span></div></div></div>
  <div class="wrap section">
    ${azioniScheda("patogeni", p)}<div class="toolbar"><span class="tipo tipo-${t}">${esc(p.tipo)}</span> ${sev(p.gravita)}</div>
    <dl class="dl">
      <dt>🍽️ Alimenti a rischio</dt><dd>${esc(p.alimenti)}</dd>
      <dt>⏳ Incubazione</dt><dd>${esc(p.incubazione)}</dd>
      <dt>🤒 Sintomi</dt><dd>${esc(p.sintomi)}</dd>
      <dt>📆 Durata</dt><dd>${esc(p.durata)}</dd>
      <dt>👥 Più a rischio</dt><dd>${esc(p.rischio)}</dd>
      <dt>🛡️ Prevenzione</dt><dd><b>${esc(p.prevenzione)}</b></dd>
      ${p.curiosita?`<dt>💡 Lo sapevi?</dt><dd>${esc(p.curiosita)}</dd>`:""}
    </dl>
    ${(()=>{ const f=D.alimenti.filter(a=>(a.rischi||[]).includes(p.id)); return f.length?`<div class="h-sec" style="margin-top:30px"><h2 style="font-size:24px">Alimenti da tenere d'occhio</h2></div><div class="grid sm">${f.map(foodCard).join("")}</div>`:""; })()}
    ${cons.length?`<div class="h-sec" style="margin-top:30px"><h2 style="font-size:24px">Conservazione: alimenti collegati</h2></div><div class="chips">${cons.map(c=>`<a class="chip" href="#/conservazione/${esc(c.id)}">${c.emoji} ${esc(c.nome)}</a>`).join("")}</div>`:""}
    ${ric.length?`<div class="h-sec" style="margin-top:30px"><h2 style="font-size:24px">Ricette in cui fare attenzione</h2></div><div class="grid">${ric.map(recipeCard).join("")}</div>`:""}
    <div class="alert" style="margin-top:30px"><span class="e">⚠️</span><div>Scheda informativa: per diagnosi e cure rivolgiti al medico. Emergenze: 112 / 118.</div></div>
  </div>`;
  legaAzioni("patogeni", p);
}

/* ---------------- ALLERGENI ---------------- */
function showAllergeni(id){
  const L = window.DB.allergeni||[];
  const a = id && L.find(x=>x.id===id);
  if(a){
    const ric = D.ricette.filter(r=>(r._all||[]).includes(a.id));
    const ali = D.alimenti.filter(x=>norm(x.allergeni||"").includes(norm(a.nome.split(" ")[0])) || (a.id==="frutta-guscio" && /frutta a guscio/i.test(x.allergeni||"")) || (a.id==="glutine" && /glutine/i.test(x.allergeni||"")) || (a.id==="latte" && /latte/i.test(x.allergeni||"")) || (a.id==="solfiti" && /solfiti/i.test(x.allergeni||"")));
    view.innerHTML = `<div class="wrap section"><div class="crumbs" style="color:var(--ink-3)"><a href="#/allergeni">Allergeni</a> › ${esc(a.nome)}</div>
      <div class="h-sec"><div><h2>${a.emoji} ${esc(a.nome)}</h2><p>Allergene da indicare per legge in etichetta e nei menu (Reg. UE 1169/2011)</p></div></div>
      <dl class="dl"><dt>📍 Dove si trova</dt><dd>${esc(a.dove)}</dd><dt>🕵️ Dove si nasconde</dt><dd>${esc(a.nascosto)}</dd>${a.note?`<dt>💡 Da sapere</dt><dd>${esc(a.note)}</dd>`:""}</dl>
      ${ali.length?`<div class="h-sec" style="margin-top:30px"><h2 style="font-size:24px">Alimenti che lo contengono</h2></div><div class="grid sm">${ali.map(foodCard).join("")}</div>`:""}
      <div class="h-sec" style="margin-top:30px"><div><h2 style="font-size:24px">Ricette che lo contengono (${ric.length})</h2><p>Rilevamento automatico dagli ingredienti, indicativo</p></div><a class="more" href="#/ricette" id="senza">Mostra le ricette senza →</a></div>
      <div class="grid">${ric.map(recipeCard).join("")}</div>
      <div class="alert" style="margin-top:30px"><span class="e">⚠️</span><div>In caso di reazione allergica grave (difficoltà a respirare, gonfiore di labbra e gola, svenimento) chiama subito il 112/118. Diagnosi e diete vanno seguite con il medico o l'allergologo.</div></div></div>`;
    $("#senza").onclick=e=>{ e.preventDefault(); lastRoute="ricetta"; RF.noall.clear(); RF.noall.add(a.id); go("ricette"); };
    return;
  }
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">Allergie e intolleranze</span><h2>I 14 allergeni alimentari</h2><p>Le sostanze che per legge vanno sempre segnalate in etichetta, nei menu e al banco (Reg. UE 1169/2011)</p></div></div>
    <div class="alert" style="margin-bottom:24px"><span class="e">ℹ️</span><div>Un'<b>allergia</b> coinvolge il sistema immunitario e può dare reazioni gravi anche con tracce; un'<b>intolleranza</b> (come quella al lattosio) dà disturbi dipendenti dalla quantità. La <b>celiachia</b> è una malattia autoimmune scatenata dal glutine. Nelle ricette puoi usare i filtri "Senza allergeni".</div></div>
    <div class="grid">${L.map(x=>{ const n=D.ricette.filter(r=>(r._all||[]).includes(x.id)).length; return `<div class="all-card" data-go="allergeni/${x.id}"><span class="e">${x.emoji}</span><h4>${esc(x.nome)}</h4><p>${esc(x.dove)}</p><p class="small-muted" style="margin-top:8px">Presente in ${n} ricette</p></div>`; }).join("")}</div></div>`;
}

/* ---------------- TRADUTTORE ---------------- */
let PREFILL = null, TR_STOP = false;
let trCfg = Object.assign({email:"", lang:"auto", conv:true}, LS.get("rm_trcfg", {}));
function saveTrCfg(){ LS.set("rm_trcfg", trCfg); }
class QuotaErr extends Error{}
const LINGUE = {auto:"Rileva automaticamente", en:"Inglese", fr:"Francese", es:"Spagnolo", de:"Tedesco", pt:"Portoghese", nl:"Olandese", el:"Greco", tr:"Turco", pl:"Polacco", ru:"Russo", ar:"Arabo", hi:"Hindi", zh:"Cinese", ja:"Giapponese", ko:"Coreano", th:"Thailandese", vi:"Vietnamita", id:"Indonesiano"};
const GLOSS = {};
(function(){ const g=window.DB.glossario||{}; for(const l in g){ GLOSS[l]=g[l].split(";").map(x=>x.split("=")).filter(x=>x.length===2&&x[0].trim()&&x[1].trim()).map(([a,b])=>[a.trim(),b.trim()]).sort((x,y)=>y[0].length-x[0].length); } })();
function escRx(t){ return t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); }
function rilevaLingua(t){
  if(/[\u3040-\u30ff]/.test(t)) return "ja"; if(/[\uac00-\ud7af]/.test(t)) return "ko"; if(/[\u4e00-\u9fff]/.test(t)) return "zh"; if(/[\u0e00-\u0e7f]/.test(t)) return "th";
  if(/[\u0400-\u04ff]/.test(t)) return "ru"; if(/[\u0600-\u06ff]/.test(t)) return "ar"; if(/[\u0370-\u03ff]/.test(t)) return "el"; if(/[\u0900-\u097f]/.test(t)) return "hi";
  const low=" "+t.toLowerCase()+" "; let best="en", bn=0;
  for(const l in GLOSS){ let n=0; GLOSS[l].forEach(([a])=>{ if(a.length>3 && low.includes(" "+a.toLowerCase()+" ")) n++; }); if(n>bn){ bn=n; best=l; } }
  return best;
}
const FRAZ = {"½":.5,"¼":.25,"¾":.75,"⅓":1/3,"⅔":2/3,"⅛":.125};
const Q = "(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*[½¼¾⅓⅔⅛]|\\d+(?:[.,]\\d+)?)";
function qv(x){ x=x.trim(); let m; if((m=x.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1]+m[2]/m[3]; if((m=x.match(/^(\d+)\/(\d+)$/))) return m[1]/m[2];
  if((m=x.match(/^(\d*)([½¼¾⅓⅔⅛])$/))) return (+m[1]||0)+FRAZ[m[2]]; return parseFloat(x.replace(",",".")); }
function tondo(n,step){ return Math.max(step, Math.round(n/step)*step); }
const CUP_G = [[/powdered sugar|icing sugar|confectioners/i,120],[/brown sugar/i,220],[/sugar/i,200],[/flour/i,125],[/butter/i,225],[/rice/i,185],[/oats/i,90],[/cocoa/i,85],[/grated cheese|parmesan/i,100],[/cheese/i,115],[/breadcrumbs|panko/i,60],[/chocolate chips/i,170],[/nuts|almonds|walnuts|pecans/i,120],[/berries|blueberries/i,150],[/honey|maple syrup/i,340]];
function convertiMisure(t){
  t = t.replace(new RegExp(Q+"\\s*(cups?|c\\.)\\s+(?:of\\s+)?([^\\n,;]{0,40})","gi"), (all,q,u,rest)=>{ const v=qv(q); const g=CUP_G.find(([rx])=>rx.test(rest)); return (g? tondo(v*g[1],5)+" g" : tondo(v*240,5)+" ml")+" ("+q+" "+(v>1?"cups":"cup")+") "+rest; });
  t = t.replace(new RegExp(Q+"\\s*(?:fl\\.?\\s*oz|fluid ounces?)\\b","gi"), (a,q)=>tondo(qv(q)*30,5)+" ml");
  t = t.replace(new RegExp(Q+"\\s*(?:oz|ounces?)\\b","gi"), (a,q)=>tondo(qv(q)*28.35,5)+" g");
  t = t.replace(new RegExp(Q+"\\s*(?:lbs?|pounds?)\\b","gi"), (a,q)=>{ const g=qv(q)*453.6; return g>=1000? (Math.round(g/50)*50/1000).toString().replace(".",",")+" kg" : tondo(g,10)+" g"; });
  t = t.replace(new RegExp(Q+"\\s*sticks?\\s+(?:of\\s+)?(?:unsalted\\s+|salted\\s+)?butter","gi"), (a,q)=>tondo(qv(q)*113,5)+" g butter");
  t = t.replace(new RegExp(Q+"\\s*pints?\\b","gi"), (a,q)=>tondo(qv(q)*473,5)+" ml");
  t = t.replace(new RegExp(Q+"\\s*quarts?\\b","gi"), (a,q)=>tondo(qv(q)*946,10)+" ml");
  t = t.replace(new RegExp(Q+"\\s*gallons?\\b","gi"), (a,q)=>(Math.round(qv(q)*3.785*10)/10).toString().replace(".",",")+" l");
  t = t.replace(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:-?\s*inch(?:es)?|in\.|")(?=\W|$)/gi, (m,x,y)=>{ const c=v=>(Math.round(parseFloat(v.replace(",","."))*2.54*2)/2).toString().replace(".",","); return c(x)+"x"+c(y)+" cm"; });
  t = t.replace(new RegExp(Q+"\\s*(?:-?\\s*inch(?:es)?|in\\.|\")(?=\\W|$)","gi"), (a,q)=>(Math.round(qv(q)*2.54*2)/2).toString().replace(".",",")+" cm");
  t = t.replace(/(\d{2,3})\s*(?:°\s*F|º\s*F|degrees?\s*F(?:ahrenheit)?|F\b(?=[\s.,)]))/g, (a,f)=>tondo((f-32)*5/9,5)+" °C");
  t = t.replace(/(\d{3})\s*degrees\b/gi, (a,f)=> (+f>=250 && +f<=550) ? tondo((f-32)*5/9,5)+" °C" : a);
  t = t.replace(/gas mark\s*(\d)/gi, (a,n)=>({1:140,2:150,3:170,4:180,5:190,6:200,7:220,8:230,9:240}[n]||"")+" °C");
  return t;
}
function trOffline(text, lang){
  const L = GLOSS[lang] || GLOSS.en || []; let t=text;
  L.forEach(([a,b])=>{ t = t.replace(new RegExp("(^|[^\\p{L}])"+escRx(a)+"(?=[^\\p{L}]|$)","giu"), (m,p1)=>p1+b); });
  return t;
}
function decodeHtml(s){ const ta=document.createElement("textarea"); ta.innerHTML=s; return ta.value; }
function pezzi(t){ if(t.length<=450) return [t]; const out=[]; let cur=""; t.split(/(?<=[.!?;:])\s+/).forEach(f=>{ while(f.length>450){ out.push(f.slice(0,450)); f=f.slice(450); } if((cur+" "+f).length>450){ if(cur) out.push(cur); cur=f; } else cur = cur? cur+" "+f : f; }); if(cur) out.push(cur); return out; }
async function trRiga(t, lang){
  if(!t.trim() || !/[\p{L}]/u.test(t)) return t;
  const parts = pezzi(t), res=[];
  for(const p of parts){
    const url = "https://api.mymemory.translated.net/get?q="+encodeURIComponent(p)+"&langpair="+encodeURIComponent(lang+"|it")+(trCfg.email?"&de="+encodeURIComponent(trCfg.email):"");
    let r; try{ r = await fetch(url); }catch(e){ throw new NetErr("rete"); }
    let j=null; try{ j = await r.json(); }catch(e){}
    const det = String((j&&j.responseDetails)||"");
    if(r.status===429 || (j&&j.responseStatus==429) || /QUOTA|LIMIT|MYMEMORY WARNING/i.test(det) || (j&&/MYMEMORY WARNING/i.test((j.responseData||{}).translatedText||""))) throw new QuotaErr(det||"quota");
    if(!r.ok || !j || !j.responseData) throw new NetErr("server");
    res.push(decodeHtml(j.responseData.translatedText||p));
  }
  return res.join(" ");
}
async function traduciTesto(text, lang, conv, onProg){
  if(lang==="auto") lang = rilevaLingua(text);
  if(lang==="it") return {testo:text, online:true, lang};
  let src = conv ? convertiMisure(text) : text;
  const righe = src.split("\n"); const out = new Array(righe.length); let online=true, quota=false, i=0, done=0;
  const worker = async()=>{ while(i<righe.length){ const k=i++; try{ out[k] = online ? await trRiga(righe[k], lang) : trOffline(righe[k], lang); }
      catch(e){ if(e instanceof QuotaErr) quota=true; online=false; out[k]=trOffline(righe[k], lang); } done++; onProg && onProg(done, righe.length); } };
  await Promise.all([worker(),worker(),worker()]);
  if(!online) for(let k=0;k<righe.length;k++) if(out[k]===righe[k]) out[k]=trOffline(righe[k], lang);
  return {testo:out.join("\n"), online, quota, lang};
}
async function traduciOggettoRicetta(r, lang, strict){
  const blocco = [r.nome, "@@@", ...(r.ingr||[]), "@@@", ...(r.passi||[])].join("\n");
  const res = await traduciTesto(blocco, lang||"en", true);
  if(strict && !res.online){ if(res.quota) throw new QuotaErr("quota"); throw new NetErr("offline"); }
  const parti = res.testo.split("\n"); const s1=parti.findIndex(x=>x.trim()==="@@@"), s2=parti.findIndex((x,i)=>i>s1 && x.trim()==="@@@");
  if(s1<0||s2<0) throw new Error("struttura");
  const o = Object.assign({}, r); delete o._src; delete o._cont; delete o._all;
  o.nome = parti.slice(0,s1).join(" ").trim() || r.nome; o.ingr = parti.slice(s1+1,s2).filter(x=>x.trim()); o.passi = parti.slice(s2+1).filter(x=>x.trim());
  o.en = r.en || r.nome; o.lingua="it"; o.tradotta = res.online ? "online" : "offline";
  o.desc = String(r.desc||"").replace(/Il testo originale è in inglese[^.]*\./,"").trim() + (res.online ? " Tradotta automaticamente: rivedi le quantità e i passaggi se qualcosa non torna." : " Traduzione parziale con il dizionario offline: completala con ✏️ Modifica.");
  return o;
}
function daTradurre(r){ return r.lingua && r.lingua!=="it" || (String(r.id).startsWith("web-") && !r.tradotta); }
async function traduciRicetta(r){
  try{ const o = await traduciOggettoRicetta(r, r.lingua&&r.lingua!=="it"?r.lingua:"en", false);
    user.ricette=user.ricette.filter(x=>x.id!==o.id); user.ricette.push(o); if(!saveUser()) return {ok:false,msg:"Spazio insufficiente"}; reload(); return {ok:true, online:o.tradotta==="online"}; }
  catch(e){ return {ok:false, msg:"Traduzione non riuscita"}; }
}
function analizzaRicetta(t){
  const L = t.split(/\r?\n/).map(x=>x.replace(/^\s*(?:[-•*▢□◦·]|\d+[.)]\s)\s*/,"").trim());
  const nonVuote = L.filter(Boolean); const nome = nonVuote[0]||"Ricetta tradotta";
  const iI = L.findIndex(x=>/^ingredient[ie]/i.test(x)), iP = L.findIndex(x=>/^(procedimento|preparazione|istruzioni|metodo|indicazioni|procedura|passaggi)\b/i.test(x));
  let ingr=[], passi=[];
  if(iI>=0 && iP>iI){ ingr=L.slice(iI+1,iP).filter(Boolean); passi=L.slice(iP+1).filter(Boolean); }
  else { const body=nonVuote.slice(1); body.forEach(x=>{ (/^(\d|½|¼|¾|un |una |uno |q\.?b)/i.test(x) && x.length<90 ? ingr : passi).push(x); }); }
  passi = passi.filter(x=>!/^(porzioni|per \d|tempo|preparazione:|cottura:)/i.test(x));
  return {nome, ingr, passi, desc:"Ricetta tradotta con il traduttore integrato.", paese:"", flag:"🌍", cat:"Piatti unici", diff:"Media", tempo:45, porz:4, emoji:"🍽️"};
}
let TRTab = "testo";
function showTraduttore(){
  const tabs=[["testo","📝 Traduci una ricetta"],["diz","📖 Dizionario di cucina"],["esteri","🌏 Ingredienti esteri"],["misure","⚖️ Misure e conversioni"]];
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">Ricette e cibi dal mondo</span><h2>🌐 Traduttore di cucina</h2><p>Traduci in italiano ricette straniere, scopri cosa sono gli ingredienti esteri e converti le misure</p></div></div>
    <div class="tabs">${tabs.map(t=>`<button data-trt="${t[0]}" class="${TRTab===t[0]?"on":""}">${t[1]}</button>`).join("")}</div><div id="trb"></div></div>`;
  view.querySelectorAll("[data-trt]").forEach(b=>b.onclick=()=>{ TRTab=b.dataset.trt; showTraduttore(); });
  const box=$("#trb");
  if(TRTab==="testo"){
    box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr;align-items:start">
      <div class="panel"><h3>Testo originale</h3>
        <div class="toolbar"><select class="inp" id="tlang" style="max-width:240px;margin-left:0">${Object.entries(LINGUE).map(([k,v])=>`<option value="${k}" ${trCfg.lang===k?"selected":""}>${v}</option>`).join("")}</select>
        <label class="opt" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="tconv" ${trCfg.conv?"checked":""}> Converti tazze, once, libbre e °F</label></div>
        <textarea class="inp" id="tsrc" style="min-height:320px" placeholder="Incolla qui una ricetta da un sito straniero (titolo, ingredienti, procedimento)…"></textarea>
        <div class="btn-row" style="margin-top:12px"><button class="btn" id="tgo">🌐 Traduci in italiano</button><button class="btn ghost" id="tclr">Svuota</button></div>
        <p class="small-muted" id="tstat"></p></div>
      <div class="panel"><h3>Traduzione in italiano</h3>
        <textarea class="inp" id="tout" style="min-height:372px" placeholder="La traduzione comparirà qui: puoi correggerla prima di salvarla."></textarea>
        <div class="btn-row" style="margin-top:12px"><button class="btn green" id="tsave">💾 Salva come ricetta</button><button class="btn ghost" id="tcopy">📋 Copia</button></div></div></div>
      <div class="panel" style="margin-top:20px"><h3>⚙️ Come funziona</h3>
        <p>Con internet la traduzione usa il servizio gratuito <b>MyMemory</b>: circa <b>5.000 caratteri al giorno</b> (2–3 ricette). Inserendo un tuo indirizzo email il limite sale a circa <b>50.000 caratteri al giorno</b>. L'email viene inviata solo a MyMemory e resta salvata su questo computer.</p>
        <div class="toolbar"><input class="inp" id="temail" style="max-width:320px" placeholder="tua@email.it (facoltativa)" value="${esc(trCfg.email)}"><button class="btn ghost sm" id="tesave">Salva</button></div>
        <p class="small-muted">Senza internet, o a quota esaurita, il programma traduce con il dizionario di cucina integrato: ingredienti, verbi e utensili principali (traduzione parziale da rifinire). Le misure vengono sempre convertite.</p></div>`;
    $("#tlang").onchange=e=>{ trCfg.lang=e.target.value; saveTrCfg(); };
    $("#tconv").onchange=e=>{ trCfg.conv=e.target.checked; saveTrCfg(); };
    $("#tclr").onclick=()=>{ $("#tsrc").value=""; $("#tout").value=""; $("#tstat").textContent=""; };
    $("#tesave").onclick=()=>{ trCfg.email=$("#temail").value.trim(); saveTrCfg(); toast("Impostazione salvata"); };
    $("#tcopy").onclick=()=>{ const v=$("#tout").value; (navigator.clipboard?navigator.clipboard.writeText(v):Promise.reject()).then(()=>toast("Copiato"),()=>toast("Copia non riuscita")); };
    $("#tgo").onclick=async()=>{ const src=$("#tsrc").value.trim(); if(!src){ toast("Incolla prima un testo"); return; }
      const b=$("#tgo"); b.disabled=true; const lang=$("#tlang").value; const det = lang==="auto"? rilevaLingua(src) : lang;
      $("#tstat").textContent = "Lingua: "+(LINGUE[det]||det)+" · traduzione in corso…";
      const res = await traduciTesto(src, det, $("#tconv").checked, (d,n)=>{ $("#tstat").textContent="Lingua: "+(LINGUE[det]||det)+" · "+d+" di "+n+" righe…"; });
      $("#tout").value = res.testo; b.disabled=false;
      $("#tstat").textContent = "Lingua: "+(LINGUE[det]||det)+" · "+(res.online ? "✔ tradotto online" : res.quota ? "⚠️ quota giornaliera esaurita: usato il dizionario offline (traduzione parziale)" : (GLOSS[det] ? "⚠️ nessuna connessione: usato il dizionario offline (traduzione parziale)" : "⚠️ nessuna connessione e nessun dizionario offline per questa lingua"));
    };
    $("#tsave").onclick=()=>{ const t=$("#tout").value.trim(); if(!t){ toast("Prima traduci un testo"); return; } PREFILL = analizzaRicetta(t); GTab="nuova"; go("gestisci/da-traduttore"); toast("Controlla i campi e salva la ricetta"); };
  }
  if(TRTab==="diz"){
    const all=[]; for(const l in GLOSS) GLOSS[l].forEach(([a,b])=>all.push([l,a,b]));
    box.innerHTML = `<div class="panel"><div class="toolbar"><input class="inp" id="dq" style="max-width:380px" placeholder="Cerca una parola in qualsiasi lingua o in italiano…"><span class="count" id="dcnt"></span></div><div id="dres"></div>
      <p class="small-muted">Dizionario integrato: ${all.length} voci in inglese, francese, spagnolo, tedesco e portoghese. Funziona anche senza internet.</p></div>`;
    const draw=()=>{ const n=norm($("#dq").value); const l=all.filter(([lg,a,b])=>!n||norm(a).includes(n)||norm(b).includes(n)).sort((x,y)=>x[1].localeCompare(y[1])).slice(0,200);
      $("#dcnt").textContent=l.length+(l.length===200?"+":"")+" voci";
      $("#dres").innerHTML=`<table class="nutri">${l.map(([lg,a,b])=>`<tr><td><span class="tipo tipo-Virus" style="margin-right:8px">${lg.toUpperCase()}</span>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>`; };
    $("#dq").oninput=draw; draw();
  }
  if(TRTab==="esteri"){
    const E=window.DB.esteri||[];
    box.innerHTML = `<div class="toolbar"><input class="inp" id="eq" style="max-width:380px" placeholder="Es. gochujang, tahina, mirin…"><span class="count" id="ecnt"></span></div><div class="rules" id="eres"></div>`;
    const draw=()=>{ const n=norm($("#eq").value); const l=E.filter(x=>!n||norm(x.n+" "+x.o+" "+x.d).includes(n)); $("#ecnt").textContent=l.length+" ingredienti";
      $("#eres").innerHTML=l.map(x=>`<div class="rule"><span class="kicker">${esc(x.o)}</span><h4>${esc(x.n)}</h4><p>${esc(x.d)}</p>${x.s&&x.s!=="—"?`<p style="margin-top:8px"><b>Se non lo trovi:</b> ${esc(x.s)}</p>`:""}</div>`).join(""); };
    $("#eq").oninput=draw; draw();
  }
  if(TRTab==="misure"){
    box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr;align-items:start">
      <div class="panel"><h3>⚖️ Convertitore</h3><div class="toolbar"><input class="inp" id="mv" type="number" step="any" value="1" style="max-width:120px">
        <select class="inp" id="mu" style="max-width:260px;margin-left:0"><option value="cupf">tazze di farina</option><option value="cups">tazze di zucchero</option><option value="cupb">tazze di burro</option><option value="cupl">tazze di liquido</option><option value="tbsp">cucchiai (tbsp)</option><option value="tsp">cucchiaini (tsp)</option><option value="oz">once (oz)</option><option value="floz">once liquide (fl oz)</option><option value="lb">libbre (lb)</option><option value="stick">stick di burro</option><option value="f">gradi Fahrenheit</option><option value="inch">pollici</option></select></div>
        <div class="kcal-big" id="mr" style="font-size:40px"></div></div>
      <div class="panel"><h3>📋 Tabella di riferimento</h3><table class="nutri">${(window.DB.misure||[]).map(m=>`<tr><td>${esc(m.u)}</td><td>${esc(m.v)}</td></tr>`).join("")}</table></div></div>`;
    const calc=()=>{ const v=+$("#mv").value||0, u=$("#mu").value; const f={cupf:[125,"g"],cups:[200,"g"],cupb:[225,"g"],cupl:[240,"ml"],tbsp:[15,"ml"],tsp:[5,"ml"],oz:[28.35,"g"],floz:[29.6,"ml"],lb:[453.6,"g"],stick:[113,"g"],inch:[2.54,"cm"]};
      $("#mr").textContent = u==="f" ? Math.round((v-32)*5/9)+" °C" : (Math.round(v*f[u][0]*10)/10).toString().replace(".",",")+" "+f[u][1]; };
    $("#mv").oninput=calc; $("#mu").onchange=calc; calc();
  }
}

/* ---------------- MODIFICA SCHEDE E FOTO ---------------- */
function pulisci(o){ const c=Object.assign({},o); Object.keys(c).forEach(k=>{ if(k[0]==="_") delete c[k]; }); return c; }
function salvaScheda(kind,obj){ obj=pulisci(obj); user[kind]=user[kind].filter(x=>x.id!==obj.id); user[kind].push(obj); if(!saveUser()) return false;
  Object.keys(imgCache).forEach(k=>{ if(k.startsWith(kind+":"+obj.id+":")) delete imgCache[k]; }); saveImgCache(); reload(); return true; }
function azioniScheda(kind,x){ return `<div class="actions"><a class="btn ghost" href="#/modifica/${kind}/${esc(x.id)}">✏️ Modifica</a><button class="btn ghost" id="afoto">🖼️ Foto</button>${x._src==="mod"?`<button class="btn ghost" data-ripristina="${kind}/${esc(x.id)}">↩️ Ripristina originale</button>`:""}${x._src==="user"?`<button class="btn ghost" data-elimina="${kind}/${esc(x.id)}">🗑️ Elimina</button>`:""}</div>`; }
function legaAzioni(kind,x){ const b=$("#afoto"); if(b) b.onclick=()=>cambiaFoto(kind,x); }
function modale(html){ const m=document.createElement("div"); m.className="modal"; m.innerHTML=`<div class="modal-box">${html}</div>`; document.body.appendChild(m); m.addEventListener("mousedown",e=>{ if(e.target===m) m.remove(); }); return m; }
function sceltaFoto(item, kind){
  return new Promise(res=>{
    const m=modale(`<h3>🖼️ Foto di «${esc(item.nome||"nuova scheda")}»</h3><div class="choice">
      <button data-c="file">💻 Carica dal computer<small>JPG, PNG, WEBP…</small></button>
      <button data-c="url">🌐 Da un indirizzo web<small>Incolla il link di un'immagine</small></button>
      <button data-c="cur">✏️ Modifica la foto attuale<small>Ritaglia, ruota, regola i colori</small></button>
      ${item.img?`<button data-c="auto">↩️ Torna alla foto automatica<small>Quella cercata su Wikipedia</small></button>`:""}
    </div><div class="btn-row" style="margin-top:16px"><button class="btn ghost" data-c="no">Annulla</button></div><input type="file" accept="image/*" id="fpick" style="display:none">`);
    const fin=v=>{ m.remove(); res(v); };
    m.querySelector('[data-c=no]').onclick=()=>fin(null);
    m.querySelector('[data-c=file]').onclick=()=>m.querySelector("#fpick").click();
    m.querySelector("#fpick").onchange=e=>{ const f=e.target.files[0]; if(f) fin({tipo:"src", src:URL.createObjectURL(f)}); };
    m.querySelector('[data-c=url]').onclick=()=>{ const u=prompt("Incolla l'indirizzo dell'immagine (https://…)"); if(u && /^https?:\/\//i.test(u.trim())) fin({tipo:"src", src:u.trim(), web:true}); };
    m.querySelector('[data-c=cur]').onclick=async()=>{ const r=await resolveImg(kind,item); if(!r){ toast("Nessuna foto attuale da modificare"); return; } fin({tipo:"src", src: /\/thumb\//.test(r.t)? sized(r.t,1280) : r.o||r.t, alt:r.o, web:!/^blob:|^data:/.test(r.t)}); };
    const a=m.querySelector('[data-c=auto]'); if(a) a.onclick=()=>fin({tipo:"auto"});
  });
}
function caricaImg(src, cors){ return new Promise((res,rej)=>{ const im=new Image(); if(cors) im.crossOrigin="anonymous"; im.onload=()=>res(im); im.onerror=()=>rej(new Error("img")); im.src=src; }); }
async function editorFoto(scelta){
  let im; try{ im = await caricaImg(scelta.src, scelta.web); }catch(e){ if(scelta.alt){ try{ im=await caricaImg(scelta.alt, true); }catch(e2){} } }
  if(!im){ if(scelta.web && confirm("Questa immagine non può essere modificata (il sito non lo consente). Vuoi usarla così com'è?")) return {url:scelta.src}; if(!scelta.web) toast("Immagine non leggibile"); return null; }
  return new Promise(res=>{
    const m=modale(`<h3>🖼️ Modifica foto</h3><div class="ed-grid"><div class="ed-wrap"><canvas id="edc"></canvas></div><div class="ed-tools">
      <h5>Ruota e capovolgi</h5><div class="btn-row"><button class="btn ghost sm" id="erl" title="Ruota a sinistra">⟲</button><button class="btn ghost sm" id="err" title="Ruota a destra">⟳</button><button class="btn ghost sm" id="efl" title="Capovolgi">⇋</button></div>
      <h5>Ritaglio</h5><select class="inp" id="ear"><option value="none">Nessun ritaglio</option><option value="4:3" selected>4:3 (consigliato)</option><option value="1:1">Quadrato</option><option value="16:9">16:9</option><option value="3:4">Verticale 3:4</option><option value="free">Libero</option></select>
      <p class="small-muted" style="margin:6px 0 0">Trascina sulla foto per scegliere l'area, trascina dentro il riquadro per spostarlo.</p>
      <h5>Luminosità</h5><input type="range" id="ebr" min="50" max="150" value="100"><h5>Contrasto</h5><input type="range" id="eco" min="50" max="150" value="100"><h5>Colore (saturazione)</h5><input type="range" id="esa" min="0" max="200" value="100">
      <div class="btn-row" style="margin-top:12px"><button class="btn ghost sm" id="ers">Azzera</button></div></div></div>
      <div class="btn-row" style="margin-top:18px;justify-content:flex-end"><button class="btn ghost" id="eno">Annulla</button><button class="btn green" id="eok">💾 Usa questa foto</button></div>`);
    const cv=m.querySelector("#edc"), ctx=cv.getContext("2d"); let rot=0, flip=false, crop=null, ratio=4/3, base=null, sc=1, drag=null;
    const val=id=>+m.querySelector(id).value;
    const filt=()=>`brightness(${val("#ebr")}%) contrast(${val("#eco")}%) saturate(${val("#esa")}%)`;
    const costruisci=()=>{ const w=im.naturalWidth, h=im.naturalHeight, sw=rot%180?h:w, sh=rot%180?w:h; base=document.createElement("canvas"); base.width=sw; base.height=sh; const b=base.getContext("2d");
      b.translate(sw/2,sh/2); b.rotate(rot*Math.PI/180); if(flip) b.scale(-1,1); b.drawImage(im,-w/2,-h/2);
      const maxW=Math.min(680, m.querySelector(".ed-wrap").clientWidth-20||680); sc=Math.min(maxW/sw, 460/sh, 1); cv.width=Math.round(sw*sc); cv.height=Math.round(sh*sc); cropDefault(); disegna(); };
    const cropDefault=()=>{ const v=m.querySelector("#ear").value; if(v==="none"){ crop=null; ratio=null; return; } if(v==="free"){ ratio=null; crop={x:0,y:0,w:base.width,h:base.height}; return; }
      const [a,b]=v.split(":").map(Number); ratio=a/b; let w=base.width, h=w/ratio; if(h>base.height){ h=base.height; w=h*ratio; } crop={x:(base.width-w)/2, y:(base.height-h)/2, w, h}; };
    const disegna=()=>{ ctx.filter=filt(); ctx.clearRect(0,0,cv.width,cv.height); ctx.drawImage(base,0,0,cv.width,cv.height); ctx.filter="none";
      if(crop){ ctx.fillStyle="rgba(0,0,0,.55)"; const c={x:crop.x*sc,y:crop.y*sc,w:crop.w*sc,h:crop.h*sc};
        ctx.fillRect(0,0,cv.width,c.y); ctx.fillRect(0,c.y+c.h,cv.width,cv.height-c.y-c.h); ctx.fillRect(0,c.y,c.x,c.h); ctx.fillRect(c.x+c.w,c.y,cv.width-c.x-c.w,c.h);
        ctx.strokeStyle="#fff"; ctx.lineWidth=2; ctx.setLineDash([6,4]); ctx.strokeRect(c.x+1,c.y+1,c.w-2,c.h-2); ctx.setLineDash([]); } };
    const pt=e=>{ const r=cv.getBoundingClientRect(); const k=cv.width/r.width; return {x:Math.max(0,Math.min(base.width,(e.clientX-r.left)*k/sc)), y:Math.max(0,Math.min(base.height,(e.clientY-r.top)*k/sc))}; };
    cv.onpointerdown=e=>{ if(m.querySelector("#ear").value==="none") return; cv.setPointerCapture(e.pointerId); const p=pt(e);
      if(crop && p.x>crop.x && p.x<crop.x+crop.w && p.y>crop.y && p.y<crop.y+crop.h) drag={mode:"move", dx:p.x-crop.x, dy:p.y-crop.y}; else drag={mode:"new", x0:p.x, y0:p.y}; };
    cv.onpointermove=e=>{ if(!drag) return; const p=pt(e);
      if(drag.mode==="move"){ crop.x=Math.max(0,Math.min(base.width-crop.w,p.x-drag.dx)); crop.y=Math.max(0,Math.min(base.height-crop.h,p.y-drag.dy)); }
      else { let w=Math.abs(p.x-drag.x0), h=Math.abs(p.y-drag.y0); if(ratio){ h=w/ratio; } const sx=p.x<drag.x0?-1:1, sy=p.y<drag.y0?-1:1;
        let x=sx<0?drag.x0-w:drag.x0, y=sy<0?drag.y0-h:drag.y0; if(x<0){ w+=x; x=0; } if(y<0){ h+=y; y=0; } w=Math.min(w,base.width-x); h=Math.min(h,base.height-y); if(ratio){ const w2=Math.min(w,h*ratio); h=w2/ratio; w=w2; }
        if(w>20&&h>20) crop={x,y,w,h}; }
      disegna(); };
    cv.onpointerup=()=>{ drag=null; };
    m.querySelector("#erl").onclick=()=>{ rot=(rot+270)%360; costruisci(); };
    m.querySelector("#err").onclick=()=>{ rot=(rot+90)%360; costruisci(); };
    m.querySelector("#efl").onclick=()=>{ flip=!flip; costruisci(); };
    m.querySelector("#ear").onchange=()=>{ cropDefault(); disegna(); };
    ["#ebr","#eco","#esa"].forEach(id=>m.querySelector(id).oninput=disegna);
    m.querySelector("#ers").onclick=()=>{ rot=0; flip=false; ["#ebr","#eco"].forEach(id=>m.querySelector(id).value=100); m.querySelector("#esa").value=100; m.querySelector("#ear").value="4:3"; costruisci(); };
    m.querySelector("#eno").onclick=()=>{ m.remove(); res(null); };
    m.querySelector("#eok").onclick=()=>{ const c=crop||{x:0,y:0,w:base.width,h:base.height}; const k=Math.min(1, 1280/Math.max(c.w,c.h));
      const out=document.createElement("canvas"); out.width=Math.round(c.w*k); out.height=Math.round(c.h*k); const o=out.getContext("2d"); o.filter=filt(); o.drawImage(base,c.x,c.y,c.w,c.h,0,0,out.width,out.height);
      try{ out.toBlob(b=>{ m.remove(); res(b?{blob:b}:null); },"image/jpeg",.86); }catch(err){ m.remove(); toast("Questa immagine non può essere salvata modificata"); res(scelta.web?{url:scelta.src}:null); } };
    requestAnimationFrame(costruisci);
  });
}
async function cambiaFoto(kind,item){
  const sc = await sceltaFoto(item, kind); if(!sc) return;
  const obj = pulisci(item); const old = String(item.img||"").startsWith("idb:") ? item.img.slice(4) : null;
  if(sc.tipo==="auto"){ delete obj.img; }
  else { const r = await editorFoto(sc); if(!r) return;
    if(r.blob){ const key=kind+":"+obj.id+":"+Date.now(); try{ await IDB.set(key, r.blob); }catch(e){ toast("Impossibile salvare la foto"); return; } obj.img="idb:"+key; } else if(r.url) obj.img=r.url; }
  if(salvaScheda(kind,obj)){ if(old && obj.img!=="idb:"+old) IDB.del(old).catch(()=>{}); toast("Foto aggiornata ✔"); route(); }
}
function photoWidget(box, kind, item){
  const st={blob:null, cleared:false};
  const draw=async()=>{ let u=null; if(st.blob) u=URL.createObjectURL(st.blob); else if(!st.cleared && item && item.id){ const r=await resolveImg(kind,item).catch(()=>null); u=r&&r.t; }
    box.innerHTML=`<div class="photo-field"><div class="thumb" style="${u?`background-image:url('${u}')`:""}">${u?"":(item&&item.emoji)||"📷"}</div><div class="btn-row"><button type="button" class="btn ghost sm" id="pwb">🖼️ Scegli / modifica foto</button>${(u&&(st.blob||item.img))?`<button type="button" class="btn ghost sm" id="pwc">Rimuovi</button>`:""}</div></div>`;
    box.querySelector("#pwb").onclick=async()=>{ const sc=await sceltaFoto(item||{nome:"nuova scheda"}, kind); if(!sc) return; if(sc.tipo==="auto"){ st.blob=null; st.cleared=true; draw(); return; } const r=await editorFoto(sc); if(!r) return; if(r.blob){ st.blob=r.blob; st.cleared=false; } else if(r.url){ const f=box.closest("form").querySelector("[name=img]"); if(f) f.value=r.url; } draw(); };
    const c=box.querySelector("#pwc"); if(c) c.onclick=()=>{ st.blob=null; st.cleared=true; draw(); }; };
  draw(); return st;
}
const SCHEMA = {
  alimenti:[["nome","Nome *","text"],["cat","Categoria","select",()=>uniq(D.alimenti.map(a=>a.cat)).sort()],["emoji","Emoji","text"],["stagione","Stagionalità","text"],
    ["kcal","Calorie (kcal/100 g)","num"],["prot","Proteine (g)","num"],["carb","Carboidrati (g)","num"],["grassi","Grassi (g)","num"],["fibre","Fibre (g)","num"],["ig","Indice glicemico (Basso/Medio/Alto)","text"],
    ["desc","Descrizione","area"],["proprieta","Proprietà","area"],["usi","In cucina","area"],["ricco","Nutrienti principali","text"],["scelta","Come sceglierlo","area"],["allergeni","Allergeni","text"],
    ["cons","Scheda di conservazione","select",()=>[""].concat(D.conservazione.map(c=>c.id))],["rischi","Rischi per la sicurezza","rischi"],["wiki","Titolo Wikipedia per la foto automatica","text"]],
  conservazione:[["nome","Nome *","text"],["emoji","Emoji","text"],["gruppo","Gruppo","select",()=>uniq(D.conservazione.map(c=>c.gruppo))],["dove","Dove conservarlo","text"],
    ["frigo","🧊 Frigorifero","area"],["freezer","❄️ Congelatore","area"],["dispensa","🏺 Dispensa","area"],["consigli","💡 Consigli","area"],["segni","🗑️ Quando buttarlo","area"],["rischi","Rischi per la sicurezza","rischi"]],
  patogeni:[["nome","Nome *","text"],["tipo","Tipo","select",()=>uniq(D.patogeni.map(p=>p.tipo))],["emoji","Emoji","text"],["gravita","Gravità (1 lieve – 3 alta)","select",()=>["1","2","3"]],
    ["alimenti","Alimenti a rischio","area"],["incubazione","Incubazione","text"],["durata","Durata","text"],["sintomi","Sintomi","area"],["rischio","Più a rischio","area"],["prevenzione","Prevenzione","area"],["curiosita","Lo sapevi?","area"],["wiki","Titolo Wikipedia per la foto automatica","text"]]
};
const DETT = {alimenti:"alimento/", conservazione:"conservazione/", patogeni:"patogeno/"};
const TITOLI = {alimenti:"alimento", conservazione:"scheda di conservazione", patogeni:"scheda di sicurezza"};
function formScheda(kind, item){
  const nuovo = !item; item = item || {emoji: kind==="alimenti"?"🥗":kind==="patogeni"?"🦠":"📦"};
  const campo=([k,l,t,opts])=>{ const v=item[k]==null?"":item[k];
    if(t==="area") return `<div class="full"><label>${l}</label><textarea class="inp" name="${k}" style="min-height:70px">${esc(v)}</textarea></div>`;
    if(t==="num") return `<div><label>${l}</label><input class="inp" type="number" step="any" min="0" name="${k}" value="${esc(v)}"></div>`;
    if(t==="select"){ const o=opts(); if(v!=="" && !o.includes(String(v))) o.push(String(v)); return `<div><label>${l}</label><select class="inp" name="${k}">${o.map(x=>`<option value="${esc(x)}" ${String(x)===String(v)?"selected":""}>${esc(kind==="alimenti"&&k==="cons"? (x?((find("conservazione",x)||{}).nome||x):"— nessuna —") : x)}</option>`).join("")}</select></div>`; }
    if(t==="rischi") return `<div class="full"><label>${l}</label><div style="display:flex;flex-wrap:wrap;gap:6px 16px">${D.patogeni.map(p=>`<label class="opt" style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" name="rischi" value="${p.id}" ${(item.rischi||[]).includes(p.id)?"checked":""}> ${p.emoji} ${esc(p.nome.split(" (")[0])}</label>`).join("")}</div></div>`;
    return `<div><label>${l}</label><input class="inp" name="${k}" value="${esc(v)}" ${k==="nome"?"required":""}></div>`; };
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">${nuovo?"Nuova":"Modifica"} ${TITOLI[kind]}</span><h2>${nuovo?"➕ Aggiungi":"✏️ "+esc(item.nome)}</h2>${!nuovo&&item._src==="base"?`<p>Le modifiche vengono salvate a parte: potrai sempre ripristinare l'originale.</p>`:""}</div></div>
    <div class="panel"><form class="form" id="sf">${SCHEMA[kind].map(campo).join("")}
      ${kind!=="conservazione"?`<div class="full"><label>Foto</label><div id="pfw"></div><input type="hidden" name="img" value="${esc(item.img&&!String(item.img).startsWith("idb:")?item.img:"")}"></div>`:""}
      <div class="full btn-row"><button class="btn green" type="submit">💾 Salva</button><a class="btn ghost" href="#/${nuovo?({alimenti:"alimenti",conservazione:"conservazione",patogeni:"sicurezza"}[kind]):DETT[kind]+esc(item.id)}">Annulla</a></div></form></div></div>`;
  const pw = kind!=="conservazione" ? photoWidget($("#pfw"), kind, nuovo?null:item) : {};
  $("#sf").onsubmit = async e=>{ e.preventDefault(); const fd=new FormData(e.target); const obj = nuovo ? {} : pulisci(item);
    SCHEMA[kind].forEach(([k,l,t])=>{ if(t==="rischi") obj.rischi=fd.getAll("rischi"); else if(t==="num"){ const v=fd.get(k); obj[k]= v===""?0:+v; } else if(k==="gravita") obj[k]=+fd.get(k); else obj[k]=String(fd.get(k)||"").trim(); });
    if(!obj.nome){ toast("Il nome è obbligatorio"); return; }
    if(nuovo){ let base=slug(obj.nome), id=base, i=2; while(find(kind,id)) id=base+"-"+(i++); obj.id=id; }
    const url = fd.get("img"); if(url) obj.img=url.trim();
    if(pw.blob){ const key=kind+":"+obj.id+":"+Date.now(); try{ await IDB.set(key,pw.blob); obj.img="idb:"+key; }catch(err){ toast("Impossibile salvare la foto"); } } else if(pw.cleared) delete obj.img;
    if(salvaScheda(kind,obj)){ toast("Salvato ✔"); go(DETT[kind]+obj.id); } };
}
function modificaScheda(arg){ const [kind,...r]=arg.split("/"); const id=r.join("/");
  if(kind==="ricette"){ go("gestisci/modifica/"+id); return; }
  const it=find(kind,id); if(!SCHEMA[kind]||!it){ view.innerHTML=`<div class="wrap empty"><div class="e">🤷</div>Scheda non trovata.</div>`; return; } formScheda(kind,it); }
function nuovaScheda(kind){ if(kind==="ricette"){ GTab="nuova"; go("gestisci"); return; } if(!SCHEMA[kind]){ go("home"); return; } formScheda(kind,null); }

/* ---------------- USO OFFLINE: SCARICA TUTTO ---------------- */
let OFF_RUN = false;
function oggi(){ return new Date().toISOString().slice(0,10); }
function offBar(titolo, testo, frac){
  let b=$("#offbar"); if(!b){ b=document.createElement("div"); b.id="offbar"; b.className="offbar"; b.innerHTML=`<button class="x" title="Nascondi">✕</button><b></b><span></span><div class="bar"><i></i></div>`; document.body.appendChild(b); b.querySelector(".x").onclick=()=>b.style.display="none"; }
  b.querySelector("b").textContent=titolo; b.querySelector("span").textContent=testo; b.querySelector("i").style.width=Math.round((frac||0)*100)+"%";
}
function offBarFine(msg){ const b=$("#offbar"); if(!b) return; offBar("✔ Programma aggiornato", msg, 1); setTimeout(()=>{ const x=$("#offbar"); if(x) x.remove(); }, 60000); }
async function scaricaBlob(url){ try{ const r=await fetch(url); if(!r.ok) return null; const b=await r.blob(); return (b.size>800 && /^image\//.test(b.type)) ? b : null; }catch(e){ return null; } }
const pausa = ms=>new Promise(r=>setTimeout(r,ms));
async function getJSONRiprova(url, tent){ for(let k=0;k<(tent||4);k++){ try{ return await getJSON(url); }catch(e){ if(k===(tent||4)-1) throw e; await pausa(1500*(k+1)); } } }
async function importaTutteOnline(prog){
  const j = await getJSONRiprova("https://www.themealdb.com/api/json/v1/1/list.php?a=list");
  const aree = ((j&&j.meals)||[]).map(x=>x.strArea).filter(x=>x && x!=="Unknown");
  const noti = new Set(D.ricette.map(r=>norm(r.en||"")).concat(D.ricette.map(r=>norm(r.nome))));
  const diag={aree:aree.length, trovate:0, nuove:0, ok:0, err:0, areeErr:0, ultimoErr:""}; offSt.diag=diag;
  const lista=[];
  for(let q=0;q<aree.length;q++){ const a=aree[q]; prog(0,0,`Cerco ricette: area ${q+1} di ${aree.length}`);
    try{ const f=await getJSONRiprova("https://www.themealdb.com/api/json/v1/1/filter.php?a="+encodeURIComponent(a)); ((f&&f.meals)||[]).forEach(m=>{ diag.trovate++; if(!noti.has(norm(m.strMeal)) && !lista.some(x=>x.idMeal===m.idMeal)) lista.push(m); }); }
    catch(e){ diag.areeErr++; diag.ultimoErr="area "+a+": "+String(e&&e.message||e); }
    await pausa(120); }
  diag.nuove=lista.length; saveOff();
  let n=0, i=0;
  const worker=async()=>{ while(i<lista.length){ const m=lista[i++];
      try{ const d=await getJSONRiprova("https://www.themealdb.com/api/json/v1/1/lookup.php?i="+m.idMeal); const mm=d&&d.meals&&d.meals[0];
        if(mm){ const r=fromMeal(mm); user.ricette=user.ricette.filter(x=>x.id!==r.id); user.ricette.push(r); n++; diag.ok++; } else { diag.err++; diag.ultimoErr="risposta vuota"; } }
      catch(e){ diag.err++; diag.ultimoErr=String(e&&e.message||e); }
      prog(i, lista.length); if(n%15===0){ saveUser(); saveOff(); } await pausa(150); } };
  await Promise.all([worker(),worker()]);
  saveOff(); if(!saveUser()) diag.ultimoErr="spazio di archiviazione pieno"; reload(); return n;
}
async function traduciInCoda(prog){
  if(offSt.quotaGiorno===oggi()) return {fatte:0, quota:true};
  const coda = D.ricette.filter(r=>r._src!=="base" && daTradurre(r)); let fatte=0;
  for(let k=0;k<coda.length;k++){ prog(k, coda.length);
    try{ const o=await traduciOggettoRicetta(coda[k], coda[k].lingua&&coda[k].lingua!=="it"?coda[k].lingua:"en", true); user.ricette=user.ricette.filter(x=>x.id!==o.id); user.ricette.push(o); saveUser(); fatte++; }
    catch(e){ if(e instanceof QuotaErr){ offSt.quotaGiorno=oggi(); saveOff(); return {fatte, quota:true, resto:coda.length-k}; } if(e instanceof NetErr) return {fatte, rete:true}; } }
  reload(); return {fatte, resto:0};
}
async function scaricaTutto(manuale){
  if(OFF_RUN){ if(manuale) toast("Aggiornamento già in corso"); return; }
  if(!navigator.onLine){ if(manuale) toast("Serve una connessione a internet"); return; }
  OFF_RUN=true; const rep={ricette:0, foto:0, trad:0};
  try{
    offBar("📥 Aggiornamento completo","Controllo novità online…",0.02);
    await checkUpdates(false);
    if(manuale || !offSt.ricette || Date.now()-offSt.ricette > 30*864e5){
      offBar("📥 Aggiornamento completo","Importo le ricette online…",0.05);
      try{ rep.ricette = await importaTutteOnline((d,n,t)=>offBar("📥 Ricette online", t || `Importate ${d} di ${n}`, t?0.05:0.1+0.2*d/Math.max(n,1))); offSt.ricette=Date.now(); offSt.errRic=""; saveOff(); }catch(e){ offSt.errRic="Archivio ricette online non raggiungibile ("+(e&&e.message||"errore")+")"; saveOff(); }
    }
    const tutti=[...D.ricette.map(x=>["ricette",x]),...D.alimenti.map(x=>["alimenti",x]),...D.patogeni.map(x=>["patogeni",x])].filter(([k,x])=>!offIdx[k+":"+x.id] && !(x.img && !/^https?:/i.test(x.img)));
    let i=0, done=0;
    const worker=async()=>{ while(i<tutti.length){ const [k,x]=tutti[i++]; try{ const r=await resolveNet(k,x); if(r){ const b=(/\/thumb\//.test(r.t)? await scaricaBlob(sized(r.t,800)) : null) || await scaricaBlob(r.t) || (r.o!==r.t ? await scaricaBlob(r.o) : null);
        if(b){ await IDB.set("auto:"+k+":"+x.id, b); offIdx[k+":"+x.id]=1; rep.foto++; } } }catch(e){} done++; if(done%10===0){ saveOff(); offBar("📥 Foto per l'uso offline", `Salvate ${Object.keys(offIdx).length} foto · ${done} di ${tutti.length} controllate`, 0.3+0.55*done/Math.max(tutti.length,1)); } } };
    await Promise.all([worker(),worker(),worker(),worker()]); saveOff();
    offBar("🌐 Traduzione ricette","In corso…",0.86);
    const t = await traduciInCoda((d,n)=>offBar("🌐 Traduzione ricette", `${d} di ${n}`, 0.86+0.13*d/Math.max(n,1))); rep.trad=t.fatte;
    offSt.ultimo=Date.now(); saveOff(); reload(); setVer();
    const resto = D.ricette.filter(r=>daTradurre(r)).length;
    offBarFine((offSt.errRic?"⚠️ "+offSt.errRic+". ":"")+`${rep.ricette} ricette importate, ${rep.foto} foto salvate, ${rep.trad} ricette tradotte.`+(resto?` ${resto} da tradurre: continuo nei prossimi giorni.`:""));
    if(location.hash.match(/^#\/(home|ricette|gestisci)?$/) || !location.hash) route();
  } finally { OFF_RUN=false; }
}
function pannelloOffline(box){
  const tot = D.ricette.length + D.alimenti.length + D.patogeni.length, salv = Object.keys(offIdx).length;
  const web = D.ricette.filter(r=>String(r.id).startsWith("web-")).length, daTr = D.ricette.filter(r=>daTradurre(r)).length;
  box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr"><div class="panel"><h3>📥 Programma completo per l'uso offline</h3>
    <p>Con internet il programma salva al suo interno le foto, importa tutte le ricette online disponibili e le traduce in italiano un po' alla volta (secondo la quota giornaliera del traduttore). Dopo funziona completo anche senza connessione.</p>
    <table class="nutri"><tr><td>Foto salvate nel programma</td><td>${salv} di ${tot}</td></tr><tr><td>Ricette totali</td><td>${D.ricette.length}</td></tr><tr><td>Ricette importate online</td><td>${web}${offSt.errRic?` <span style="color:var(--brand)">⚠️ ${esc(offSt.errRic)}</span>`:""}</td></tr><tr><td>Ricette ancora da tradurre</td><td>${daTr}${offSt.quotaGiorno===oggi()?" (quota di oggi esaurita)":""}</td></tr>${offSt.diag?`<tr><td>Diagnostica ricette online</td><td>aree ${offSt.diag.aree} · trovate ${offSt.diag.trovate} · nuove ${offSt.diag.nuove} · importate ${offSt.diag.ok} · errori ${offSt.diag.err}${offSt.diag.ultimoErr?" ("+esc(offSt.diag.ultimoErr)+")":""}</td></tr>`:""}<tr><td>Ultimo aggiornamento completo</td><td>${offSt.ultimo?new Date(offSt.ultimo).toLocaleString("it-IT"):"mai"}</td></tr></table>
    <div class="btn-row" style="margin-top:16px"><button class="btn green" id="offgo">📥 Scarica e aggiorna tutto ora</button></div></div>
    <div class="panel"><h3>⚙️ Impostazioni</h3><label class="opt" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="offauto" ${offSt.auto?"checked":""}> Aggiorna automaticamente a ogni avvio (solo ciò che manca)</label>
    <p class="small-muted">Le traduzioni usano la quota gratuita del traduttore: inserendo la tua email nel Traduttore se ne fanno circa 30 al giorno invece di 3.</p>
    <div class="btn-row"><button class="btn ghost" id="offdel">Elimina le foto salvate</button></div></div></div>`;
  $("#offgo").onclick=async()=>{ $("#offgo").disabled=true; await scaricaTutto(true); pannelloOffline(box); };
  $("#offauto").onchange=e=>{ offSt.auto=e.target.checked; saveOff(); };
  $("#offdel").onclick=async()=>{ if(!confirm("Eliminare le foto salvate per l'uso offline? Verranno riscaricate quando sei online.")) return; for(const k of Object.keys(offIdx)){ try{ await IDB.del("auto:"+k); }catch(e){} } offIdx={}; saveOff(); toast("Foto offline eliminate"); pannelloOffline(box); };
}

/* ---------------- PREFERITI ---------------- */
function preferiti(){
  const l = favs.map(id=>find("ricette",id)).filter(Boolean);
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">La tua raccolta</span><h2>❤️ Ricette preferite</h2><p>Tocca il cuore su qualsiasi ricetta per salvarla qui</p></div></div>
    ${l.length?`<div class="grid">${l.map(recipeCard).join("")}</div>`:`<div class="empty"><div class="e">🤍</div>Non hai ancora ricette preferite.<br><br><a class="btn" href="#/ricette">Sfoglia le ricette</a></div>`}</div>`;
}

/* ---------------- RICERCA GLOBALE ---------------- */
function cerca(term){
  q.value = term; const n = norm(term);
  const R = D.ricette.filter(r=>norm(r.nome+" "+r.desc+" "+(r.ingr||[]).join(" ")+" "+r.paese+" "+r.cat).includes(n));
  const A = D.alimenti.filter(a=>norm(a.nome+" "+a.desc+" "+a.cat).includes(n));
  const C = D.conservazione.filter(c=>norm(c.nome+" "+c.consigli).includes(n));
  const P = D.patogeni.filter(p=>norm(p.nome+" "+p.alimenti+" "+p.sintomi).includes(n));
  const tot = R.length+A.length+C.length+P.length;
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">Risultati</span><h2>«${esc(term)}»</h2><p>${tot} risultati</p></div></div>
    ${!tot?`<div class="empty"><div class="e">🔍</div>Nessun risultato. Prova con un'altra parola.</div>`:""}
    ${R.length?`<h3 style="font-family:var(--serif);font-size:24px">Ricette (${R.length})</h3><div class="grid">${R.map(recipeCard).join("")}</div>`:""}
    ${A.length?`<h3 style="font-family:var(--serif);font-size:24px;margin-top:34px">Alimenti (${A.length})</h3><div class="grid sm">${A.map(foodCard).join("")}</div>`:""}
    ${C.length?`<h3 style="font-family:var(--serif);font-size:24px;margin-top:34px">Conservazione (${C.length})</h3><div class="chips">${C.map(c=>`<a class="chip" href="#/conservazione/${esc(c.id)}">${c.emoji} ${esc(c.nome)}</a>`).join("")}</div>`:""}
    ${P.length?`<h3 style="font-family:var(--serif);font-size:24px;margin-top:34px">Virus, batteri e parassiti (${P.length})</h3><div class="grid">${P.map(pathCard).join("")}</div>`:""}
  </div>`;
}

/* ---------------- GESTISCI / AGGIORNA ---------------- */
let GTab = "nuova";
function gestisci(arg){
  let editing = null;
  if(arg && arg.startsWith("modifica/")){ editing = find("ricette", arg.slice(9)); GTab="nuova"; }
  if(arg==="online-agg") GTab="agg";
  if(arg==="da-traduttore") GTab="nuova";
  const tabs = [["nuova", editing?"✏️ Modifica ricetta":"➕ Nuova ricetta"],["mie","📚 Le mie modifiche"],["offline","📥 Uso offline"],["agg","🔄 Aggiornamenti"],["online","🌐 Cerca online"],["io","📦 Importa / Esporta"],["info","ℹ️ Informazioni"]];
  view.innerHTML = `<div class="wrap section"><div class="h-sec"><div><span class="kicker">Il tuo ricettario</span><h2>Aggiorna e personalizza</h2><p>Aggiungi ricette, modificale, importa pacchetti di aggiornamento</p></div></div>
    <div class="tabs">${tabs.map(t=>`<button data-tab="${t[0]}" class="${GTab===t[0]?"on":""}">${t[1]}</button>`).join("")}</div><div id="gt"></div></div>`;
  view.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{ GTab=b.dataset.tab; if(location.hash!=="#/gestisci") { location.hash="#/gestisci"; } else gestisci(); });
  const box = $("#gt");
  if(GTab==="nuova"){ let pf=null; if(!editing && arg==="da-traduttore" && PREFILL){ pf=PREFILL; PREFILL=null; } formRicetta(box, editing||pf); }
  if(GTab==="mie") mieRicette(box);
  if(GTab==="online") online(box);
  if(GTab==="agg") pannelloAgg(box);
  if(GTab==="offline") pannelloOffline(box);
  if(GTab==="io") importExport(box);
  if(GTab==="info") infoAgg(box);
}
function formRicetta(box, r){
  r = r || {};
  const cats = uniq(D.ricette.map(x=>x.cat).concat(Object.keys(CAT_EMOJI))).sort();
  box.innerHTML = `<div class="panel"><form class="form" id="rf">
    <div><label>Nome della ricetta *</label><input class="inp" name="nome" required value="${esc(r.nome)}"></div>
    <div><label>Categoria</label><select class="inp" name="cat">${cats.map(c=>`<option ${c===r.cat?"selected":""}>${esc(c)}</option>`).join("")}</select></div>
    <div><label>Paese di origine</label><input class="inp" name="paese" value="${esc(r.paese||"Italia")}"></div>
    <div><label>Bandiera / emoji paese</label><input class="inp" name="flag" value="${esc(r.flag||"🇮🇹")}"></div>
    <div><label>Difficoltà</label><select class="inp" name="diff">${["Facile","Media","Difficile"].map(d=>`<option ${d===r.diff?"selected":""}>${d}</option>`).join("")}</select></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px"><div><label>Tempo (min)</label><input class="inp" type="number" min="1" name="tempo" value="${esc(r.tempo||30)}"></div><div><label>Porzioni</label><input class="inp" type="number" min="1" name="porz" value="${esc(r.porz||4)}"></div><div><label>Emoji</label><input class="inp" name="emoji" value="${esc(r.emoji||"🍽️")}"></div></div>
    <div class="full"><label>Descrizione</label><textarea class="inp" name="desc" style="min-height:80px">${esc(r.desc)}</textarea></div>
    <div><label>Ingredienti (uno per riga) *</label><textarea class="inp" name="ingr" required style="min-height:220px">${esc((r.ingr||[]).join("\n"))}</textarea></div>
    <div><label>Procedimento (un passaggio per riga) *</label><textarea class="inp" name="passi" required style="min-height:220px">${esc((r.passi||[]).join("\n"))}</textarea></div>
    <div class="full"><label>Consiglio / note</label><input class="inp" name="note" value="${esc(r.note)}"></div>
    <div><label>Foto</label><div id="pfw"></div><div class="hint">Carica una foto dal computer o da un indirizzo web e modificala (ritaglio, rotazione, luminosità…).</div></div>
    <div><label>…oppure percorso / indirizzo della foto</label><input class="inp" name="img" value="${esc(r.img && !String(r.img).startsWith("data:")?r.img:"")}" placeholder="img/ricette/miaricetta.jpg o https://…"><div class="hint">Titolo Wikipedia per la foto automatica: <input class="inp" name="wiki" value="${esc(r.wiki)}" style="margin-top:4px"></div></div>
    <div class="full btn-row"><button class="btn green" type="submit">💾 Salva ricetta</button>${r.id?`<a class="btn ghost" href="#/ricetta/${esc(r.id)}">Annulla</a>`:""}</div>
  </form></div>`;
  let dataImg = r.img && String(r.img).startsWith("data:") ? r.img : null;
  const pw = photoWidget($("#pfw"), "ricette", r);
  $("#rf").onsubmit = async e=>{ e.preventDefault(); const fd=new FormData(e.target); const lines=k=>String(fd.get(k)||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const obj = { id: r.id || uniqueId(slug(fd.get("nome"))), nome:fd.get("nome").trim(), cat:fd.get("cat"), paese:fd.get("paese").trim(), flag:fd.get("flag").trim(), diff:fd.get("diff"),
      tempo:+fd.get("tempo")||30, porz:+fd.get("porz")||4, emoji:fd.get("emoji").trim()||"🍽️", desc:fd.get("desc").trim(), ingr:lines("ingr"), passi:lines("passi"), note:fd.get("note").trim(),
      wiki:fd.get("wiki").trim()||undefined, en:r.en };
    const path = fd.get("img").trim(); if(dataImg) obj.img=dataImg; else if(path) obj.img=path; else if(r.img && String(r.img).startsWith("idb:")) obj.img=r.img;
    if(pw.blob){ const key="ricette:"+obj.id+":"+Date.now(); try{ await IDB.set(key, pw.blob); obj.img="idb:"+key; }catch(err){ toast("Impossibile salvare la foto"); } } else if(pw.cleared){ delete obj.img; }
    user.ricette = user.ricette.filter(x=>x.id!==obj.id); user.ricette.push(obj);
    Object.keys(imgCache).forEach(k=>{ if(k.startsWith("ricette:"+obj.id+":")) delete imgCache[k]; }); saveImgCache();
    if(saveUser()){ reload(); toast("Ricetta salvata ✔"); go("ricetta/"+obj.id); } };
}
/* ---------------- Aggiornamento automatico online ---------------- */
function contaPack(p){ return KINDS.reduce((n,k)=>n+((p&&p[k])||[]).length,0); }
async function checkUpdates(manual){
  if(!updCfg.url) return {ok:false, msg:"Nessun indirizzo di aggiornamento impostato"};
  let j;
  try{ const sep = updCfg.url.includes("?")?"&":"?"; const r = await fetch(updCfg.url+sep+"t="+Date.now(), {cache:"no-store"});
    if(!r.ok) throw new Error("HTTP "+r.status); j = await r.json(); }
  catch(e){ updCfg.last=Date.now(); updCfg.esito="Non raggiungibile ("+(navigator.onLine?e.message:"offline")+")"; saveUpdCfg(); return {ok:false, msg:updCfg.esito}; }
  if(!j || typeof j!=="object" || !j.versione){ updCfg.esito="File di aggiornamento non valido"; saveUpdCfg(); return {ok:false,msg:updCfg.esito}; }
  KINDS.forEach(k=>{ if(!Array.isArray(j[k])) j[k]=[]; j[k]=j[k].filter(x=>x&&typeof x==="object"&&x.id&&x.nome).map(x=>{ const c=Object.assign({},x); delete c._src; return c; }); });
  updCfg.last = Date.now();
  if(remote && remote.versione===j.versione){ updCfg.esito="Già aggiornato (versione "+j.versione+")"; saveUpdCfg(); return {ok:true, nuovo:false, msg:updCfg.esito}; }
  const prima = new Set(D.ricette.map(r=>r.id));
  const nuove = j.ricette.filter(r=>!prima.has(r.id)).length;
  if(!LS.set("rm_remote", j)){ updCfg.esito="Spazio insufficiente per salvare l'aggiornamento"; saveUpdCfg(); return {ok:false,msg:updCfg.esito}; }
  remote = j; reload();
  updCfg.esito = "Aggiornato alla versione "+j.versione+" ("+contaPack(j)+" elementi, "+nuove+" nuove ricette)"; saveUpdCfg();
  return {ok:true, nuovo:true, nuove, msg:updCfg.esito};
}
function pannelloAgg(box){
  const dt = updCfg.last ? new Date(updCfg.last).toLocaleString("it-IT") : "mai";
  box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr">
    <div class="panel"><h3>🔄 Aggiornamenti online</h3>
      <p>All'avvio il programma controlla se sono state pubblicate nuove ricette, alimenti o schede e le aggiunge da solo. Le ricette nuove compaiono con l'etichetta <b>🆕 Novità</b> e in Home.</p>
      <table class="nutri"><tr><td>Versione installata</td><td>${esc(remote?remote.versione:"nessuna")}</td></tr>
      <tr><td>Contenuti online</td><td>${remote?contaPack(remote):0} elementi</td></tr>
      <tr><td>Ultimo controllo</td><td>${esc(dt)}</td></tr><tr><td>Esito</td><td>${esc(updCfg.esito||"—")}</td></tr></table>
      ${remote&&remote.note?`<div class="note" style="margin-top:14px"><b>📰 Note di questa versione</b>${esc(remote.note)}</div>`:""}
      <div class="btn-row" style="margin-top:16px"><button class="btn green" id="uchk">Controlla ora</button>${remote?`<button class="btn ghost" id="urem">Rimuovi aggiornamento</button>`:""}</div></div>
    <div class="panel"><h3>⚙️ Impostazioni</h3>
      <label class="opt" style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" id="uauto" ${updCfg.auto?"checked":""}> Controlla automaticamente a ogni avvio</label>
      <label style="font-weight:700;font-size:14px">Indirizzo del file di aggiornamento</label>
      <input class="inp" id="uurl" value="${esc(updCfg.url)}" style="margin-top:6px">
      <p class="small-muted">Predefinito: il file <i>aggiornamento.json</i> pubblicato su GitHub. Puoi indicare un altro indirizzo (deve essere un file JSON pubblico).</p>
      <div class="btn-row"><button class="btn ghost" id="usave">Salva</button><button class="btn ghost" id="udef">Ripristina predefinito</button></div></div></div>`;
  $("#uchk").onclick = async ()=>{ const b=$("#uchk"); b.disabled=true; b.textContent="Controllo in corso…"; const r=await checkUpdates(true); toast(r.msg); pannelloAgg(box); };
  const rm=$("#urem"); if(rm) rm.onclick=()=>{ if(confirm("Rimuovere i contenuti scaricati online? Potrai riscaricarli con 'Controlla ora'.")){ remote=null; localStorage.removeItem("rm_remote"); updCfg.esito="Aggiornamento rimosso"; saveUpdCfg(); reload(); pannelloAgg(box); toast("Aggiornamento rimosso"); } };
  $("#uauto").onchange=e=>{ updCfg.auto=e.target.checked; saveUpdCfg(); toast(updCfg.auto?"Controllo automatico attivo":"Controllo automatico disattivato"); };
  $("#usave").onclick=()=>{ updCfg.url=$("#uurl").value.trim(); saveUpdCfg(); toast("Indirizzo salvato"); };
  $("#udef").onclick=()=>{ updCfg.url=UPD_DEFAULT; saveUpdCfg(); pannelloAgg(box); toast("Indirizzo predefinito ripristinato"); };
}
function uniqueId(base){ let id=base, i=2; while(find("ricette",id)) id=base+"-"+(i++); return id; }
function mieRicette(box){
  const NOMI={ricette:"Ricetta",alimenti:"Alimento",conservazione:"Conservazione",patogeni:"Sicurezza"}, ROTTA={ricette:"ricetta/",alimenti:"alimento/",conservazione:"conservazione/",patogeni:"patogeno/"};
  const altri = ["alimenti","conservazione","patogeni"].flatMap(k=>user[k].map(x=>({k,x})));
  const extra = altri.length ? `<h3 style="font-family:var(--serif);margin-top:26px">Altre schede modificate o aggiunte</h3>`+altri.map(({k,x})=>`<div class="mine"><span class="e">${x.emoji||"📄"}</span><b>${esc(x.nome)}</b><span class="small-muted">${NOMI[k]} · ${(window.DB[k]||[]).some(y=>y.id===x.id)?"modifica":"nuova"}</span><a class="btn ghost sm" href="#/${ROTTA[k]}${esc(x.id)}">Apri</a><a class="btn ghost sm" href="#/modifica/${k}/${esc(x.id)}">Modifica</a><button class="btn ghost sm" data-${(window.DB[k]||[]).some(y=>y.id===x.id)?"ripristina":"elimina"}="${k}/${esc(x.id)}">${(window.DB[k]||[]).some(y=>y.id===x.id)?"↩️":"🗑️"}</button></div>`).join("") : "";
  const l = user.ricette;
  box.innerHTML = l.length ? l.map(r=>`<div class="mine"><span class="e">${r.emoji||"🍽️"}</span><b>${esc(r.nome)}</b><span class="small-muted">${(window.DB.ricette||[]).some(x=>x.id===r.id)?"modifica di una ricetta originale":"ricetta tua"}</span>
      <a class="btn ghost sm" href="#/ricetta/${esc(r.id)}">Apri</a><a class="btn ghost sm" href="#/gestisci/modifica/${esc(r.id)}">Modifica</a><button class="btn ghost sm" data-del="${esc(r.id)}">🗑️</button></div>`).join("")
    : `<div class="empty"><div class="e">📝</div>Non hai ancora aggiunto o modificato ricette.</div>`;
  box.insertAdjacentHTML("beforeend", extra);
  box.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{ if(confirm("Eliminare questa ricetta (o la tua modifica)?")){ user.ricette=user.ricette.filter(x=>x.id!==b.dataset.del); saveUser(); reload(); mieRicette(box); toast("Eliminata"); } });
}
function importExport(box){
  const n = KINDS.map(k=>user[k].length).reduce((a,b)=>a+b,0);
  box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr">
    <div class="panel"><h3>📥 Importa aggiornamento</h3><p>Carica un file <b>.json</b> con nuove ricette, alimenti, schede di conservazione o patogeni (anche esportato da un altro computer).</p>
      <input type="file" accept=".json,application/json" id="imp" class="inp"><p class="small-muted">Formato: { "ricette":[…], "alimenti":[…], "conservazione":[…], "patogeni":[…] } oppure un elenco di ricette.</p></div>
    <div class="panel"><h3>📤 Esporta / backup</h3><p>Salva in un file tutte le tue ricette e modifiche (${n} elementi) per tenerle al sicuro o trasferirle su un altro PC.</p>
      <div class="btn-row"><button class="btn" id="exp">Scarica backup</button><button class="btn ghost" id="expall">Esporta tutto il ricettario</button></div></div>
    <div class="panel"><h3>🖼️ Foto</h3><p>Le foto scaricate da internet vengono memorizzate per i successivi avvii. Se qualche foto non è corretta puoi svuotare la memoria e farle ricercare di nuovo.</p><button class="btn ghost" id="clr">Svuota memoria foto</button></div>
    <div class="panel"><h3>♻️ Ripristino</h3><p>Elimina tutte le tue ricette, modifiche e preferiti e torna al ricettario originale.</p><button class="btn ghost" id="rst">Ripristina tutto</button></div>
  </div>`;
  const dl=(obj,name)=>{ if(IS_ANDROID){ const r=window.AndroidApp.salvaFile(name, JSON.stringify(obj,null,2)); toast(r?"Salvato in "+r:"Salvataggio non riuscito"); return; } const b=new Blob([JSON.stringify(obj,null,2)],{type:"application/json"}); const a=document.createElement("a"); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},500); };
  const stamp = new Date().toISOString().slice(0,10);
  const conFoto = async lista=>Promise.all(lista.map(async x=>{ const c=Object.assign({},x); Object.keys(c).forEach(k=>{ if(k[0]==="_") delete c[k]; }); if(c.img && String(c.img).startsWith("idb:")){ try{ const b=await IDB.get(c.img.slice(4)); if(b) c.imgData=await blobToDataURL(b); }catch(e){} delete c.img; } return c; }));
  $("#exp").onclick=async()=>{ const o={app:"Ricettario del Mondo",tipo:"backup",data:stamp,preferiti:favs}; for(const k of KINDS) o[k]=await conFoto(user[k]); dl(o, `ricettario-backup-${stamp}.json`); toast("Backup creato (foto incluse)"); };
  $("#expall").onclick=async()=>{ const o={app:"Ricettario del Mondo",tipo:"completo",data:stamp}; for(const k of KINDS) o[k]=await conFoto(D[k]); dl(o,`ricettario-completo-${stamp}.json`); };
  $("#clr").onclick=()=>{ imgCache={}; LS.set("rm_img",{}); toast("Memoria foto svuotata"); };
  $("#rst").onclick=()=>{ if(confirm("Eliminare tutte le tue ricette, modifiche e preferiti? L'operazione non si può annullare.")){ KINDS.forEach(k=>user[k]=[]); favs=[]; saveUser(); saveFavs(); reload(); toast("Ricettario ripristinato"); importExport(box); } };
  $("#imp").onchange = e=>{ const f=e.target.files[0]; if(!f) return; const rd=new FileReader(); rd.onload=async()=>{ try{
      let data = JSON.parse(rd.result); if(Array.isArray(data)) data={ricette:data};
      let added=0; for(const k of KINDS){ for(const x of (data[k]||[])){ if(!x||!x.id||!x.nome) continue; Object.keys(x).forEach(q=>{ if(q[0]==="_") delete x[q]; });
        if(x.imgData){ try{ const key=k+":"+x.id+":"+Date.now(); await IDB.set(key, await dataURLToBlob(x.imgData)); x.img="idb:"+key; }catch(err){} delete x.imgData; }
        user[k]=user[k].filter(y=>y.id!==x.id); user[k].push(x); added++; } }
      if(Array.isArray(data.preferiti)) favs=uniq(favs.concat(data.preferiti));
      if(saveUser()){ saveFavs(); reload(); toast(added+" elementi importati ✔"); importExport(box); }
    }catch(err){ toast("File non valido: "+err.message); } }; rd.readAsText(f,"utf-8"); };
}
function online(box){
  box.innerHTML = `<div class="panel"><h3>🌐 Scopri ricette online</h3><p>Cerca nell'archivio gratuito <b>TheMealDB</b> (oltre 300 ricette internazionali con foto) e importale nel tuo ricettario. I testi originali sono in inglese: dopo l'importazione puoi tradurli o modificarli con il pulsante ✏️ Modifica.</p>
    <form class="toolbar" id="of"><input class="inp" style="max-width:380px" placeholder="Nome in inglese: es. lasagne, curry, cake…" id="oq"><button class="btn">Cerca</button><button class="btn ghost" type="button" id="orand">🎲 Ricetta a caso</button></form>
    <label class="opt" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="otr" checked> 🌐 Traduci in italiano durante l'importazione (servono internet e quota di traduzione disponibile)</label>
    <div class="toolbar" style="margin-top:6px"><b>Esplora per paese:</b><select class="inp" id="oarea" style="max-width:240px;margin-left:0"><option value="">Caricamento paesi…</option></select><button class="btn ghost" type="button" id="oshow">Mostra ricette</button><button class="btn green" type="button" id="oall" style="display:none">⬇️ Importa tutte</button><span class="small-muted" id="oprog"></span></div>
    <div id="or" class="online-res"></div></div>`;
  const known = ()=>new Set(D.ricette.map(r=>norm(r.en||"")).concat(D.ricette.map(r=>norm(r.nome))));
  const importMeal = async m=>{ if(!m.strInstructions){ const j=await getJSON("https://www.themealdb.com/api/json/v1/1/lookup.php?i="+m.idMeal); m=j&&j.meals&&j.meals[0]; if(!m) throw new Error("non trovata"); }
    let r=fromMeal(m);
    if($("#otr") && $("#otr").checked && !TR_STOP){ try{ r=await traduciOggettoRicetta(r,"en",true); }catch(e){ if(e instanceof QuotaErr){ TR_STOP=true; toast("Quota di traduzione esaurita per oggi: le altre ricette restano in inglese"); } } }
    user.ricette=user.ricette.filter(x=>x.id!==r.id); user.ricette.push(r); return r; };
  let current = []; TR_STOP=false;
  const show = meals=>{ current = meals||[]; const res=$("#or"); $("#oall").style.display = current.length>1 ? "" : "none"; if(!meals||!meals.length){ res.innerHTML=`<div class="empty" style="grid-column:1/-1">Nessun risultato.</div>`; return; }
    res.innerHTML = meals.map((m,i)=>`<div class="card"><div class="ph has-img"><img class="ok" src="${esc(m.strMealThumb)}/medium" onerror="this.src='${esc(m.strMealThumb)}'" alt=""></div><div class="card-b"><span class="cat">${esc(m.strArea||"")} · ${esc(m.strCategory||"")}</span><h3>${esc(m.strMeal)}</h3><div style="margin-top:auto"><button class="btn green sm" data-imp="${i}">➕ Importa</button></div></div></div>`).join("");
    const k=known(); res.querySelectorAll("[data-imp]").forEach(b=>{ const m=meals[+b.dataset.imp]; if(k.has(norm(m.strMeal))) b.outerHTML=`<span class="small-muted">✔ già presente</span>`; else b.onclick=async()=>{ b.disabled=true; b.textContent="…";
      try{ const r=await importMeal(m); if(saveUser()){ reload(); toast("Ricetta importata ✔"); b.outerHTML=`<a class="btn ghost sm" href="#/ricetta/${esc(r.id)}">Apri →</a>`; } }catch(e){ b.disabled=false; b.textContent="➕ Importa"; toast("Importazione non riuscita: controlla la connessione"); } }; }); };
  getJSON("https://www.themealdb.com/api/json/v1/1/list.php?a=list").then(j=>{ const a=(j&&j.meals||[]).map(x=>x.strArea).filter(x=>x&&x!=="Unknown").sort();
    $("#oarea").innerHTML = a.length ? a.map(x=>`<option value="${esc(x)}">${esc((AREA_IT[x]||[x])[0])}</option>`).join("") : `<option value="">Non disponibile</option>`; }).catch(()=>{ $("#oarea").innerHTML=`<option value="">Offline</option>`; });
  $("#oshow").onclick=()=>{ const a=$("#oarea").value; if(!a) return; $("#or").innerHTML="Caricamento…"; getJSON("https://www.themealdb.com/api/json/v1/1/filter.php?a="+encodeURIComponent(a)).then(j=>show(j&&j.meals)).catch(fail); };
  $("#oall").onclick=async()=>{ const k=known(); const todo=current.filter(m=>!k.has(norm(m.strMeal))); if(!todo.length){ toast("Sono già tutte nel ricettario"); return; }
    if(!confirm(`Importare ${todo.length} ricette? I testi sono in inglese e potrai tradurli con ✏️ Modifica.`)) return;
    const btn=$("#oall"); btn.disabled=true; let ok=0;
    for(const m of todo){ $("#oprog").textContent=`Importazione ${ok+1} di ${todo.length}…`; try{ await importMeal(m); ok++; }catch(e){} }
    saveUser(); reload(); btn.disabled=false; $("#oprog").textContent=""; toast(ok+" ricette importate ✔"); show(current); };
  const fail = ()=>{ $("#or").innerHTML=`<div class="empty" style="grid-column:1/-1"><div class="e">📡</div>Connessione non disponibile. Riprova quando sei online.</div>`; };
  $("#of").onsubmit=e=>{ e.preventDefault(); const v=$("#oq").value.trim(); if(!v) return; $("#or").innerHTML="Ricerca in corso…"; getJSON("https://www.themealdb.com/api/json/v1/1/search.php?s="+encodeURIComponent(v)).then(j=>show(j&&j.meals)).catch(fail); };
  $("#orand").onclick=()=>{ $("#or").innerHTML="Ricerca in corso…"; Promise.all([1,2,3,4].map(()=>getJSON("https://www.themealdb.com/api/json/v1/1/random.php"))).then(a=>show(a.map(j=>j&&j.meals&&j.meals[0]).filter(Boolean))).catch(fail); };
}
const AREA_IT = {Italian:["Italia","🇮🇹"],French:["Francia","🇫🇷"],Spanish:["Spagna","🇪🇸"],Japanese:["Giappone","🇯🇵"],Chinese:["Cina","🇨🇳"],Thai:["Thailandia","🇹🇭"],Indian:["India","🇮🇳"],Mexican:["Messico","🇲🇽"],American:["Stati Uniti","🇺🇸"],British:["Regno Unito","🇬🇧"],Greek:["Grecia","🇬🇷"],Moroccan:["Marocco","🇲🇦"],Vietnamese:["Vietnam","🇻🇳"],Turkish:["Turchia","🇹🇷"],Portuguese:["Portogallo","🇵🇹"],Irish:["Irlanda","🇮🇪"],Canadian:["Canada","🇨🇦"],Jamaican:["Giamaica","🇯🇲"],Russian:["Russia","🇷🇺"],Polish:["Polonia","🇵🇱"],Dutch:["Paesi Bassi","🇳🇱"],Croatian:["Croazia","🇭🇷"],Egyptian:["Egitto","🇪🇬"],Kenyan:["Kenya","🇰🇪"],Malaysian:["Malesia","🇲🇾"],Filipino:["Filippine","🇵🇭"],Tunisian:["Tunisia","🇹🇳"],Ukrainian:["Ucraina","🇺🇦"]};
const CAT_IT = {Dessert:"Dolci",Beef:"Secondi di carne",Chicken:"Secondi di carne",Lamb:"Secondi di carne",Pork:"Secondi di carne",Goat:"Secondi di carne",Seafood:"Secondi di pesce",Pasta:"Primi piatti",Vegetarian:"Piatti unici",Vegan:"Piatti unici",Side:"Contorni e verdure",Starter:"Antipasti e insalate",Breakfast:"Dolci",Miscellaneous:"Piatti unici"};
function fromMeal(m){
  const ingr=[]; for(let i=1;i<=20;i++){ const n=(m["strIngredient"+i]||"").trim(); if(n) ingr.push(((m["strMeasure"+i]||"").trim()+" "+n).trim()); }
  const passi=String(m.strInstructions||"").split(/\r?\n+/).map(s=>s.replace(/^(step\s*)?\d+[.):]?\s*/i,"").trim()).filter(s=>s.length>3);
  const a=AREA_IT[m.strArea]||[m.strArea||"Internazionale","🌍"];
  return {id:uniqueId("web-"+slug(m.strMeal)), nome:m.strMeal, paese:a[0], flag:a[1], cat:CAT_IT[m.strCategory]||"Piatti unici", diff:"Media", tempo:45, porz:4, emoji:"🍽️",
    en:m.strMeal, lingua:"en", img:m.strMealThumb, desc:`Ricetta internazionale importata da TheMealDB (${m.strArea||""}, ${m.strCategory||""}). Il testo originale è in inglese: usa ✏️ Modifica per tradurlo o personalizzarlo.`,
    ingr, passi: passi.length?passi:[m.strInstructions||""], note: m.strYoutube?("Video originale: "+m.strYoutube):""};
}
function infoAgg(box){ setTimeout(()=>{ const b=$("#chkprog"); if(b) b.onclick=async()=>{ b.disabled=true; const r=await controllaProgramma(true); $("#chkres").textContent=r; b.disabled=false; }; },0);
  box.innerHTML = `<div class="panel" style="margin-bottom:18px;text-align:center"><img src="icona.png" alt="" style="width:84px;height:84px;margin:0 auto 10px;border-radius:20px"><h3 style="margin-bottom:4px">Il Ricettario del Mondo</h3>
    <p style="margin:0;font-size:17px">Programma ideato e realizzato da <b>${AUTORE}</b></p>
    <p class="small-muted">Versione ${VERSIONE}${IS_ANDROID?` · app Android ${esc(window.AndroidApp.versione()||"")}${IS_PLAY?" (Google Play)":""}`:" · Windows"} · © ${new Date().getFullYear()} ${AUTORE}</p>
    <div class="btn-row" style="justify-content:center"><button class="btn ghost sm" id="chkprog">🔄 Controlla aggiornamenti del programma</button></div><p class="small-muted" id="chkres"></p></div>
    <div class="panel"><h3>ℹ️ Come aggiornare il ricettario</h3>
  <p><b>1. Dal programma</b> — Nella scheda «Nuova ricetta» aggiungi le tue ricette (anche con foto); su ogni ricetta il pulsante ✏️ Modifica permette di correggerla. Le modifiche restano salvate sul computer.</p>
  <p><b>Aggiornamento automatico</b> — Se sei connesso, a ogni avvio il programma scarica le novità pubblicate online (scheda «🔄 Aggiornamenti»).</p>
  <p><b>2. Con un pacchetto di aggiornamento</b> — In «Importa / Esporta» carica un file .json ricevuto o creato da un altro PC: le ricette nuove vengono aggiunte, quelle con lo stesso codice (id) vengono aggiornate.</p>
  <p><b>3. Modificando i file dati</b> — Nella cartella <b>app\\data</b> trovi i file di testo <i>ricette.js</i>, <i>alimenti.js</i>, <i>conservazione.js</i>, <i>patogeni.js</i> e <i>aggiornamenti.js</i>. Si aprono con il Blocco note: copia un blocco esistente, cambia i campi e salva. Al successivo avvio il contenuto appare nel programma.</p>
  <p><b>4. Foto</b> — Le foto vengono cercate automaticamente su Wikipedia/TheMealDB quando sei connesso e poi memorizzate. Per usare foto tue metti i file in <b>app\\img\\ricette</b> o <b>app\\img\\alimenti</b> e indica il percorso nel campo «img» (es. <i>img/ricette/carbonara.jpg</i>).</p>
  <p><b>5. Il programma stesso</b> — ${IS_PLAY?"L'app si aggiorna dal Google Play Store, come tutte le altre app del telefono.":IS_ANDROID?"Quando esce una nuova versione dell'app compare un avviso: tocca «Scarica» e apri il file per installarla sopra quella attuale.":"Quando esce una nuova versione compare un avviso: chiudi il programma e fai doppio clic su <b>Aggiorna programma.bat</b> nella sua cartella."}</p>
  <p class="small-muted">Versione programma ${VERSIONE} · dati ${esc((window.DB.aggiornamenti||{}).versione||"")} · ${D.ricette.length} ricette, ${D.alimenti.length} alimenti, ${D.conservazione.length} schede conservazione, ${D.patogeni.length} schede sicurezza.</p></div>`;
}

/* ---------------- Aggiornamenti del programma (Windows e Android) ---------------- */
function confrontaVer(a,b){ const x=String(a).split(".").map(Number), y=String(b).split(".").map(Number); for(let i=0;i<Math.max(x.length,y.length);i++){ const d=(x[i]||0)-(y[i]||0); if(d) return d; } return 0; }
function avvisoProgramma(testo, etichetta, azione){
  let b=$("#progbar"); if(b) b.remove(); b=document.createElement("div"); b.id="progbar"; b.className="offbar"; b.style.borderLeftColor="var(--brand)"; b.style.bottom="20px"; b.style.left="auto"; b.style.right="20px";
  b.innerHTML=`<button class="x" title="Chiudi">✕</button><b>🆕 Nuova versione disponibile</b><span>${testo}</span>${etichetta?`<div style="margin-top:10px"><button class="btn sm">${etichetta}</button></div>`:""}`;
  document.body.appendChild(b); b.querySelector(".x").onclick=()=>b.remove(); const bt=b.querySelector(".btn"); if(bt) bt.onclick=azione;
}
async function controllaProgramma(manuale){
  try{
    if(IS_PLAY){ return manuale ? "Gli aggiornamenti dell'app arrivano da Google Play. Le nuove ricette arrivano da sole con «🔄 Aggiornamenti»." : ""; }
    if(IS_ANDROID){
      let loc=0; try{ loc=(await (await fetch("versione-apk.json",{cache:"no-store"})).json()).build||0; }catch(e){}
      const j = await getJSON("https://api.github.com/repos/"+REPO+"/releases/latest"); if(!j) return "Nessuna versione pubblicata.";
      const rem = parseInt(String(j.tag_name||"").replace(/\D/g,""))||0; const apk=(j.assets||[]).find(a=>/\.apk$/i.test(a.name));
      if(rem>loc && apk){ avvisoProgramma(`È disponibile la versione 1.${rem} dell'app (installata: 1.${loc}).`, "⬇️ Scarica", ()=>window.AndroidApp.apriLink(apk.browser_download_url)); return "Nuova versione 1."+rem+" disponibile."; }
      return "L'app è aggiornata (versione 1."+loc+").";
    } else {
      const j = await getJSON("https://raw.githubusercontent.com/"+REPO+"/main/versione.json?t="+Date.now()); if(!j||!j.versione) return "Informazione non disponibile.";
      if(confrontaVer(j.versione, VERSIONE)>0){ avvisoProgramma(`È disponibile la versione ${esc(j.versione)} (installata: ${VERSIONE}).${j.note?" "+esc(j.note):""} Chiudi il programma e fai doppio clic su «Aggiorna programma.bat» nella sua cartella.`); return "Nuova versione "+j.versione+" disponibile."; }
      return "Il programma è aggiornato (versione "+VERSIONE+").";
    }
  }catch(e){ return "Controllo non riuscito: verifica la connessione."; }
}
setTimeout(()=>controllaProgramma(false), 9000);

/* ---------------- Tema chiaro / scuro ---------------- */
const TEMI = {auto:["🌗","Tema automatico (come Windows)"], dark:["🌙","Tema scuro"], light:["☀️","Tema chiaro"]};
let tema = (()=>{ try{ return localStorage.getItem("rm_tema")||"auto"; }catch(e){ return "auto"; } })();
const mqDark = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
function applicaTema(){ const scuro = tema==="dark" || (tema==="auto" && mqDark && mqDark.matches); document.documentElement.setAttribute("data-theme", scuro?"dark":"light");
  const b=$("#tema"); if(b){ b.textContent=TEMI[tema][0]; b.title=TEMI[tema][1]+" — clic per cambiare"; } }
$("#tema").onclick=()=>{ tema = tema==="auto"?"dark":tema==="dark"?"light":"auto"; try{ localStorage.setItem("rm_tema",tema); }catch(e){} applicaTema(); toast(TEMI[tema][1]); };
if(mqDark){ const f=()=>{ if(tema==="auto") applicaTema(); }; mqDark.addEventListener ? mqDark.addEventListener("change",f) : mqDark.addListener(f); }
applicaTema();

/* ---------------- Avvio ---------------- */
reload();
function setVer(){ $("#ver").textContent = "Versione "+VERSIONE+" · "+D.ricette.length+" ricette"+(remote?" · aggiornamento "+remote.versione:""); }
setVer();
route();
if(offSt.auto) setTimeout(()=>scaricaTutto(false), updCfg.auto?6000:2500);
if(updCfg.auto) setTimeout(async ()=>{ const r = await checkUpdates(false); setVer();
  if(r.nuovo){ toast("🆕 Ricettario aggiornato"+(r.nuove?": "+r.nuove+" nuove ricette":"")); const h=location.hash; if(!/gestisci\/modifica|gestisci$/.test(h)) route(); } }, 1200);
})();
