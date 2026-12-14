import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import { randomBytes, createHash, scryptSync } from 'node:crypto';
import { createApi } from './api.mjs';
import { Problem } from './domain.mjs';

function json(data,status=200,headers=new Headers()) {
  headers.set('Cache-Control','private, no-store');
  headers.set('X-Content-Type-Options','nosniff');
  return Response.json(data,{status,headers});
}
function errorResponse(err) {
  if(err instanceof Problem)return json({error:err.message},err.status);
  console.error('Lumen API failure', err.name);
  return json({error:'Lumen no pudo completar la solicitud. Vuelve a intentarlo.'},500)
}

async function body(req,limit=1_900_000) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new Problem(415,'Se requiere JSON.');
  const chunks=[];
  let size=0;
  for await(const chunk of req.request.body||[]){
    size+=chunk.byteLength;
    if(size>limit)throw new Problem(413,'La solicitud supera el límite de esta instalación en línea.');
    chunks.push(chunk);
  }
  let data;
  try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new Problem(400,'Revisa los datos enviados.')}
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Problem(400,'Se esperaba un objeto JSON.');
  return data
}

// Adapt the synchronous statements used by the desktop app to a SQLite Durable Object.
function database(sql){
  return {
    exec(text){sql.exec(text).toArray()},
    prepare(text){
      return {
        get(...args){return sql.exec(text,...args).toArray()[0]},
        all(...args){return sql.exec(text,...args).toArray()},
        run(...args){
          sql.exec(text,...args).toArray();
          return {changes:sql.exec('SELECT changes() AS n').one().n}
        }
      }
    }
  }
}

function developerStorage(db,env) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cloud_sessions(id TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS cloud_meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS cloud_recovery_used(digest TEXT PRIMARY KEY);
  `);
  if(!db.prepare("SELECT 1 FROM cloud_meta WHERE k='revision'").get())
    db.prepare("INSERT INTO cloud_meta VALUES('revision',?)").run(randomBytes(32).toString('hex'));
  return {
    revisionKey: Buffer.from(db.prepare("SELECT v FROM cloud_meta WHERE k='revision'").get().v,'hex'),
    sessions:{
      get:id=>db.prepare('SELECT hash,expires FROM cloud_sessions WHERE id=?').get(id),
      set(id,{hash,expires}){
        db.prepare('DELETE FROM cloud_sessions WHERE expires<=?').run(Date.now());
        db.prepare('INSERT INTO cloud_sessions VALUES(?,?,?)').run(id,hash,expires)
      },
      delete:id=>db.prepare('DELETE FROM cloud_sessions WHERE id=?').run(id),
      clear:()=>db.exec('DELETE FROM cloud_sessions')
    },
    configure(db,gate){
      // Only the public SHA-256 verifier belongs in the deployment configuration.
      const fingerprint=env.LUMEN_ACTIVATION_SHA256;
      if(!gate()?.hash && /^[a-f0-9]{64}$/.test(fingerprint||'')){
        db.prepare('INSERT INTO developer_gate(id,activation) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET activation=excluded.activation WHERE hash IS NULL AND activation<>excluded.activation').run(fingerprint);
      }
      const code=env.LUMEN_RECOVERY_CODE?.trim().toUpperCase();
      if(gate()?.hash&&/^[0-9A-F]{32}$/.test(code||'')){
        const digest=createHash('sha256').update(code).digest('hex');
        if(db.prepare('INSERT OR IGNORE INTO cloud_recovery_used VALUES(?)').run(digest).changes){
          db.prepare('INSERT OR REPLACE INTO developer_recovery(id,digest,expires) VALUES(1,?,?)').run(digest,Date.now()+600000);
        }
      }
      return {filename:'LUMEN-CLOUD-ACTIVAR.txt',available:()=>true}
    }
  }
}

export class LumenStore extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    const db=database(ctx.storage.sql);
    const tx=fn=>ctx.storage.transactionSync(fn);
    this.handle=tx(()=>{
      db.exec('CREATE TABLE IF NOT EXISTS registration_keys(code TEXT PRIMARY KEY,digest TEXT NOT NULL,used_at INTEGER)');
      const cloud=developerStorage(db,env);
      return createApi({
        db,tx,cloud,body,send:(res,data,status)=>json(data,status,res.headers),
        derive:(password,salt,n,options)=>scryptSync(password,salt,n,options),
        secure:true,demo:false,mode:'cloud',installation:{id:'online'},installationLabel:'Lumen en línea'
      })
    })
  }

  async fetch(request){
    try{
      const url=new URL(request.url),headers=Object.fromEntries(request.headers);
      headers.host=url.host;
      if(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&headers.origin===url.origin)
        headers.origin='https://'+url.host;
      const req={request,method:request.method,headers,socket:{remoteAddress:request.headers.get('cf-connecting-ip')||'local'}};
      const res={headers:new Headers(),setHeader(k,v){this.headers.set(k,v)}};
      return await this.handle(req,res,url.pathname)
    }catch(err){return errorResponse(err)}
  }
}

const routes=new Map([['/','/index.html'],['/desarrolladores','/desarrolladores.html'],['/desarrolladores/','/desarrolladores.html'],['/comercial','/comercial.html']]);
const allowed=/^\/(?:(?:index|comercial|desarrolladores)\.html|(?:agenda|checkout|desarrolladores|empresa|lumen|lumi|prism|prisma)\.(?:js|css)|(?:lumi|lumen-claro|lumen-oscuro)\.png|lumen\.webp|icono\.svg|fonts\/(?:inter-[4567]00|instrument-italic)\.ttf)$/;
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(url.hostname)){
      url.protocol='https:';return Response.redirect(url.href,308)
    }
    if(url.pathname.startsWith('/api/')){
      if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)
        return json({error:'Origen de la solicitud inválido.'},403);
      try{
        return await env.LUMEN.getByName('installation-v1').fetch(request)
      }catch(err){
        console.error('Lumen storage unavailable',err.name);
        return json({error:'El servidor de Lumen no está disponible. Vuelve a intentarlo.'},503)
      }
    }
    url.pathname=routes.get(url.pathname)||url.pathname;
    if(!allowed.test(url.pathname)||!['GET','HEAD'].includes(request.method))return new Response('Página no encontrada.',{status:404});
    const response=await env.ASSETS.fetch(new Request(url,request));
    const headers=new Headers(response.headers);
    headers.set('X-Content-Type-Options','nosniff');
    headers.set('Referrer-Policy','no-referrer');
    headers.set('Cache-Control','no-cache');
    if(url.pathname.endsWith('.html')){
      const admin=url.pathname==='/desarrolladores.html';
      headers.set('Content-Security-Policy',admin
        ?"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        :"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    }
    return new Response(response.body,{status:response.status,headers})
  }
};

