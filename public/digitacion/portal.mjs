import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore, collection, getDocsFromServer, doc, getDocFromServer, writeBatch} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
const cfg={apiKey:"AIzaSyDMelYrdtoxX5KD2Z_Nce_2qkO4Mxq5Gl8",authDomain:"ism-portal-de-ventas.firebaseapp.com",projectId:"ism-portal-de-ventas",storageBucket:"ism-portal-de-ventas.firebasestorage.app",messagingSenderId:"49139921378",appId:"1:49139921378:web:8dcaf19d70be6bb18589bb"};
const owner="jchavez@inversionesmontecristo.com";
const app=initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
const collections=['ism_legacy_contracts','ism_personnel','ism_services','ism_reconciliation','ism_income_evidence','ism_sispaco_reports','ism_digitacion_events'];
const $=id=>document.getElementById(id);
const text=(v)=>String(v??'');
const E=(tag,content,cls)=>{let n=document.createElement(tag);if(content!==undefined)n.textContent=text(content);if(cls)n.className=cls;return n};
const number=v=>Number.isFinite(Number(v))?Number(v):0;
const money=v=>new Intl.NumberFormat('es-HN',{style:'currency',currency:'HNL'}).format(number(v));
const monthNames=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
monthNames.forEach((name,i)=>{let o=E('option',name+' 2026');o.value='2026-'+String(i+1).padStart(2,'0');$('month').append(o)});
const pageMeta={
 resumen:['GENERAL','Dashboard','Indicadores de ventas e instalaciones.'],
 digitacion:['OPERACIONES','Digitación','Seguimiento de solicitudes y validaciones de Claro.'],
 contratos:['OPERACIONES','Contratos','Consulta del histórico de contratos e instalaciones.'],
 instalaciones:['OPERACIONES','Instalaciones','Seguimiento de la bolsa de Claro, pendientes y citas.'],
 personal:['GESTIÓN','Personal','Vendedores, supervisores y catálogo de servicios.'],
 finanzas:['GESTIÓN','Ingresos','Liquidaciones, comisiones, fondos y ajustes.'],
 conciliacion:['GESTIÓN','Conciliación','Comparación de correo y portal anterior.'],
 importacion:['ADMINISTRACIÓN','Importación','Carga controlada de información histórica.']
};
let records={}, active='resumen',ready=false,generation=0,importing=false;
const isOwner=u=>u?.email===owner&&u.emailVerified&&u.providerData.some(x=>x.providerId==='google.com');
const date=v=>{let s=text(v);if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);let m=s.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);return m?m[3]+'-'+m[2]+'-'+m[1]:''};
const byPeriod=(v,month)=>date(v).startsWith(month||'2026');
const clear=()=>{generation++;records={};ready=false;$('app').hidden=true;$('session').hidden=true;$('nav-toggle').hidden=true;closeMenu();$('gate').hidden=false;$('identity').textContent='';$('kpis').replaceChildren();$('view').replaceChildren();$('manifest').value='';$('import').disabled=true;};
$('login').onclick=async()=>{try{$('login').disabled=true;$('gate-status').textContent='Abriendo acceso seguro…';await setPersistence(auth,browserSessionPersistence);await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){$('gate-status').textContent='No se completó el inicio de sesión. Volvé a intentarlo desde este navegador.'}finally{$('login').disabled=false}};
$('logout').onclick=async()=>{clear();await signOut(auth);$('gate-status').textContent='Sesión cerrada.'};
onAuthStateChanged(auth,async user=>{
 clear();
 if(!user)return;
 if(!isOwner(user)){$('gate-status').textContent='Este perfil no tiene acceso a ISM.';await signOut(auth);return}
 $('gate').hidden=true;$('app').hidden=false;$('session').hidden=false;$('nav-toggle').hidden=false;$('identity').textContent=user.email;
 syncRoute();await load();
});
async function load(){
 if(!isOwner(auth.currentUser))return;
 const g=++generation;ready=false;$('coverage').textContent='Verificando datos de Firebase…';
 try{
  const all=await Promise.all(collections.map(async c=>{
   let s=await getDocsFromServer(collection(db,c));
   return [c,s.docs.map(d=>{let x=d.data();if(typeof x.payload!=='string')return null;return JSON.parse(x.payload)}).filter(Boolean)]
  }));
  if(g!==generation||!isOwner(auth.currentUser))return;
  records=Object.fromEntries(all);ready=true;
  $('coverage').textContent=records.ism_legacy_contracts.length?'Datos históricos importados · corte 4 dic 2026. La validación por correo y las liquidaciones tienen cobertura parcial.':'Base conectada; todavía no hay registros históricos importados.';
  render();
 }catch(e){if(g===generation){$('coverage').textContent='No se pudo verificar el acceso o cargar los registros. Ningún dato se considera confirmado.';$('kpis').replaceChildren();$('view').replaceChildren();}}
}
$('refresh').onclick=load;$('month').onchange=render;
function closeMenu(){ $('sidebar').classList.remove('open');$('nav-overlay').classList.remove('open');$('nav-toggle').setAttribute('aria-expanded','false'); }
$('nav-toggle').onclick=()=>{let open=!$('sidebar').classList.contains('open');$('sidebar').classList.toggle('open',open);$('nav-overlay').classList.toggle('open',open);$('nav-toggle').setAttribute('aria-expanded',String(open));};
$('nav-overlay').onclick=closeMenu;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
function syncRoute(){
 let candidate=location.hash.replace(/^#\/?/,'');active=Object.hasOwn(pageMeta,candidate)?candidate:'resumen';
 let [group,title,description]=pageMeta[active];$('breadcrumb').textContent='ISM / '+group;$('page-title').textContent=title;$('page-description').textContent=description;$('mobile-title').textContent=title;
 document.title=title+' · ISM';document.querySelectorAll('[data-page]').forEach(a=>a.dataset.page===active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 $('period-toolbar').hidden=!['resumen','contratos','finanzas','instalaciones'].includes(active);
 closeMenu();render();
}
document.querySelectorAll('[data-page]').forEach(a=>a.addEventListener('click',()=>{closeMenu();if(a.getAttribute('href')===location.hash)syncRoute();window.scrollTo(0,0)}));
window.addEventListener('hashchange',syncRoute);
syncRoute();
const arr=c=>records[c]||[];
const fields=r=>r.fields||{};
const ids=rs=>new Set(rs.map(r=>text(r.legacyContract||fields(r)['No. Contrato']).trim()).filter(x=>x&&x!=='None'));
const stats=()=>{
 let month=$('month').value, all=arr('ism_legacy_contracts'),cohort=all.filter(r=>byPeriod(fields(r)['Fecha Contratación'],month));
 let entered=ids(cohort),installed=ids(all.filter(r=>byPeriod(fields(r)['Fecha Instalación'],month))),cohortInstall=ids(cohort.filter(r=>date(fields(r)['Fecha Instalación'])));
 return{month,all,cohort,entered,installed,cohortInstall,missing:cohort.filter(r=>!date(fields(r)['Fecha Instalación'])).length}
};
const card=(label,v,desc)=>{let n=E('div',undefined,'card');n.append(E('label',label),E('strong',v),E('small',desc));return n};
function panel(title){let n=E('section',undefined,'panel');n.append(E('h2',title));$('view').append(n);return n}
function table(container,headers,rows){let t=E('table'),thead=E('thead'),tr=E('tr');headers.forEach(h=>tr.append(E('th',h)));thead.append(tr);t.append(thead);let tb=E('tbody');rows.forEach(values=>{let r=E('tr');values.forEach(v=>r.append(E('td',v)));tb.append(r)});t.append(tb);container.append(t);if(!rows.length)container.append(E('p','Sin registros confirmados para este filtro.'))}
function rank(records,key){let m=new Map();records.forEach(r=>{let k=text(fields(r)[key]).trim()||'Sin dato';m.set(k,(m.get(k)||0)+1)});return [...m].sort((a,b)=>b[1]-a[1])}
function bars(p,rows){let list=E('div',undefined,'list'),max=Math.max(1,...rows.map(x=>x[1]));rows.forEach(([name,n])=>{let row=E('div',undefined,'barrow'),b=E('div',undefined,'track'),fill=E('div',undefined,'bar');fill.style.width=(n/max*100)+'%';b.append(fill);row.append(E('span',name),b,E('strong',n));list.append(row)});p.append(list)}
// Immutable carrier snapshots. Keep product-level evidence and internal attribution separate.
function installationSnapshot(events){
 const latest=new Map();
 for(const item of events){
  if(item.kind!=='installation_snapshot'||!item.contractId||!item.reportTimestamp||!Array.isArray(item.products))continue;
  const prev=latest.get(item.contractId);
  if(!prev||item.reportTimestamp>prev.reportTimestamp)latest.set(item.contractId,item);
 }
 return [...latest.values()].sort((a,b)=>String(a.contractId).localeCompare(String(b.contractId)));
}
function renderInstallations(){
 const all=installationSnapshot(arr('ism_digitacion_events'));
 const installed=all.filter(x=>x.status==='installed');
 const pending=all.filter(x=>x.status==='pending_installation');
 const chosen=$('month').value, periodInstalled=installed.filter(x=>byPeriod(x.installationDate,chosen));
 let p=panel('Bolsa Claro · estado más reciente conocido');
 if(!all.length){p.append(E('p','Sin bolsas importadas. Cargá el archivo de integración desde Importación.'));return}
 const latest=all.reduce((x,y)=>x.reportTimestamp>y.reportTimestamp?x:y);
 p.append(E('p','Último reporte: '+latest.reportTimestamp.slice(0,10)+'. Instalaciones por fecha de cierre; pendientes son el último estado conocido, no el total anual.'));
 let grid=E('div',undefined,'grid');grid.append(card('Instalados del período',periodInstalled.length,'Contratos distintos con cierre verificado'),card('Pendientes',pending.length,'Contratos distintos, último estado conocido'),card('Productos pendientes',pending.reduce((a,x)=>a+new Set(x.products.map(y=>y.id)).size,0),'No se cuentan como ventas individuales'),card('Citas programadas',pending.filter(x=>x.scheduledLocal).length,'Solo agendamiento estructurado'));p.append(grid);
 p=panel('Cola de instalación');table(p,['Contrato','Ciudad','Tecnología','Productos','Estado / motivo','Cita confirmada','Vendedor ISM','Ejecutivo Claro'],pending.map(x=>[x.contractId,x.city,x.technology,new Set(x.products.map(y=>y.id)).size,x.carrierCommentCategory||'Registrado',x.scheduledLocal?.replace('T',' ')||'Sin cita confirmada',x.internalSeller||'Por conciliar',x.carrierExecutive||'—']));
 p=panel('Instalaciones efectivas del período');table(p,['Contrato','Ciudad','Tecnología','Productos','Fecha cierre','Vendedor ISM','Ejecutivo Claro'],periodInstalled.map(x=>[x.contractId,x.city,x.technology,new Set(x.products.map(y=>y.id)).size,date(x.installationDate),x.internalSeller||'Por conciliar',x.carrierExecutive||'—']));
 p.append(E('p','Instalado no significa pagado. El ejecutivo de Claro no sustituye al vendedor interno; las liquidaciones y depósitos se concilian en Ingresos.'));
}
// Group append-only digitación events into unique opportunities without treating retries as sales.
function digitacionCases(events){
 const grouped=new Map();
 for(const e of events){
  if(e.kind!=='digitacion_case_event'||typeof e.caseId!=='string'||!e.caseId||typeof e.eventId!=='string'||!e.eventId||!Number.isFinite(Date.parse(e.at))||!['submitted','correction','review','entered','rejected'].includes(e.stage))continue;
  if(!grouped.has(e.caseId))grouped.set(e.caseId,new Map());
  const g=grouped.get(e.caseId);if(!g.has(e.eventId))g.set(e.eventId,e);
 }
 return [...grouped.entries()].map(([id,g])=>{
  const history=[...g.values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.eventId.localeCompare(b.eventId));
  const first=history.find(x=>x.stage==='submitted'),entry=history.find(x=>x.stage==='entered'&&x.contractId);
  const last=history.at(-1);const rejected=history.findLast(x=>x.stage==='rejected');const pendingCorrection=Boolean(rejected&&!entry&&history.some(x=>x.stage==='correction'&&Date.parse(x.at)>Date.parse(rejected.at)));const seller=history.find(x=>x.seller)?.seller||'Por conciliar';
  const elapsed=first&&entry&&Date.parse(entry.at)>=Date.parse(first.at)?Math.round((Date.parse(entry.at)-Date.parse(first.at))/60000):null;
  return {id,history,first,entry,last,seller,city:history.find(x=>x.city)?.city||'Sin dato',elapsed,corrections:history.filter(x=>x.stage==='correction').length,pendingCorrection,status:entry?'Ingresado':rejected?'Rechazado':'Pendiente'};
 }).sort((a,b)=>Date.parse(b.last.at)-Date.parse(a.last.at));
}
const hnTime=v=>new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',dateStyle:'short',timeStyle:'short'}).format(new Date(v));
function appendDigitacionCases(){
 let cases=digitacionCases(arr('ism_digitacion_events')),p=panel('Oportunidades y trazabilidad');
 if(!cases.length){p.append(E('p','No hay eventos por oportunidad importados todavía. Los totales de correo anteriores siguen disponibles.'));return}
 const entered=cases.filter(c=>c.entry),duration=entered.filter(c=>c.elapsed!==null);
 let grid=E('div',undefined,'grid');
 grid.append(card('Oportunidades',cases.length,'Casos distintos con historial importado'),card('Ingresadas',entered.length,'Con número de contrato explícito'),card('Con correcciones',cases.filter(c=>c.corrections>0).length,'No se cuentan como nuevas solicitudes'),card('Validaciones rechazadas',cases.filter(c=>c.status==='Rechazado').length,'No implica cancelación definitiva'),card('Tiempo medio',duration.length?Math.round(duration.reduce((a,c)=>a+c.elapsed,0)/duration.length)+' min':'—','Tiempo calendario entre solicitud e ingreso'));
 p.append(grid);
 p.append(E('p','Cobertura parcial de eventos detallados; no equivale al acumulado anual. Ingreso no confirma instalación ni pago.'));
 const select=E('select');select.setAttribute('aria-label','Filtrar estado de oportunidad');
 for(const label of ['Todos','Ingresado','Pendiente','Rechazado']){const o=E('option',label);o.value=label;select.append(o)}
 p.append(select);let list=E('div');p.append(list);
 const draw=()=>{list.replaceChildren();for(const c of cases.filter(x=>select.value==='Todos'||x.status===select.value)){
  let d=E('details',undefined,'case-detail'),summary=E('summary',(c.entry?.contractId||'Sin contrato')+' · '+c.seller+' · '+c.city+' · '+c.status+(c.pendingCorrection?' · corrección en espera de Claro':''));d.append(summary);
  d.append(E('p',c.corrections+' correcciones · '+(c.elapsed===null?'Tiempo no disponible':c.elapsed+' minutos de proceso')));
  table(d,['Fecha (HN)','Etapa','Resultado','Referencias'],c.history.map(e=>[hnTime(e.at),({submitted:'Solicitud',correction:'Corrección',review:'Validación',entered:'Ingreso',rejected:'Rechazo'})[e.stage],e.reason||'—',Array.isArray(e.references)?e.references.map(r=>r.slot+': '+r.outcome).join(' · '):'—']));
  list.append(d);
 }if(!list.children.length)list.append(E('p','No hay oportunidades con este estado.'))};
 select.onchange=draw;draw();
}
function render(){
 $('import-panel').hidden=active!=='importacion';$('kpis').hidden=active!=='resumen';$('view').replaceChildren();
 if(!ready)return;
 const s=stats();$('kpis').replaceChildren(card('Contratos registrados',s.entered.size,'Identificadores únicos del período'),card('Instalaciones',s.installed.size,'Por fecha de instalación, no por ingreso'),card('Sin fecha instalación',s.missing,'Filas del período, requieren revisión'),card('Conversión de cohorte',s.entered.size?Math.round(s.cohortInstall.size/s.entered.size*100)+'%':'—','Contratos del período con instalación registrada'));
 if(active==='resumen'){
  let p=panel('Contratos por mes');bars(p,monthNames.map((n,i)=>[n,ids(s.all.filter(r=>date(fields(r)['Fecha Contratación']).startsWith('2026-'+String(i+1).padStart(2,'0')))).size]));
  p=panel('Productividad por zona');table(p,['Ciudad','Registros'],rank(s.cohort,'Ciudad'));
  p=panel('Vendedores por registros');table(p,['Vendedor','Registros'],rank(s.cohort,'Vendedor Real'));
 }else if(active==='digitacion'){
  let p=panel('Digitación · seguimiento de correo');let c=arr('ism_digitacion_events').find(x=>x.kind==='coverage_summary');
  if(c){p.append(E('p','Cobertura anual: '+c.period.from+' al '+c.period.to+'. Las métricas reflejan los correos recuperados, no todas las ventas ni contratos únicos.'));
  table(p,['Indicador','Cantidad'],[['Mensajes locales revisados',c.localMessages],['Hilos revisados',c.localThreads],['Solicitudes detectadas',c.detectedRequests],['Hilos con ingreso',c.threadsWithEntry],['Solicitudes con ingreso detectado',c.cohortEntered],['Solicitudes sin ingreso detectado',c.cohortPending],['Correcciones',c.corrections],['Eventos en revisión',c.reviewEvents]]);
  p.append(E('p','Tasa de ingreso detectado: '+(Math.round(c.cohortEntered/c.detectedRequests*1000)/10)+'% de solicitudes. No equivale a instalaciones ni a comisiones.'))}
  else p.append(E('p','La cobertura de correo no está cargada.'));
  let daily=arr('ism_digitacion_events').filter(x=>x.kind==='daily_summary');p=panel('Seguimiento diario verificado');table(p,['Fecha','Solicitudes','Ingresos explícitos','Correcciones','Rechazos','Sin resolver'],daily.map(x=>[x.date,x.requests,x.entries,x.corrections,x.rejections,x.pending]));
  appendDigitacionCases();
 }else if(active==='contratos'){
  let p=panel('Contratos del período');p.append(E('p','No se muestran identidad, teléfono ni dirección en este listado. Las cinco filas sin número quedan diferenciadas.'));
  table(p,['Contrato','Zona','Contratación','Instalación','Paquete','Vendedor'],s.cohort.map(r=>{let f=fields(r);return[r.legacyContract||'Sin número',f.Ciudad,date(f['Fecha Contratación']),date(f['Fecha Instalación'])||'Pendiente de dato',f.Paquete,f['Vendedor Real']]}));
 }else if(active==='instalaciones'){
  renderInstallations();
 }else if(active==='personal'){
  let p=panel('Personal del portal anterior');let list=arr('ism_personnel');table(p,['Tipo','Nombre','Código / cuadrilla','Estado'],list.map(r=>[r.kind==='vendors'?'Vendedor':r.kind==='supervisors'?'Supervisor':r.kind,r.record.name,r.record.code||r.record.crew||'—',r.record.status]));p.append(E('p','Personal migrado no equivale a usuarios autorizados para iniciar sesión.'));
  p=panel('Catálogo de servicios');table(p,['Tecnología','Servicio','Precio'],arr('ism_services').map(r=>[r.technology,r.name,money(r.priceHNL)]));
 }else if(active==='finanzas'){
  let p=panel('Evidencia financiera disponible');p.append(E('p','Liquidado, facturado, depositado y ajustes son etapas diferentes. No se suman entre sí. No hay confirmación bancaria automática.'));
  let f=arr('ism_income_evidence').filter(x=>!s.month||text(x.record.period).includes(s.month));table(p,['Tipo','Período','Concepto','Estado','Monto'],f.map(x=>[x.kind,x.record.period,x.record.category||x.record.type||x.record.reason||'FAC',x.record.stage||x.record.state||x.record.status||'Pendiente',x.record.amountMinor===undefined?'—':money(x.record.amountMinor/100)]));
  p=panel('SISPACO · estados de cuenta y matrices');let reports=arr('ism_sispaco_reports').filter(x=>x.kind==='summary').filter(x=>!s.month||x.record.period.some(d=>d.startsWith(s.month)));table(p,['Período','Monto base','ISV','Depósito informado','Conciliación','Banco'],reports.sort((a,b)=>a.record.period[0].localeCompare(b.record.period[0])).map(({record:r})=>[r.period.join(' a '),money(r.statement.net_base),money(r.statement.net_tax),money(r.declared_deposit),r.matrix_available===false?'Solo estado de cuenta':r.reconciled?'Coincide':'En revisión (ISV '+money(r.delta_tax)+')','Sin verificar']));
  if(reports.length){let sum=reports.reduce((a,x)=>a+number(x.record.statement.net_base),0);p.append(E('p','Total de monto base de los estados disponibles (cobertura parcial): '+money(sum)+'. No es un total anual ni un saldo bancario.'));}
  p.append(E('p','FAC asignado no es ingreso realizado. Los chargebacks y penalizaciones notificados no son débitos aplicados sin evidencia.'));
 }else if(active==='conciliacion'){
  let p=panel('Cruce de correo y portal anterior · acumulado anual');let r=arr('ism_reconciliation').find(x=>x.stats),x=r?.stats;if(x)table(p,['Indicador','Cantidad'],[['Contratos únicos portal',x.uniquePortal],['Contratos explícitos en correo',x.mailExplicit],['Coincidencias exactas',x.matched],['Solo portal',x.portalOnly],['Solo correo',x.emailOnly],['Coincidencias con instalación',x.matchedInstalled]]);else p.append(E('p','Sin registros conciliados.'));
  p.append(E('p','La ausencia de un correo no prueba que no hubo ingreso. Los números discrepantes requieren revisar fuente, no descartar automáticamente.'));
 }
}
$('manifest').onchange=()=>{$('import').disabled=!$('manifest').files.length||importing};
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
async function validateManifest(m){
 if(m.schemaVersion!==1||m.projectId!==cfg.projectId||!Array.isArray(m.records)||!m.records.length||m.records.length>10000)throw Error('invalid');
 let seen=new Set();
 for(let r of m.records){
  let d=r.data;if(!collections.includes(r.collection)||!d||d.schemaVersion!==1||typeof d.source!=='string'||!d.source||d.source.length>128||typeof d.payload!=='string'||!d.payload||d.payload.length>300000||!/^[a-f0-9]{64}$/.test(r.id)||d.sha256!==r.id||Object.keys(d).sort().join(',')!=='payload,schemaVersion,sha256,source'||await hash(r.collection+'\n'+d.source+'\n'+d.payload)!==r.id||seen.has(r.collection+'/'+r.id))throw Error('invalid');
  JSON.parse(d.payload);seen.add(r.collection+'/'+r.id);
 }
 return m.records;
}
$('import').onclick=async()=>{
 if(!isOwner(auth.currentUser)||!$('manifest').files[0]||importing)return;
 importing=true;$('import').disabled=true;$('logout').disabled=true;let added=0,existing=0;
 try{
  let f=$('manifest').files[0];if(f.size>25e6)throw Error('too big');$('status').textContent='Validando origen y huellas…';
  let rs=await validateManifest(JSON.parse(await f.text()));
  for(let i=0;i<rs.length;i+=80){
   if(!isOwner(auth.currentUser))throw Error('logout');
   let chunk=rs.slice(i,i+80),batch=writeBatch(db),pending=0;
   for(let r of chunk){let ref=doc(db,r.collection,r.id),old=await getDocFromServer(ref);
    if(old.exists()){let v=old.data();if(v.sha256!==r.id||v.payload!==r.data.payload||v.source!==r.data.source||v.schemaVersion!==1)throw Error('conflict');existing++}
    else{batch.set(ref,r.data);pending++}
   }
   if(pending){await batch.commit();added+=pending}
   $('status').textContent='Procesados '+(added+existing)+' / '+rs.length+' registros.';
  }
  $('status').textContent='Importación ejecutada: '+added+' nuevos, '+existing+' ya existentes. Verificando lectura…';await load();
 }catch(e){$('status').textContent='Importación detenida: '+added+' nuevos confirmados, '+existing+' existentes. No se sobrescribieron registros. Podés reintentar el mismo archivo después de revisar el acceso.'}
 finally{importing=false;$('import').disabled=false;$('logout').disabled=false;}
};
