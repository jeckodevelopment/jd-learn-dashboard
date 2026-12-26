"use strict";
/* Public read-only release dashboard. No GitHub credentials or writes. */
const DATA_ROOT="https://raw.githubusercontent.com/jeckodevelopment/jd-learn-dashboard/main/data/";
const SOURCE="https://github.com/jeckodevelopment/jd_learn";
const model={release:localStorage.getItem("jdlearn-release-track")==="1.1.x"?"1.1.x":"1.0.x",nextSnapshot:null,nextStatus:null,maintenance:null,maintenanceStatus:null,page:"home",snapshot:null,history:null,requirements:[],query:"",filter:"all",area:"all",priority:"all",theme:localStorage.getItem("jdlearn-prototype-theme")||"light",loading:false,origin:""};
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const short=s=>String(s||"").trim().replace(/\s+/g," ").slice(0,180);
const idLink=r=>model.snapshot?.links?.matrix||SOURCE+"/blob/v1.0.0/docs/REQUIREMENTS_STATUS.csv";
const areaInfo={
 CAT:["Catalogo formativo","Ricerca, filtri e schede di corsi e percorsi.","Esperienza dello studente"],
 AUT:["Creazione e pubblicazione corsi","Editor, programmi, versioni e pubblicazione.","Gestione didattica"],
 LES:["Gestione lezioni","Contenuti, disponibilità e regole di completamento.","Gestione didattica"],
 VID:["Riproduzione video","Player, controlli e tracciamento della visione.","Esperienza dello studente"],
 ISC:["Iscrizioni","Ammissione, sospensione e gestione degli iscritti.","Esperienza dello studente"],
 STU:["Area dello studente","Aula, area personale e ripresa dei corsi.","Esperienza dello studente"],
 PRO:["Progressi e completamenti","Avanzamento, frequenza e completamento delle attività.","Esperienza dello studente"],
 QUI:["Quiz e valutazioni","Banca domande e verifiche del percorso formativo.","Gestione didattica"],
 ATT:["Attestazioni avanzate","Funzioni di attestazione oltre il perimetro essenziale.","Comunicazioni e attestati"],
 REP:["Report e riepiloghi","Elenchi degli iscritti e dati di consultazione.","Gestione didattica"],
 NOT:["Notifiche didattiche","Avvisi legati agli eventi e alle scadenze dei corsi.","Comunicazioni e attestati"],
 SIC:["Sicurezza di base","Protezione degli accessi, dei contenuti e degli allegati.","Qualità e sicurezza"],
 PRI:["Protezione della privacy","Consenso, conservazione dei dati e diritti degli utenti.","Qualità e sicurezza"],
 ACC:["Accessibilità","Tastiera, leggibilità, contrasto e compatibilità assistiva.","Qualità e sicurezza"],
 JOO:["Integrazione con Joomla","Installazione, aggiornamenti e funzionalità native.","Integrazioni e architettura"],
 CORE:["Funzioni native di Joomla","Categorie, utenti, ACL, lingua e servizi di piattaforma.","Integrazioni e architettura"],
 UI:["Personalizzazione dell'interfaccia","CSS, override, componenti riutilizzabili e identificativi.","Esperienza dello studente"],
 PERF:["Prestazioni e scalabilità","Tempi di risposta, carico e capacità del sistema.","Qualità e sicurezza"],
 ACL:["Permessi e autorizzazioni","Controlli di accesso e privilegi per ruolo e oggetto.","Qualità e sicurezza"],
 STA:["Scadenze e finestre temporali","Date, fusi orari, disponibilità e condizioni temporali.","Gestione didattica"],
 SCR:["Interfacce e navigazione","Schermate, percorsi utente e comportamento del frontend.","Esperienza dello studente"],
 LIFE:["Regole di conservazione","Dipendenze, archiviazione e protezione dei dati storici.","Gestione didattica"],
 CFG:["Configurazione del sistema","Opzioni, precedenze e regole di configurazione.","Integrazioni e architettura"],
 EDGE:["Regole e casi particolari","Accessi, prerequisiti, disponibilità e situazioni eccezionali.","Gestione didattica"],
 DAT:["Validazione dei dati","Controlli sui contenuti e coerenza delle informazioni.","Integrazioni e architettura"],
 REL:["Preparazione al rilascio","Criteri di accettazione e verifiche per la versione stabile.","Preparazione al rilascio"],
 PVD:["Provider video","Plugin di riproduzione e integrazione dei servizi video.","Integrazioni e architettura"],
 MAT:["Materiali didattici","Allegati dei corsi e delle lezioni e accesso controllato.","Gestione didattica"],
 HTTP:["Comunicazione frontend-server","Endpoint, richieste, risposte e controlli di accesso.","Integrazioni e architettura"],
 SECDEV:["Sviluppo sicuro","Architettura del codice e difese contro le vulnerabilità.","Qualità e sicurezza"],
 PBASE:["Plugin video inclusi","Distribuzione e configurazione dei provider supportati.","Integrazioni e architettura"],
 CERT:["Attestati PDF","Emissione, generazione, download e conservazione.","Comunicazioni e attestati"],
 MAIL:["Email e comunicazioni","Modelli, messaggi e gestione della coda di invio.","Comunicazioni e attestati"],
 DOC:["Documentazione e manuali","Guide di installazione, amministrazione e utilizzo.","Preparazione al rilascio"],
 SEC:["Verifiche di sicurezza","Audit delle vulnerabilità, protezione dei dati e hardening.","Qualità e sicurezza"],
 LCM:["Gestione del ciclo di vita","Archiviazione, cestinazione, ripristino e storico.","Gestione didattica"]
};
const areaNames=Object.fromEntries(Object.entries(areaInfo).map(([k,v])=>[k,v[0]]));
const areaGroups=["Gestione didattica","Esperienza dello studente","Comunicazioni e attestati","Integrazioni e architettura","Qualità e sicurezza","Preparazione al rilascio"];
const macroNames={courses:"Corsi e lezioni",catalogue:"Catalogo e frontend",learning_progress:"Progressi",video_materials:"Video e materiali",enrollment:"Iscrizioni",joomla_integrations:"Joomla e integrazioni",release_preparation:"Preparazione release",email_notifications:"Email e notifiche",certificates:"Attestati"};
const labels={home:"Control Center",features:"Funzionalità",development:"Sviluppo",testing:"Collaudi Joomla",release:"Release readiness"};
const stateValue=r=>(r.state||"").toLowerCase();
const completed=r=>stateValue(r)==="completata";
const accepted=r=>/^(accettata|superata|completata|verificata)$/i.test(r.manual||"");
const inScope=r=>r.scope==="1.0.0"||r.scope==="Misto";
const manualPending=r=>inScope(r)&&!accepted(r);
const qaCasesFor=id=>(model.snapshot?.manualQa?.cases||[]).filter(c=>(c.requirement_ids||[]).includes(id));
const qaResultLabels={passed:"Superato",failed:"Non superato",blocked:"Bloccato",not_run:"Non eseguito"};
const qaCaseHtml=c=>'<div class="qa-case"><div class="qa-case-head"><strong>'+esc(c.title||c.id)+'</strong>'+chip(qaResultLabels[c.result]||c.result,c.result==="passed"?"ok":"")+'</div><p class="desc">'+esc(c.scope==="partial"?"Verifica parziale":"Verifica completa")+' · '+esc(c.tested_at)+' · Build '+esc(c.build?.version||"non identificata")+'</p><p class="desc">'+esc(c.evidence_note||"")+'</p><div class="qa-case-links">'+(c.build?.artifact_url?href(c.build.artifact_url,"Artefatto ↗"):"")+(c.evidence_url?href(c.evidence_url,"Evidenza ↗"):"")+'</div></div>';

