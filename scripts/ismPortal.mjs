import { createServer } from 'node:http';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = resolve(root,'public/digitacion');
const stage = resolve(root,'.ism-dist');
const files = { 'index.html': 'portal.html', 'portal.mjs': 'portal.mjs' };
const project = { orgId:'team_SdnFKf6z95TCS9GrUX4bjkOb', projectId:'prj_DmhgK54kwc3aQpmRX2RXZpfi3OBd', projectName:'ism-portal-ventas' };
const headers = [{source:'/(.*)',headers:[
  {key:'Referrer-Policy',value:'no-referrer'},
  {key:'X-Robots-Tag',value:'noindex, nofollow'},
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'Cache-Control',value:'no-store'},
  {key:'X-Frame-Options',value:'DENY'}
]}];
function build(){
  mkdirSync(stage,{recursive:true});
  const allowed=new Set([...Object.keys(files),'vercel.json','.vercel']);
  for(const x of readdirSync(stage))if(!allowed.has(x))throw new Error('Archivo inesperado en .ism-dist: '+x);
  for(const [dest,source] of Object.entries(files))copyFileSync(resolve(src,source),resolve(stage,dest));
  writeFileSync(resolve(stage,'vercel.json'),JSON.stringify({headers},null,2)+'\n');
  mkdirSync(resolve(stage,'.vercel'),{recursive:true});
  writeFileSync(resolve(stage,'.vercel/project.json'),JSON.stringify(project,null,2)+'\n');
  console.log('Build ISM listo: '+stage+' (solo HTML, JS y configuración pública)');
}
const mode=process.argv[2];
if(mode==='build')build();
else if(mode==='deploy'){
  build();
  console.log('Publicación explícita: https://ism-portal-ventas.vercel.app/');
  const r=spawnSync('vercel',['deploy','--prod','--cwd',stage],{stdio:'inherit'});
  if(r.error)throw r.error;
  process.exitCode=r.status??1;
}else if(mode==='dev'){
  const port=Number(process.env.PORT||4177);
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const file=path==='/'?'index.html':path.slice(1);
    if(!['GET','HEAD'].includes(req.method)||!Object.hasOwn(files,file)){res.writeHead(404);return res.end();}
    try{
      const data=readFileSync(resolve(src,files[file]));
      res.writeHead(200,{'Content-Type':file.endsWith('.mjs')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(req.method==='HEAD'?undefined:data);
    }catch{res.writeHead(500);res.end('No se pudo leer el portal.');}
  });
  server.listen(port,'127.0.0.1',()=>console.log('ISM local: http://localhost:'+port));
}else throw new Error('Usa dev, build o deploy');
