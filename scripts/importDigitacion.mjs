import {createHmac,createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {classify,summarize,metrics} from '../public/digitacion/engine.mjs';
const env=process.env;
const requireEnv=(k)=>{if(!env[k])throw Error('Falta configurar '+k);return env[k]};
const user='jchavez@inversionesmontecristo.com';
const secret=requireEnv('ISM_EVENT_HMAC_SECRET');if(secret.length<32)throw Error('Clave HMAC demasiado corta');
const h=(s)=>createHmac('sha256',secret).update(s).digest('hex');
const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:requireEnv('GMAIL_CLIENT_ID'),client_secret:requireEnv('GMAIL_CLIENT_SECRET'),refresh_token:requireEnv('GMAIL_REFRESH_TOKEN'),grant_type:'refresh_token'})});
if(!tokenResponse.ok)throw Error('OAuth Gmail: '+tokenResponse.status);
const {access_token}=await tokenResponse.json();if(!access_token)throw Error('Gmail no devolvió acceso');
const api=async(path,params={})=>{const url=new URL('https://gmail.googleapis.com/gmail/v1/users/me/'+path);for(const [k,v]of Object.entries(params))if(v)url.searchParams.set(k,v);const r=await fetch(url,{headers:{Authorization:'Bearer '+access_token}});if(!r.ok)throw Error('Gmail API: '+r.status);return r.json()};
const profile=await api('profile');if(profile.emailAddress.toLowerCase()!==user)throw Error('Cuenta distinta de ISM; se cancela');
const list=async(q)=>{const out=[];let pageToken;do{const r=await api('messages',{q,maxResults:'100',pageToken});out.push(...(r.messages??[]));pageToken=r.nextPageToken}while(pageToken);return out};
const parts=(p)=>[p,...(p.parts??[]).flatMap(parts)];
const header=(m,name)=>m.payload?.headers?.find(x=>x.name.toLowerCase()===name.toLowerCase())?.value??'';
const textBody=async(m)=>{const p=parts(m.payload).find(x=>x.mimeType==='text/plain'&&!x.filename);if(!p)return '';const b=p.body?.data??(p.body?.attachmentId?(await api('messages/'+m.id+'/attachments/'+p.body.attachmentId)).data:'');return Buffer.from(b??'','base64url').toString('utf8')};
const atHN=(n)=>new Date(Number(n)-6*3600000).toISOString().replace('Z','-06:00');
const since=env.ISM_SINCE??'2026/12/01';if(!/^\d{4}\/\d{2}\/\d{2}$/.test(since))throw Error('ISM_SINCE inválido');
const ids=await list('after:'+since+' {to:digitacion@claro.com.hn subject:"SU AYUDA CON INGRESO" subject:"SU AYUDA CON CLIENTE" subject:"SU APOYO"}');
const threads=[...new Set(ids.map(x=>x.threadId))];const events=[];let missingText=0,review=0;
for(const id of threads){
 const t=await api('threads/'+id,{format:'full'});
 for(const m of t.messages??[]){
  const sender=header(m,'from');if(!/@(?:aliados\.)?claro\.com\.hn\b|@inversionesmontecristo\.com\b/i.test(sender))continue;
  let body=await textBody(m);if(!body){missingText++;continue}
  const e=classify({id:h(m.id),caseId:h(id),at:atHN(m.internalDate),subject:header(m,'subject'),body});
  if(e.event==='revision')review++;
  events.push(e);
 }
}
const summary=metrics(summarize(events));const output={schemaVersion:1,generatedAt:new Date().toISOString(),scope:{since,threads:threads.length,missingText,review},events};
const apply=process.argv.includes('--apply');
if(apply){
 const projectId=requireEnv('ISM_FIREBASE_PROJECT_ID');
 const {initializeApp,applicationDefault}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');
 const db=getFirestore(initializeApp({credential:applicationDefault(),projectId}));
 for(let i=0;i<events.length;i+=400){const batch=db.batch();for(const e of events.slice(i,i+400))batch.set(db.collection('ism_digitacion_events').doc(e.id),e,{merge:true});await batch.commit()}
}
if(process.argv.includes('--export')){
 const dir=resolve(requireEnv('ISM_PRIVATE_EXPORT_DIR'));await mkdir(dir,{recursive:true,mode:0o700});
 await writeFile(resolve(dir,'digitacion.json'),JSON.stringify(output),{mode:0o600});
}
// SISPACO: descarga autorizada y privada, todavía no interpreta montos ni escribe comisiones.
if(process.argv.includes('--sispaco-download')){
 const dir=resolve(requireEnv('ISM_PRIVATE_EXPORT_DIR'));await mkdir(dir,{recursive:true,mode:0o700});
 const reports=await list('after:'+since+' subject:SISPACO has:attachment');let count=0;
 for(const {id}of reports){const m=await api('messages/'+id,{format:'full'});for(const p of parts(m.payload)){
   if(!/\.xlsx$/i.test(p.filename??'')||!p.body?.attachmentId)continue;
   if(!/EstadoCuenta|DetallesComisionesMatriz/i.test(p.filename))continue;
   const a=await api('messages/'+id+'/attachments/'+p.body.attachmentId);const b=Buffer.from(a.data??'','base64url');
   if(b.length>20*1024*1024||b.subarray(0,2).toString()!=='PK')throw Error('Archivo XLSX inválido');
   const filename=createHash('sha256').update(b).digest('hex')+'-'+basename(p.filename).replace(/[^\w. -]/g,'_');
   await writeFile(resolve(dir,filename),b,{mode:0o600});count++;
 }}console.log(JSON.stringify({sispacoFiles:count}));
}
console.log(JSON.stringify({mode:apply?'apply':'dry-run',...output.scope,summary}));