const incomplete=r=>inScope(r)&&!completed(r);
const nFormat=n=>Number(n||0).toLocaleString("it-IT");
const href=(u,title,cls="")=>'<a class="'+cls+'" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a>';
const chip=(v,cls="")=>'<span class="chip '+cls+'">'+esc(v)+'</span>';
const pct=x=>Number.isFinite(Number(x))?Number(x).toLocaleString("it-IT",{maximumFractionDigits:2})+"%":"—";
const formatDate=x=>x?new Date(x).toLocaleString("it-IT",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Non disponibile";
const excerpt=(s,len=150)=>{s=short(s);return esc(s.length>len?s.slice(0,len-1)+"…":s)};
function saveTheme(){document.documentElement.dataset.theme=model.theme;localStorage.setItem("jdlearn-prototype-theme",model.theme)}
saveTheme();
async function fetchJson(name){
  const u=DATA_ROOT+name+"?nocache="+Date.now();
  let r=await fetch(u,{cache:"no-store"});
  if(!r.ok)throw new Error("GitHub HTTP "+r.status);
  return r.json();
}
async function loadLegacy(){
  model.loading=true;$("sync-indicator").textContent="Sincronizzazione…";
  try{
    const [s,rows,history]=await Promise.all([fetchJson("snapshot.json"),fetchJson("requirements.json"),fetchJson("history.json").catch(()=>null)]);
    if(s.schema!==2||!s.generatedAt||!Array.isArray(rows)||!Array.isArray(s.prs)||!Array.isArray(s.issues)||rows.length!==s.counts.requirements)throw Error("Dataset incoerente");
    if(new Date(s.generatedAt).getTime()<=0||!Number.isFinite(new Date(s.generatedAt).getTime()))throw Error("Timestamp non valido");
    model.snapshot=s;model.requirements=rows;model.history=history&&history.schema===1&&Array.isArray(history.events)?history:null;model.origin="GitHub";
    const age=(Date.now()-new Date(s.generatedAt).getTime())/60000;
    const stale=age>90;
    if(model.release!=="1.0.x")return;
    $("sync-indicator").textContent=(stale?"⚠ Dati non aggiornati · ":"● Sincronizzato · ")+formatDate(s.generatedAt);
    $("side-sync").textContent=stale?"Dati non aggiornati":"Dati sincronizzati";
    render();
  }catch(error){
    if(model.release!=="1.0.x")return;
    if(!model.snapshot){
      $("main").innerHTML='<div class="notice">Impossibile caricare i dati verificati: '+esc(error.message)+'. Nessuna informazione viene simulata. '+href(DATA_ROOT+"snapshot.json","Apri sorgente")+'</div>';
    }
    $("sync-indicator").textContent="⚠ Errore sincronizzazione";
    $("side-sync").textContent="Aggiornamento non riuscito";
  }finally{model.loading=false}
}
function pageHeader(title,subtitle,aside=""){
return '<div class="page-head"><div><div class="eyebrow">JD LEARN · '+esc(model.release==="1.1.x"?"VERSIONE 1.1.0":"VERSIONE 1.0.0")+'</div><h1>'+esc(title)+'</h1><p class="subtitle">'+esc(subtitle)+'</p></div>'+aside+'</div>';
}
function stat(value,label){return '<div class="card stat"><div class="number">'+esc(value)+'</div><div class="name">'+esc(label)+'</div></div>'}
function section(title,aside=""){return '<div class="section-title"><h2>'+esc(title)+'</h2><span class="aside">'+esc(aside)+'</span></div>'}
function task(title,description,tag,kind,actionId=null,n=1){
return '<article class="task"><div class="rank">'+esc(String(n).padStart(2,"0"))+'</div><div><h3>'+esc(title)+'</h3><p>'+excerpt(description,210)+'</p></div><div class="meta">'+chip(tag,kind)+(actionId?'<button data-detail="'+esc(actionId)+'">Dettaglio →</button>':'')+'</div></article>';
}
function requirementsByAction(){
 const issues=[...(model.snapshot.issues||[])].filter(i=>i.priority==="P0"||i.priority==="P1").sort((a,b)=>a.priority.localeCompare(b.priority)||(b.updated||"").localeCompare(a.updated||""));
 const open=[...(model.snapshot.prs||[])].filter(p=>p.status==="open"&&p.milestone==="1.0.0");
 const missing=model.requirements.filter(incomplete);
 const pending=model.requirements.filter(r=>completed(r)&&manualPending(r));
 const noRuntime=/^(nessuna lacuna runtime|nessun residuo implementativo|nessuna attivit[aà] implementativa|solo collaudo|resta solo.*collaud)/i;
 const development=missing.filter(r=>r.todo&&r.todo.trim()&&!noRuntime.test(r.todo.trim()));
 // "Misto" includes phase-2: keep behind requirements explicitly marked for 1.0.0.
 development.sort((a,b)=>(a.scope==="1.0.0"?0:1)-(b.scope==="1.0.0"?0:1)||
   (stateValue(a)==="non iniziata"?0:1)-(stateValue(b)==="non iniziata"?0:1)||a.id.localeCompare(b.id));
 const out=[];
 for(const i of issues)out.push({title:"Issue #"+i.number+" · "+i.title,desc:"Intervento prioritario "+i.priority+" segnalato nel repository JD Learn.",tag:i.priority,kind:i.priority.toLowerCase(),url:i.url,reason:"Problema aperto"});
 for(const p of open.slice(0,4))out.push({title:"PR #"+p.number+" · "+p.title,desc:"Attività di sviluppo già in corso, da seguire fino all’integrazione.",tag:"In corso",kind:"current",url:p.url,reason:"Pull request aperta"});
 for(const r of development)out.push({title:(areaNames[r.area]||r.area)+" · "+r.id,desc:short(r.todo),tag:r.scope==="1.0.0"?"1.0.0":"Misto",kind:"current",id:r.id,reason:r.scope==="1.0.0"?"Requisito obbligatorio incompleto":"Verificare quota 1.0.0"});
 return {out,issues,open,missing,pending,development};
}
function evolutionRows(limit=8){
 const h=model.history;
 if(!h)return '<div class="empty">Cronologia non ancora disponibile. La dashboard mostrerà i cambiamenti dopo l’avvio del registro.</div>';
 const rows=(h.events||[]).slice(0,limit);
 if(!rows.length)return '<div class="empty">Nessun cambiamento osservato dalla prima rilevazione del '+esc(formatDate(h.baselineAt))+'.</div>';
 return rows.map(e=>{
  let title="",detail="",link="";
  if(e.type==="requirement_changed"){
   title=(areaNames[(e.id||"").split("-")[0]]||"Requisito")+" · "+e.id;
   detail="Implementazione: "+e.from+" → "+e.to;
  }else if(e.type==="requirement_added"){
   title="Nuovo requisito · "+e.id;detail="Stato iniziale: "+e.to;
  }else if(e.type==="estimate_changed"){
   title="Stima di implementazione aggiornata";
   detail=pct(e.from)+" → "+pct(e.to)+(e.asOf?" · valutazione al "+e.asOf:"");
  }else if(e.type==="pr_merged"){
   title="PR #"+e.number+" integrata";detail=e.title;link=e.url;
  }else return "";
  return '<article class="evolution-row"><div class="evolution-main"><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div><div class="evolution-side">'+esc(formatDate(e.at))+(link?href(link,"PR ↗"):'')+'</div></article>';
 }).join("");
}
function home(){
const s=model.snapshot,action=requirementsByAction(),progress=Number(s.developmentProgress??s.progress);
const developmentBar=Number.isFinite(progress)?Math.max(0,Math.min(100,progress)):0;
const manualProgress=Number(s.manualAcceptanceProgress);
const manualBar=Number.isFinite(manualProgress)?Math.max(0,Math.min(100,manualProgress)):0;
const manualSummary=s.manualAcceptance||{};
const recent=[...s.prs].filter(p=>p.status==="merged").sort((a,b)=>(b.mergedAt||"").localeCompare(a.mergedAt||"")).slice(0,4);
const next=action.out.slice(0,5);
const completedReq=model.requirements.filter(r=>inScope(r)&&completed(r)).length;
const partialReq=model.requirements.filter(r=>inScope(r)&&stateValue(r)==="parziale").length;
const notStarted=model.requirements.filter(r=>inScope(r)&&stateValue(r)==="non iniziata").length;

return pageHeader("Control Center","Prossime decisioni, avanzamento documentato e verifiche residue per il rilascio stabile.")+
'<div class="release-grid progress-pair"><div class="card progress-card"><div><h2>Avanzamento dello sviluppo</h2><p>Minimo confermato dalle evidenze funzionali documentate.</p></div><div class="value">'+esc(pct(progress))+'</div><div class="meter"><span style="width:'+developmentBar+'%"></span></div><p class="secondary">Criteri non verificabili o non valutati non aumentano questa percentuale. '+href(s.links.evidence||s.links.matrix,"Apri evidenze ↗")+'</p></div><div class="card progress-card"><div><h2>Copertura dei collaudi manuali</h2><p>Requisiti con almeno un esito registrato · Joomla</p></div><div class="value">'+esc(pct(manualProgress))+'</div><div class="meter"><span style="width:'+manualBar+'%"></span></div><p class="secondary">'+nFormat(manualSummary.requirements_with_recorded_result||0)+' con esito · '+nFormat(manualSummary.requirements_not_run||0)+' non eseguiti · '+nFormat(manualSummary.requirements_passed||0)+' accettati. La CI non contribuisce.</p></div></div>'+
'<div class="stats">'+stat(completedReq,"Requisiti completati · 1.0.0/misto")+stat(partialReq,"Requisiti parziali")+stat(notStarted,"Non iniziati")+stat(action.development.length,"Residui implementativi identificati")+'</div>'+
section("Prossime azioni di sviluppo","P0/P1 → PR aperte → requisiti 1.0.0 → requisiti misti")+
'<div class="tasks">'+(next.length?next.map((a,i)=>a.url?'<article class="task"><div class="rank">'+String(i+1).padStart(2,"0")+'</div><div><h3>'+href(a.url,a.title)+'</h3><p>'+esc(a.desc)+'</p></div><div class="meta">'+chip(a.tag,a.kind)+'</div></article>':task(a.title,a.desc,a.tag,a.kind,a.id,i+1)).join(""):'<div class="card empty">Nessuna azione ricavabile dalle evidenze disponibili.</div>')+'</div>'+
'<p class="note" style="margin-top:9px">Le attività sono selezionate dalle fonti GitHub e dai residui dichiarati nella matrice. Le verifiche Joomla sono intenzionalmente escluse dalle prossime azioni di sviluppo.</p>'+
'<div class="notice">Le percentuali sono calcolate separatamente dalle evidenze ufficiali: sviluppo funzionale e collaudo manuale, che può essere completato anche in seguito. '+href(s.links.qaGuide||s.links.qaRegistry,"Come registrare i collaudi ↗")+'</div>'+
section("Cosa è cambiato","Differenze osservate fra sincronizzazioni")+
'<div class="card evolution-list">'+evolutionRows(5)+'</div>'+
section("Ultime PR integrate","Storico delle modifiche al codice")+

'<div class="twocol"><div class="card package-card">'+(recent.length?recent.map(p=>'<div class="timeline-item"><div><strong>'+href(p.url,"#"+p.number+" · "+p.title)+'</strong></div><span>'+esc(p.mergedAt?.slice(0,10)||"")+'</span></div>').join(""):'<p class="note">Nessuna PR integrata recente.</p>')+'</div>'+
'<aside class="card package-card"><div class="eyebrow">PACCHETTO INSTALLABILE</div><strong>'+esc(s.package?.name||"Non disponibile")+'</strong><p>Artefatto GitHub Actions: estrarre lo ZIP Joomla interno.</p><p style="margin:12px 0">'+esc(formatDate(s.package?.createdAt))+'</p>'+(s.package?.url?href(s.package.url,"Apri artefatto ↗","outline-link"):"")+
'<div style="margin-top:25px" class="eyebrow">DOCUMENTI</div><p style="margin:10px 0">'+href(s.links.plan,"Piano operativo 1.0.0 ↗")+'</p>'+href(s.links.matrix,"Matrice requisiti ↗")+'</aside></div>';
}
function toolbar({placeholder="Cerca codice o descrizione…",filters=[],count=null}={}){
return '<div class="toolbar"><input id="search" type="search" placeholder="'+esc(placeholder)+'" value="'+esc(model.query)+'" aria-label="Ricerca elementi"><select id="filter" aria-label="Filtra stato">'+filters.map(o=>'<option value="'+esc(o[0])+'" '+(model.filter===o[0]?"selected":"")+'>'+esc(o[1])+'</option>').join("")+'</select>'+(count===null?"":'<span class="counter">'+nFormat(count)+' elementi</span>')+'</div>';
}
function rowRequirement(r){
 return '<article class="data-row"><div><div class="id">'+esc(r.id)+' · '+esc(areaNames[r.area]||r.area)+'</div><strong>'+excerpt(r.criteria||"Descrizione non disponibile",170)+'</strong><p class="desc">Implementazione: '+esc(r.state)+' · Accettazione Joomla: '+esc(r.manual)+'</p></div><div class="row-meta">'+chip(r.scope)+chip(r.state,completed(r)?"ok":"")+ '<button data-detail="'+esc(r.id)+'">Apri →</button></div></article>';
}
function featureAreas(){
 const groups={};
 model.requirements.filter(r=>model.filter==="phase2"?r.scope==="Fase 2":inScope(r)).forEach(r=>{
  const key=r.area||"Altro";(groups[key]??=[]).push(r);
 });
 return Object.entries(groups).sort((a,b)=>(areaGroups.indexOf((areaInfo[a[0]]||[])[2])-areaGroups.indexOf((areaInfo[b[0]]||[])[2])) || a[0].localeCompare(b[0]));
}
function features(){
 const options=[["all","Perimetro 1.0.0"],["incomplete","Da completare"],["manual","Da collaudare"],["completed","Implementati"],["phase2","Solo fase 2"]];
 const rows=model.requirements.filter(r=>{
  if(model.filter==="phase2" ? r.scope!=="Fase 2" : !inScope(r))return false;
  if(model.area!=="all"&&r.area!==model.area)return false;
  if(model.filter==="incomplete"&&!incomplete(r))return false;
  if(model.filter==="manual"&&!manualPending(r))return false;
  if(model.filter==="completed"&&!completed(r))return false;
  return (r.id+" "+(areaNames[r.area]||"")+" "+r.criteria+" "+r.todo+" "+r.state).toLowerCase().includes(model.query.toLowerCase());
 });
 const areas=featureAreas();
 const macroareas=(model.snapshot?.macroareas||[]);
 const macroCards=model.filter!=="phase2"&&model.area==="all"&&macroareas.length===9
  ? '<section class="area-section"><div class="section-title"><h2>Avanzamento comprovato per macroarea</h2><span class="aside">9 macroaree · 214 requisiti</span></div><p class="secondary">Percentuali basate sulle evidenze dei criteri della matrice ufficiale. Il collaudo manuale resta separato.</p><div class="areas">'+macroareas.map(a=>'<div class="card area-card"><div class="area-card-head"><h3>'+esc(a.label)+'</h3><span class="area-code">'+a.requirements+' requisiti</span></div><div class="area-progress"><strong>'+pct(a.development_evidence_floor_percent)+'</strong><span>Peso '+pct(a.weight_percent)+'</span></div><div class="meter"><span style="width:'+a.development_evidence_floor_percent+'%"></span></div><p class="secondary">Collaudi avviati: '+pct(a.manual_acceptance_coverage_percent)+'</p></div>').join('')+'</div></section>'
  : '';
 const cardsByGroup=areaGroups.map(groupName=>{
  const included=areas.filter(([key])=>(areaInfo[key]||[])[2]===groupName);
  if(!included.length)return "";
  const cards=included.map(([key,group])=>{
   const done=group.filter(completed).length;
   const percent=group.length?100*done/group.length:0;
   const info=areaInfo[key]||[key,"Requisiti del progetto.",groupName];
   return '<button class="card area-card" data-area="'+esc(key)+'"><div class="area-card-head"><h3>'+esc(info[0])+'</h3><span class="area-code">'+esc(key)+'</span></div>'+
    '<p class="area-description">'+esc(info[1])+'</p><div class="area-progress"><strong>'+pct(percent)+'</strong><span>'+done+' / '+group.length+' requisiti</span></div>'+
    '<div class="meter"><span style="width:'+percent+'%"></span></div>'+
    '<div class="area-statuses"><span>'+done+' completi</span><span>'+group.filter(r=>stateValue(r)==="parziale").length+' parziali</span><span>'+group.filter(r=>stateValue(r)==="non iniziata").length+' da iniziare</span></div></button>';
  }).join("");
  return '<section class="area-section"><div class="section-title"><h2>'+esc(groupName)+'</h2><span class="aside">'+included.length+' aree</span></div><div class="areas">'+cards+'</div></section>';
 }).join("");
 const unknown=areas.filter(([key])=>!areaInfo[key]);
 const fallback=unknown.length?'<div class="section-title"><h2>Altre aree</h2></div><div class="areas">'+unknown.map(([key,group])=>'<button class="card area-card" data-area="'+esc(key)+'"><h3>'+esc(key)+'</h3><p class="area-description">Area da classificare</p><strong>'+pct(100*group.filter(completed).length/group.length)+'</strong></button>').join("")+'</div>':"";
 const areaOptions='<div class="toolbar"><select id="area" aria-label="Seleziona area funzionale"><option value="all">Tutte le aree</option>'+areas.map(([k])=>'<option value="'+esc(k)+'" '+(model.area===k?"selected":"")+'>'+esc(areaNames[k]||k)+'</option>').join("")+'</select></div>';
 return pageHeader("Funzionalità","Aree descritte in linguaggio chiaro, con avanzamento e requisiti di dettaglio. Le sigle sono solo riferimenti tecnici.")+
 '<div class="notice">Le percentuali delle schede di dettaglio sottostanti indicano la quota di requisiti interamente implementati per prefisso. Non equivalgono alla stima ponderata di avanzamento del progetto. I requisiti misti possono includere anche lavorazioni di fase 2.</div>'+
 macroCards+cardsByGroup+fallback+
 section("Matrice requisiti","Implementazione e collaudo Joomla distinti")+areaOptions+toolbar({filters:options,count:rows.length})+
 '<div class="card data-list">'+(rows.length?rows.slice(0,120).map(rowRequirement).join(""):'<div class="empty">Nessun requisito trovato.</div>')+'</div>'+
 (rows.length>120?'<p class="note" style="margin-top:12px">Mostrati i primi 120 risultati: restringi la ricerca.</p>':"");
}
function development(){
 const s=model.snapshot,prs=s.prs||[],issues=s.issues||[];
 const opts=[["all","Tutte le attività"],["pr-open","PR aperte"],["pr-merged","PR integrate"],["issues","Issue aperte"]];
 const q=model.query.toLowerCase();
 const entries=[];
 if(["all","pr-open","pr-merged"].includes(model.filter))for(const p of prs){
   if(model.filter==="pr-open"&&p.status!=="open"||model.filter==="pr-merged"&&p.status!=="merged")continue;
   if(!("#"+p.number+" "+p.title).toLowerCase().includes(q))continue;
   entries.push({date:p.updated,html:'<div><div class="id">PR #'+p.number+'</div><strong>'+href(p.url,p.title)+'</strong><p class="desc">Milestone: '+esc(p.milestone||"Non assegnata")+'</p></div><div class="row-meta">'+chip(p.status==="merged"?"Integrata":p.status==="open"?"Aperta":"Chiusa",p.status==="merged"?"ok":"")+'</div>'});
 }
 if(["all","issues"].includes(model.filter))for(const i of issues){
   if(!("#"+i.number+" "+i.title).toLowerCase().includes(q))continue;
   entries.push({date:i.updated,html:'<div><div class="id">ISSUE #'+i.number+'</div><strong>'+href(i.url,i.title)+'</strong><p class="desc">Milestone: '+esc(i.milestone||"Non assegnata")+'</p></div><div class="row-meta">'+chip(i.priority,i.priority.toLowerCase())+'</div>'});
 }
 entries.sort((a,b)=>(b.date||"").localeCompare(a.date||""));
 return pageHeader("Sviluppo","PR, issue e cronologia dei cambiamenti osservati nelle sincronizzazioni.")+
 '<div class="stats">'+stat(s.counts.prOpen,"PR aperte")+stat(nFormat(prs.filter(p=>p.status==="merged").length),"PR integrate · finestra recente")+stat(issues.length,"Issue aperte")+stat(s.counts.p0+s.counts.p1,"Criticità P0 / P1")+'</div>'+
 '<div class="notice">I test automatici sono un requisito obbligatorio per l’integrazione delle PR, perciò non vengono usati come indicatore di avanzamento o come scheda di collaudo.</div>'+
 section("Evoluzione osservata","Stati dei requisiti, nuove PR integrate e variazioni della stima")+
 '<div class="card evolution-list">'+evolutionRows(30)+'</div>'+
 section("Attività GitHub","PR e issue recenti")+
 toolbar({placeholder:"Cerca una PR o issue…",filters:opts,count:entries.length})+
 '<div class="card data-list">'+(entries.length?entries.slice(0,100).map(e=>'<article class="data-row">'+e.html+'</article>').join(""):'<div class="empty">Nessuna attività corrispondente ai filtri.</div>')+'</div>';
}
function testing(){
 const scope=model.requirements.filter(inScope);
 const tracked=new Set((model.snapshot.manualQa?.cases||[]).flatMap(c=>c.requirement_ids||[]));
 const statusCount=k=>scope.filter(r=>(r.manual||"").trim().toLowerCase()===k).length;
 const approved=scope.filter(accepted),pending=scope.filter(manualPending);
 const notRun=statusCount("non eseguita"),partial=statusCount("parziale");
 const failed=scope.filter(r=>/non superat|fallit|respint|bloccato/i.test(r.manual||""));
 const options=[["all","Da collaudare"],["notrun","Non eseguiti"],["partial","Parziali"],["failed","Non superati"],["accepted","Accettati"],["evidence","Con evidenza versionata"],["noevidence","Senza evidenza versionata"]];
 let rows=model.filter==="accepted"?approved:model.filter==="notrun"?pending.filter(r=>(r.manual||"").trim().toLowerCase()==="non eseguita"):model.filter==="partial"?pending.filter(r=>(r.manual||"").trim().toLowerCase()==="parziale"):model.filter==="failed"?failed:model.filter==="evidence"?scope.filter(r=>tracked.has(r.id)):model.filter==="noevidence"?scope.filter(r=>!tracked.has(r.id)):pending;
 rows=rows.filter(r=>(r.id+" "+r.criteria+" "+r.tests+" "+r.manual).toLowerCase().includes(model.query.toLowerCase()));
 const source=model.snapshot.links.testbook||SOURCE+"/blob/main/docs/QA_TESTBOOK.md";
 return pageHeader("Collaudi Joomla","Accettazione funzionale manuale, distinta dal merge della PR e dall’esito della CI.")+
 '<div class="release-grid progress-pair"><div class="card progress-card"><div><h2>Copertura collaudo manuale</h2><p>Requisiti con un esito almeno parziale</p></div><div class="value">'+esc(pct(model.snapshot.manualAcceptanceProgress))+'</div><div class="meter"><span style="width:'+Math.max(0,Math.min(100,Number(model.snapshot.manualAcceptanceProgress)||0))+'%"></span></div><p class="secondary">Esiti completi e parziali registrati nella matrice; nessun esito CI viene contato.</p></div><div class="card progress-card"><div><h2>Sviluppo funzionale</h2><p>Misura separata dai collaudi</p></div><div class="value">'+esc(pct(model.snapshot.developmentProgress??model.snapshot.progress))+'</div><div class="meter"><span style="width:'+Math.max(0,Math.min(100,Number(model.snapshot.developmentProgress??model.snapshot.progress)||0))+'%"></span></div><p class="secondary">Minimo confermato dalle evidenze funzionali.</p></div></div>'+'<div class="stats">'+stat(pending.length,"Accettazioni pendenti")+stat(notRun,"Non eseguite")+stat(partial,"Parziali")+stat(approved.length,"Accettate")+'</div>'+
 '<div class="notice">Fonte: matrice requisiti · '+href(model.snapshot.links.matrix,"Stati di accettazione ↗")+' · '+href(source,"Piano e prove di collaudo ↗")+'. Le build sono visualizzate solo per gli scenari con evidenza strutturata; per gli altri non attribuiamo versioni. Registro versionato: '+href(model.snapshot.links.qaRegistry||source,"Evidenze con build ↗")+'. Un caso parziale superato non certifica il requisito. Nessuna modifica ai collaudi dalla dashboard.</div>'+
 toolbar({placeholder:"Cerca verifiche Joomla…",filters:options,count:rows.length})+
 '<div class="card data-list">'+(rows.length?rows.slice(0,120).map(r=>'<article class="data-row"><div><div class="id">'+esc(r.id)+' · '+esc(areaNames[r.area]||r.area)+'</div><strong>'+excerpt(r.tests||r.criteria,220)+'</strong><p class="desc">Implementazione: '+esc(r.state)+' · Accettazione: '+esc(r.manual)+'</p><p class="desc">'+(qaCasesFor(r.id).length?qaCasesFor(r.id).map(c=>'Verifica '+esc(c.scope==='partial'?'parziale':'completa')+' · '+esc(c.build?.version||'build non nota')+' · '+esc(c.tested_at)).join(' | '):'Nessuna evidenza versionata registrata')+'</p></div><div class="row-meta">'+chip(r.manual,accepted(r)?"ok":"")+'<button data-detail="'+esc(r.id)+'">Apri →</button></div></article>').join(""):'<div class="empty">Nessuna verifica corrispondente.</div>')+'</div>';
}
function release(){
 const s=model.snapshot, readiness=s.releaseReadiness||{};
 const core=model.requirements.filter(r=>r.scope==="1.0.0"),mixed=model.requirements.filter(r=>r.scope==="Misto");
 const missing=core.filter(incomplete),mixedMissing=mixed.filter(incomplete),developmentPending=missing.length+mixedMissing.length;
 const pending=core.filter(manualPending),mixedPending=mixed.filter(manualPending),acceptancePending=pending.length+mixedPending.length;
 const issues=(s.issues||[]).filter(i=>i.priority==="P0");
 const finished=!developmentPending&&!issues.length&&!acceptancePending;
 const plan=readiness.plan||{},installation=readiness.installation||{},security=readiness.security||{},publication=readiness.publication||{};
 const candidate=readiness.candidate||null;
 const planOk=plan.state==="reconciled";
 const installed=installation.state==="candidate_verified";
 const securityAccepted=security.state==="internal_product_accepted_release_review_pending";
 const published=publication.state==="published";
 const development=[
  {title:"Funzionalità della versione 1.0.0",status:developmentPending?"Sviluppo incompleto":"Completato",tone:developmentPending?"p1":"ok",detail:developmentPending?missing.length+" requisiti esclusivamente 1.0.0 incompleti; "+mixedMissing.length+" requisiti misti da verificare.":(core.length+mixed.length)+" requisiti del perimetro implementati. Nessun residuo software.",link:s.links.matrix,label:"Apri matrice"},
  {title:"Criticità bloccanti",status:issues.length?"Intervento richiesto":"Nessuna P0 aperta",tone:issues.length?"p1":"ok",detail:issues.length?issues.length+" issue con priorità P0 ancora aperte.":"Nessuna P0 aperta. "+(s.issues||[]).length+" altre issue da valutare separatamente: non sono automaticamente blocchi di rilascio.",link:SOURCE+"/issues?q=is%3Aissue+is%3Aopen+label%3AP0",label:"Apri issue"},
  {title:"Coerenza del piano e documentazione",status:planOk?"Allineata":"Da verificare",tone:planOk?"ok":"",detail:planOk?"Riepilogo verificato il "+plan.reviewedOn+" e coerente con i conteggi della matrice. La cronologia precedente è conservata.":"Non è disponibile un riesame del piano coerente con i conteggi correnti.",link:plan.url||s.links.plan,label:"Apri piano"},
 ];
 const checks=[
  {title:"Accettazione manuale Joomla",status:acceptancePending?"Da completare":"Completata",tone:acceptancePending?"p1":"ok",detail:acceptancePending?pending.length+" requisiti esclusivamente 1.0.0 senza accettazione completa, più "+mixedPending.length+" misti da valutare.":(core.length+mixed.length)+"/"+(core.length+mixed.length)+" requisiti accettati nel perimetro prodotto.",link:s.links.testbook,label:"Testbook"},
  {title:"Installazione, upgrade e ripristino",status:installed?"Candidata verificata":"Da verificare",tone:installed?"ok":"",detail:installed?installation.note:"Prove native e ripristino da documentare; nessun esito dedotto dalla CI.",link:installation.url||s.links.testbook,label:installed?"Verbale":"Piano prove"},
  {title:"Sicurezza, privacy e accessibilità",status:securityAccepted?"Prodotto accettato":"Da verificare",tone:securityAccepted?"ok":"",detail:security.note||"Consultare i riscontri effettivi e i gate di pubblicazione. Nessuna approvazione implicita.",link:security.url||s.links.securityGate,label:"Riesame e vincoli"},
  {title:"Pacchetto stabile",status:published?"Pubblicato":candidate?"Candidata verificata":"Non documentato",tone:published?"ok":"",detail:published?"GitHub Release 1.0.0 pubblicata il "+formatDate(publication.publishedAt)+".":candidate?"Candidata "+candidate.version+" verificata in data "+candidate.testedAt+". "+(publication.state==="not_published"?"Release stabile non pubblicata.":"Pubblicazione da verificare."):"Ultimo artefatto di sviluppo: "+(s.package?.name||"non disponibile")+". Nessuna candidata stabile accettata documentata nello snapshot.",link:published?publication.url:candidate?.evidence||s.package?.url,label:published?"GitHub Release":candidate?"Verbale candidata":"Artefatto disponibile"},
 ];
 if(!published){
  checks.push({title:"Autorizzazione alla pubblicazione",status:"In attesa",tone:"",detail:"Riesame della candidata finale, controlli operativi pertinenti e GO esplicito. Il 100% di accettazione del prodotto non è un via libera alla pubblicazione.",link:security.url||s.links.securityGate,label:"Condizioni di rilascio"});
 }
 const renderGates=items=>'<div class="release-grid">'+items.map(g=>'<article class="card gate"><div class="gate-top"><h3>'+esc(g.title)+'</h3>'+chip(g.status,g.tone||"")+'</div><p>'+esc(g.detail)+'</p>'+(g.link?href(g.link,g.label+" ↗"):"")+'</article>').join("")+'</div>';
 const phase=published?"Release stabile pubblicata":finished?"Sviluppo e accettazione prodotto conclusi":"Sviluppo e collaudi in corso";
 const phaseNote=published?"Le verifiche operative restano distinte dal rilascio.":finished?"Restano soltanto le condizioni di pubblicazione e le verifiche operative documentate.":"Gli stati distinguono i requisiti software, i collaudi e le condizioni di pubblicazione.";
 return pageHeader("Release readiness","Stato del prodotto, evidenze di accettazione e condizioni di pubblicazione.")+
 '<div class="notice"><strong>'+esc(phase)+'.</strong> '+esc(phaseNote)+'</div>'+
 section("Sviluppo del prodotto",developmentPending?"Interventi residui":"Nessun residuo software")+renderGates(development)+
 section("Verifiche prima del rilascio",published?"Stato documentato":"Accettazione prodotto e pubblicazione distinte")+renderGates(checks)+
 '<p class="note" style="margin-top:13px">Gli stati riflettono dati documentati. Una candidata verificata non è una release pubblicata; le verifiche operative specifiche restano distinte.</p>';
}
function showDetail(id){
 if(model.release==="1.1.x"){showNextDetail(id);return}
 const r=model.requirements.find(x=>x.id===id);if(!r)return;
 const block=(t,v)=>'<div class="detail-section"><h3>'+esc(t)+'</h3><p>'+esc(v||"Non documentato")+'</p></div>';
 $("detail-body").innerHTML='<div class="eyebrow">REQUISITO · '+esc(r.area)+'</div><h2>'+esc(r.id)+'</h2>'+chip(r.state,completed(r)?"ok":"")+ " "+chip(r.manual,accepted(r)?"ok":"")+
 block("Criteri funzionali",r.criteria)+block("Residui implementativi",r.todo)+block("Comportamenti da collaudare",r.tests)+
 block("Perimetro",r.scope)+block("Accettazione Joomla (matrice)",r.manual)+
 '<div class="detail-section"><h3>Evidenze con build identificata</h3>'+(qaCasesFor(r.id).length?qaCasesFor(r.id).map(qaCaseHtml).join(""):'<p>Nessuna verifica versionata registrata; consultare il testbook per lo storico.</p>')+'</div>'+
 block("PR collegate",r.prs)+
 '<div class="detail-section">'+href(idLink(r),"Apri matrice originale ↗","outline-link")+'</div>';
 $("detail-mask").hidden=false;
 $("detail-close").focus();
}
function closeDetail(){$("detail-mask").hidden=true}
function render(){
 if(model.release==="1.1.x"){renderNext();return}
 if(!model.snapshot)return;
 $("breadcrumb").textContent=labels[model.page];
 document.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===model.page));
 const renderers={home,features,development,testing,release};
 $("main").innerHTML=renderers[model.page]();
 if(model.page==="home"||model.page==="release")$("main").querySelector(".page-head")?.insertAdjacentHTML("afterend",maintenanceCard());
}
function changePage(page){model.page=page;model.filter="all";model.area="all";model.query="";model.priority="all";render();window.scrollTo({top:0,behavior:"instant"})}
/* Independent release views. The legacy 1.0 renderer and evidence remain intact. */
function updateReleaseSelector(){
 const next=model.release==="1.1.x";
 $("brand-release").textContent=next?"Release 1.1.x":"Release 1.0.x";
 document.querySelectorAll("[data-release]").forEach(b=>{const selected=b.dataset.release===model.release;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected))});
 const dev=document.querySelector('[data-page="development"]');if(dev)dev.lastChild.textContent=next?"Piano operativo":"Sviluppo";
}
function changeRelease(release){
 if(!["1.0.x","1.1.x"].includes(release)||release===model.release)return;
 closeDetail();model.release=release;model.page="home";model.query="";model.area="all";model.filter="all";model.priority="all";localStorage.setItem("jdlearn-release-track",release);
 updateReleaseSelector();$("main").innerHTML='<section class="loading">Caricamento dei dati della release…</section>';load();
}
async function load(){
 if(model.release==="1.1.x")return loadNext();
 loadMaintenance();return loadLegacy();
}
async function loadMaintenance(){
 const [snapshot,status]=await Promise.allSettled([fetchJson("maintenance-1.0.x.json"),fetchJson("maintenance-1.0.x-status.json")]);
 if(snapshot.status==="fulfilled"&&snapshot.value?.schema===1&&snapshot.value.version==="1.0.x"&&Array.isArray(snapshot.value.prs)&&Array.isArray(snapshot.value.issues))model.maintenance=snapshot.value;
 if(status.status==="fulfilled")model.maintenanceStatus=status.value;
 if(model.release==="1.0.x"&&model.snapshot&&(["home","release"].includes(model.page)))render();
}
const staleTrack=(s,status)=>!s||status?.state==="failed"||!Number.isFinite(Date.parse(s.generatedAt))||(Date.now()-Date.parse(s.generatedAt))/60000>90;
function maintenanceCard(){
 const s=model.maintenance,st=model.maintenanceStatus;
 if(!s)return section("Manutenzione 1.0.x")+'<div class="notice">Dati manutenzione non ancora disponibili; il risultato storico della 1.0.0 rimane separato.</div>';
 const open=s.prs.filter(p=>p.status==="open"),issues=s.issues,latest=s.releases?.[0],none=!open.length&&!issues.length&&s.sourceCommit===s.baselineCommit;
 const summary=none?"Nessuna patch in corso.":open.length+" PR di manutenzione aperte · "+issues.length+" issue aperte con milestone patch.";
 return section("Manutenzione 1.0.x","Ramo release/1.0.x · separato dallo storico")+'<div class="card package-card track-panel"><div class="track-head"><div><strong>'+esc(summary)+'</strong><p>Ultimo snapshot: '+esc(formatDate(s.generatedAt))+' · commit '+esc(s.sourceCommit.slice(0,8))+'</p></div>'+chip(staleTrack(s,st)?"Da aggiornare":"Sincronizzato",staleTrack(s,st)?"p1":"ok")+'</div>'+(staleTrack(s,st)?'<p class="notice">Ultimo dato valido; la manutenzione non è stata aggiornata. Lo storico 1.0.0 resta consultabile.</p>':'')+'<p>'+href(SOURCE+"/tree/release/1.0.x","Ramo manutenzione ↗")+(latest?" · "+href(latest.url,"Ultima stabile 1.0.x: "+latest.version):"")+'</p>'+open.map(p=>'<div class="timeline-item"><strong>'+href(p.url,"#"+p.number+" · "+p.title)+'</strong>'+chip(p.draft?"Bozza":"Aperta","current")+'</div>').join("")+issues.map(i=>'<div class="timeline-item"><strong>'+href(i.url,"#"+i.number+" · "+i.title)+'</strong>'+chip(i.priority,i.priority.toLowerCase())+'</div>').join("")+'</div>';
}
async function loadNext(){
 $("sync-indicator").textContent="Sincronizzazione 1.1…";
 const [snapshot,status]=await Promise.allSettled([fetchJson("release-1.1.0.json"),fetchJson("release-1.1.0-status.json")]);
 if(status.status==="fulfilled")model.nextStatus=status.value;
 const s=snapshot.status==="fulfilled"?snapshot.value:null;
 if(s&&s.schema===1&&s.version==="1.1.0"&&s.ref==="develop/1.1.x"&&/^[a-f0-9]{40}$/.test(s.sourceCommit)&&Array.isArray(s.requirements)&&Array.isArray(s.tests)&&Array.isArray(s.units)&&s.counts?.required&&s.counts?.optional&&typeof s.developmentAuthorized==="boolean")model.nextSnapshot=s;
 else if(model.nextSnapshot)model.nextStatus={state:"failed"};
 if(model.release!=="1.1.x")return;
 const current=model.nextSnapshot;
 if(!current){$("sync-indicator").textContent="⚠ Dati 1.1 non disponibili";$("side-sync").textContent="Aggiornamento 1.1 non riuscito";$("main").innerHTML='<div class="notice">Impossibile caricare il piano 1.1.0 verificato. I dati della 1.0.x restano disponibili. '+href(SOURCE+"/tree/develop/1.1.x/docs","Piano sorgente ↗")+'</div>';return}
 const stale=staleTrack(current,model.nextStatus);
 $("sync-indicator").textContent=(stale?"⚠ Dati 1.1 non aggiornati · ":"● Sincronizzato · ")+formatDate(current.generatedAt);
 $("side-sync").textContent=stale?"Dati 1.1 non aggiornati":"Dati 1.1 sincronizzati";renderNext();
}
function nextNotice(s){
 return (staleTrack(s,model.nextStatus)?'<div class="notice">⚠ Ultimo snapshot 1.1 valido: '+esc(formatDate(s.generatedAt))+'. Aggiornamento non riuscito o in ritardo; storico 1.0.x separato.</div>':'')+
 '<div class="track-source"><span>develop/1.1.x · commit '+esc(s.sourceCommit.slice(0,8))+' · '+esc(formatDate(s.generatedAt))+'</span>'+href(SOURCE+"/tree/"+s.sourceCommit,"Sorgente verificata ↗")+'</div>';
}
const nextPriority=p=>chip(p,p==="P0"?"p0":"p1");
const unitChip=s=>chip(s,s==="integrata"?"ok":s==="pianificata"?"":"current");
function nextBlock(title,content){return '<div class="detail-section"><h3>'+esc(title)+'</h3><p>'+esc(content||"Non documentato")+'</p></div>'}
function nextRow(id,title,desc,meta){return '<div class="data-row"><div><div class="id">'+esc(id)+'</div><strong>'+esc(title)+'</strong><p class="desc">'+esc(desc)+'</p></div><div class="row-meta">'+meta+'<button data-detail="'+esc(id)+'" aria-label="Dettaglio '+esc(id)+'">Dettaglio →</button></div></div>'}
function nextEmpty(rows){return rows.length?'<div class="card data-list">'+rows.join("")+'</div>':'<div class="card empty">Nessun elemento corrispondente ai filtri.</div>'}
function nextHome(s){
 const c=s.counts,req=c.required,opt=c.optional,t=c.tests,next=s.units.filter(u=>u.observedStatus==="pianificata"&&u.deps.every(id=>s.units.some(d=>d.id===id&&d.observedStatus==="integrata"))).slice(0,3);
 const phase=s.developmentAuthorized?"Sviluppo autorizzato":"Sviluppo non avviato";
 return pageHeader("Control Center 1.1.0","Piano approvato · nuovi requisiti, unità operative e collaudi indipendenti dalla stabile.")+nextNotice(s)+
 '<div class="notice"><strong>'+esc(phase)+'.</strong> '+esc(!s.developmentAuthorized?"Il piano è formalizzato; nessuna funzionalità è stata avviata. I conteggi mostrano la baseline di pianificazione, non percentuali ereditate.":"Avanzamento ed evidenze derivano dalla matrice corrente.")+'</div>'+
 '<div class="stats">'+stat(req.total,"Requisiti P0")+stat(opt.total,"P1 facoltativi")+stat(c.units.total,"Unità PR previste")+stat(t.total,"Scenari di collaudo")+'</div>'+
 '<div class="release-grid progress-pair"><div class="card progress-card"><h2>Sviluppo funzionale</h2><p>Requisiti P0 verificati come implementati</p><div class="value">'+esc(req.implemented+" / "+req.total)+'</div><p class="secondary">'+esc(req.unreconciled+" da riconciliare · "+req.notStarted+" non iniziati")+'</p></div><div class="card progress-card"><h2>Accettazione Joomla</h2><p>Requisiti P0 integralmente accettati</p><div class="value">'+esc(req.accepted+" / "+req.total)+'</div><p class="secondary">'+esc(t.notRun+" scenari non eseguiti; esiti CI distinti dai collaudi.")+'</p></div></div>'+
 section("Macroaree","Solo requisiti P0 nel denominatore")+'<div class="areas">'+c.areas.map(a=>'<button class="card area-card" data-next-area="'+esc(a.name)+'"><h3>'+esc(a.name)+'</h3><div class="area-progress"><strong>'+esc(a.total)+'</strong><span>requisiti P0</span></div><p class="meta">'+esc(a.implemented+" implementati · "+a.accepted+" accettati")+'</p><p class="meta">'+esc(a.unreconciled+" da riconciliare"+(a.optionalTotal?" · "+a.optionalTotal+" P1":""))+'</p></button>').join("")+'</div>'+
 section("Prossimi lotti",s.developmentAuthorized?"Dipendenze soddisfatte":"Da avviare solo dopo autorizzazione")+nextEmpty(next.map(u=>nextRow(u.id,u.title,u.deliverable,nextPriority(u.priority)+unitChip(u.observedStatus))))+
 section("Piano approvato")+'<div class="card package-card">'+Object.entries(s.links).map(([k,v])=>href(v,({plan:"Piano prodotto",prPlan:"Piano PR",matrix:"Matrice requisiti",tests:"Catalogo collaudi",specification:"Specifica esecutiva",engineering:"Strategia qualità e rami",dashboard:"Progetto dashboard"})[k]||k)).map(x=>'<p class="track-link">'+x+'</p>').join("")+'</div>';
}
function nextToolbar(s,list,states){
 const options=(xs,selected)=>xs.map(([v,label])=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(label)+'</option>').join("");
 const fields='<input id="search" type="search" placeholder="Cerca ID, titolo, area…" aria-label="Cerca" value="'+esc(model.query)+'"><select id="filter" aria-label="Filtra stato">'+options([["all","Tutti gli stati"],...states.map(x=>[x,x])],model.filter)+'</select>';
 const areas=model.page==="features"||model.page==="testing"?[...new Set(list.map(x=>x.area))]:["P0","P1"];
 return '<div class="toolbar">'+fields+'<select id="area" aria-label="Filtra area o priorità">'+options([["all","Tutte le aree / priorità"],...areas.map(x=>[x,x])],model.area)+'</select>'+(["features","testing"].includes(model.page)?'<select id="next-priority" aria-label="Filtra priorità">'+options([["all","Tutte le priorità"],["P0","P0"],["P1","P1"]],model.priority)+'</select>':'')+'</div>';
}
function nextFiltered(list,state,search,area){const q=model.query.toLowerCase();return list.filter(x=>(model.filter==="all"||state(x)===model.filter)&&(model.area==="all"||area(x)===model.area)&&(model.priority==="all"||x.priority===model.priority)&&(!q||search(x).toLowerCase().includes(q)))}
function nextFeatures(s){const list=s.requirements,rows=nextFiltered(list,r=>r.state,r=>[r.id,r.criterion,r.area,r.source].join(" "),r=>r.area);return pageHeader("Requisiti 1.1.0","Matrice verificabile, con priorità, criteri, fonti e prove collegate.",href(s.links.matrix,"Matrice originale ↗","outline-link"))+nextNotice(s)+nextToolbar(s,list,[...new Set(list.map(r=>r.state))])+section("Requisiti",rows.length+" / "+list.length)+nextEmpty(rows.map(r=>nextRow(r.id,r.area,r.criterion,nextPriority(r.priority)+chip(r.state,r.state==="Completata"?"ok":"")+chip(r.manual))));}
function nextDevelopment(s){const list=s.units,rows=nextFiltered(list,u=>u.observedStatus,u=>[u.id,u.title,u.deliverable,u.requirements.join(" ")].join(" "),u=>u.priority);return pageHeader("Piano operativo 1.1.0","Unità ordinate e dipendenze verificate. Gli identificativi di lavoro non sono numeri di PR.",href(s.links.prPlan,"Piano PR ↗","outline-link"))+nextNotice(s)+nextToolbar(s,list,[...new Set(list.map(u=>u.observedStatus))])+section("Unità di lavoro",rows.length+" / "+list.length)+nextEmpty(rows.map(u=>nextRow(u.id,u.title,u.deliverable+(u.deps.length?" · Dopo: "+u.deps.join(", "):" · Nessun prerequisito"),nextPriority(u.priority)+unitChip(u.observedStatus)+(u.observedPr?href(u.observedPr.url,"PR #"+u.observedPr.number):""))))+section("PR e issue della milestone","Solo ramo 1.1 e milestone 1.1.0")+nextEmpty(s.prs.map(p=>'<div class="data-row"><div><strong>'+href(p.url,"#"+p.number+" · "+p.title)+'</strong></div>'+chip(p.status==="merged"?"Integrata":p.draft?"Bozza":p.status,"current")+'</div>').concat(s.issues.map(i=>'<div class="data-row"><div><strong>'+href(i.url,"Issue #"+i.number+" · "+i.title)+'</strong></div>'+nextPriority(i.priority)+'</div>')));}
function nextTesting(s){const list=s.tests,rows=nextFiltered(list,t=>t.state,t=>[t.id,t.title,t.area,t.requirements.join(" ")].join(" "),t=>t.area);return pageHeader("Collaudi 1.1.0","Scenari pianificati, passi e risultati attesi. Nessun esito attribuito alla CI.",href(s.links.tests,"Catalogo originale ↗","outline-link"))+nextNotice(s)+nextToolbar(s,list,[...new Set(list.map(t=>t.state))])+section("Scenari",rows.length+" / "+list.length)+nextEmpty(rows.map(t=>nextRow(t.id,t.title,t.area+" · "+t.requirements.join(", "),nextPriority(t.priority)+chip(t.state))));}
function nextRelease(s){return pageHeader("Release readiness 1.1.0","Preparazione della nuova versione separata collaudo e pubblicazione.")+nextNotice(s)+'<div class="notice"><strong>'+esc(s.developmentAuthorized?"Sviluppo autorizzato":"Sviluppo non avviato")+'.</strong> Nessuna candidata stabile dedotta dal piano. L’eventuale pubblicazione richiede la candidata verificata e GO esplicito.</div>'+section("Gate del piano")+'<div class="release-grid"><article class="card gate"><h3>Perimetro e specifiche</h3>'+chip(s.planStatus==="planning_approved"?"Approvato":s.planStatus,"ok")+'<p>Baseline distinta dalla 1.0.0, matrice e catalogo collaudo esistenti.</p>'+href(s.links.plan,"Piano approvato ↗")+'</article><article class="card gate"><h3>Requisiti P0 accettati</h3>'+chip(s.counts.required.accepted+" / "+s.counts.required.total,"current")+'<p>Non sono riportati come accettati i requisiti non provati.</p>'+href(s.links.matrix,"Matrice ↗")+'</article><article class="card gate"><h3>Preparazione release</h3>'+chip("Da avviare")+'<p>Controlli SET-01–03, documentazione, packaging, compatibilità, candidata e GO.</p>'+href(s.links.engineering,"Strategia di rilascio ↗")+'</article></div>'+section("Storico 1.1.x")+nextEmpty(s.history.map(e=>'<div class="data-row"><div><strong>'+esc(e.title)+'</strong><p class="desc">'+esc(e.detail||"")+'</p></div><span class="note">'+esc(formatDate(e.at))+' · '+esc(e.commit.slice(0,8))+'</span></div>'));}
function renderNext(){const s=model.nextSnapshot;if(!s)return;const labels11={...labels,development:"Piano operativo"};$("breadcrumb").textContent=labels11[model.page];document.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===model.page));const f={home:nextHome,features:nextFeatures,development:nextDevelopment,testing:nextTesting,release:nextRelease};$("main").innerHTML=f[model.page](s);}
function showNextDetail(id){const s=model.nextSnapshot;if(!s)return;const r=s.requirements.find(x=>x.id===id),t=s.tests.find(x=>x.id===id),u=s.units.find(x=>x.id===id);let body="";
 if(r)body='<div class="eyebrow">REQUISITO · '+esc(r.area)+'</div><h2>'+esc(r.id)+'</h2>'+nextPriority(r.priority)+" "+chip(r.state)+" "+chip(r.manual)+nextBlock("Criterio",r.criterion)+nextBlock("Fonti",r.source)+nextBlock("Unità PR",r.units.join(", "))+nextBlock("Scenari",r.tests.join(", "))+nextBlock("Esiti attesi",r.expected)+nextBlock("Verifica ed evidenze",[r.automatic,r.manual,r.prs,r.commit,r.evidence].filter(Boolean).join("\n"))+href(s.links.matrix,"Matrice ↗");
 if(t)body='<div class="eyebrow">SCENARIO · '+esc(t.area)+'</div><h2>'+esc(t.id)+" · "+esc(t.title)+'</h2>'+chip(t.state)+nextBlock("Requisiti",t.requirements.join(", "))+nextBlock("Prerequisiti e attori",t.setup)+nextBlock("Passi",t.steps)+nextBlock("Esito atteso",t.expected)+nextBlock("Build ed evidenze",[t.build,t.evidence].filter(Boolean).join("\n"))+href(s.links.tests,"Catalogo ↗");
 if(u)body='<div class="eyebrow">UNITÀ PR</div><h2>'+esc(u.id)+" · "+esc(u.title)+'</h2>'+unitChip(u.observedStatus)+nextBlock("Deliverable",u.deliverable)+nextBlock("Prerequisiti",u.deps.join(", ")||"Nessuno")+nextBlock("Requisiti",u.requirements.join(", "))+nextBlock("Prove",u.scenarios.join(", "))+nextBlock("Condizione di accettazione",u.acceptance)+(u.observedPr?href(u.observedPr.url,"PR #"+u.observedPr.number):'')+' '+href(s.links.prPlan,"Piano operativo ↗");
 if(!body)return;$("detail-body").innerHTML=body;$("detail-mask").hidden=false;$("detail-close").focus();}

