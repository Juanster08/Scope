
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function latestBody(body) {
  return String(body??'').split(/\r?\n(?:De:|From:|Enviado:|Sent:|On .* wrote:|El .* escribi[oó]:|_{5,}|[-]{5,}Original Message)/i)[0].trim();
}
const find=(text,label)=>text.match(new RegExp('(?:^|\\n)\\s*(?:'+label+')\\s*:\\s*([^\\r\\n]+)','i'))?.[1]?.trim()??null;
const safe=(v)=>v?String(v).slice(0,140):null;
export function classify(message) {
 const body=latestBody(message.body), n=norm(body), subject=norm(message.subject);
 const request=/solicito\s+(?:su\s+)?apoyo|solicito\s+su\s+ayuda|solicitamos\s+(?:su\s+)?apoyo/.test(n)&&/ingreso|venta|contrato/.test(n)&&!/^\s*(re|rv|fw):/i.test(subject);
 const contract=n.match(/(?:no\.?\s*(?:de\s*)?contrato|numero\s+de\s+contrato|contrato)\s*(?:n[°ºo]\.?\s*)?[:#-]?\s*(\d{5,12})\b/)?.[1]??null;
 const reasons=[];
 for(const [name,pattern] of [['referencias',/no atiende|buzon de voz|referencia.*(?:pendiente|cambio|incorrect)|no brinda|pendiente confirmar/],['ENEE',/clave.*(?:no disponible|incorrecta|no valida|pendiente)|sin clave|no tiene clave/],['metraje',/excede.*metraje|metraje.*exced|fuera de cobertura/],['coordenadas',/retomar coordenadas|coordenadas.*(?:incorrect|pendiente)|corrig.*coordenadas/],['mora',/con mora|saldo pendiente|deuda pendiente/],['paquete',/cambio de paquete|corrige paquete|no aplica.*paquete/],['documentos',/document.*(?:incomplet|incorrect)|fotograf.*incorrect/]])if(pattern.test(n))reasons.push(name);
 const correction=/se (?:cambi|corrig|rectific)|se hace cambio|se modifica|se actualiza|se adjunta correccion/.test(n);
 const reject=/ingreso\s+no\s+realizado|(?:pre\s*)?validacion\s+no\s+aprobada|no\s+se\s+(?:puede|logro)\s+(?:ingresar|proceder)|no\s+procede/.test(n);
 const entered=/\bingreso\s+realizado\b|se\s+procede\s+con\s+el\s+ingreso\s+de\s+contrato/.test(n)&&!reject||Boolean(contract)&&/se procede con el ingreso|se ingresa|contrato ingresado|validacion\s+aprobada/.test(n)&&!reject&&!request;
 const approved=/(?:pre\s*)?validacion\s+aprobada|prevalidacion\s+aprobada/.test(n)&&!reject;
 const event=request?'solicitud':reject?'no_ingresado':entered?'ingresado':approved?'validado':correction?'correccion':'revision';
 return {id:message.id,caseId:message.caseId,at:message.at,event,contract:entered?contract:null,reasons:reject||correction?reasons:[],seller:safe(find(body,'Vendedor')),sellerCode:safe(find(body,'C[oó]digo(?: de vendedor)?')),zone:safe(find(body,'Ubicaci[oó]n|Zona|Ciudad')),technology:safe(find(body,'Tecnolog[ií]a')),package:safe(find(body,'Paquete')),price: (()=>{let v=find(body,'Precio');let p=Number(v?.replace(/[^\d.]/g,''));return v&&Number.isFinite(p)&&p>0?p:null;})()};
}
export function summarize(events) {
 const seen=new Set(), cases=new Map();
 for(const e of [...events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){
  if(seen.has(e.id))continue;seen.add(e.id);
  if(!cases.has(e.caseId))cases.set(e.caseId,{id:e.caseId,status:'revision',events:[],seller:null,sellerCode:null,zone:null,technology:null,package:null,price:null,requestedAt:null,enteredAt:null,contract:null,reasons:[]});
  const c=cases.get(e.caseId);c.events.push(e);
  for(const k of ['seller','sellerCode','zone','technology','package','price'])if(e[k]!=null)c[k]=e[k];
  if(e.event==='solicitud'){c.requestedAt??=e.at;if(c.status==='revision')c.status='solicitud';}
  if(e.event==='ingresado'){c.enteredAt??=e.at;c.contract=e.contract??c.contract;c.status='ingresado';}
  else if(e.event==='no_ingresado'&&c.status!=='ingresado'){c.status='no_ingresado';c.reasons=e.reasons;}
  else if(e.event==='validado'&&c.status!=='ingresado'){c.status='validado';c.reasons=[];}
  else if(e.event==='correccion'&&c.status!=='ingresado'){c.status='correccion';}
 }
 return [...cases.values()];
}
export function metrics(cases,from='',to='') {
 const day=x=>x?.slice(0,10); const within=x=>x&&(!from||day(x)>=from)&&(!to||day(x)<=to);
 const scope=cases.filter(c=>within(c.requestedAt)), ingress=cases.filter(c=>within(c.enteredAt));
 return {requested:scope.length,entered:ingress.length,cohortEntered:scope.filter(c=>c.enteredAt).length,conversion:scope.length?scope.filter(c=>c.enteredAt).length/scope.length:null,pending:scope.filter(c=>!c.enteredAt).length,corrections:scope.filter(c=>c.events.some(e=>e.event==='correccion')).length,installed:null,commission:null};
}