document.addEventListener("click",event=>{
 const release=event.target.closest("[data-release]");if(release){changeRelease(release.dataset.release);return}
 const na=event.target.closest("[data-next-area]");if(na){changePage("features");model.area=na.dataset.nextArea;render();return}
 const b=event.target.closest("[data-page]");if(b){changePage(b.dataset.page);return}
 const a=event.target.closest("[data-area]");if(a){model.area=a.dataset.area;model.filter="all";model.query="";render();document.querySelector("#area")?.scrollIntoView({block:"center",behavior:"smooth"});return}
 const d=event.target.closest("[data-detail]");if(d){showDetail(d.dataset.detail);return}
 if(event.target.closest("#detail-close,#mask-close")){closeDetail();return}
});
document.addEventListener("input",event=>{if(event.target.id==="search"){const start=event.target.selectionStart;model.query=event.target.value;render();const f=$("search");f?.focus();f?.setSelectionRange(start,start)}});
document.addEventListener("change",event=>{if(event.target.id==="filter"){model.filter=event.target.value;render()}if(event.target.id==="area"){model.area=event.target.value;render()}if(event.target.id==="next-priority"){model.priority=event.target.value;render()}});
document.addEventListener("keydown",event=>{if(event.key==="Escape")closeDetail()});
$("refresh").addEventListener("click",load);
$("theme").addEventListener("click",()=>{model.theme=model.theme==="light"?"dark":"light";saveTheme()});
updateReleaseSelector();load();