import { randomBytes, createHash, createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { dirname, basename, join } from 'node:path';
import { existsSync, writeFileSync, readFileSync, lstatSync } from 'node:fs';
import { credentialsId, Problem } from './domain.mjs';

const derive = promisify(scrypt);
const kdf = { N:32768, r:8, p:3, maxmem:64*1024*1024 };
const digest = value=>createHash('sha256').update(value).digest('hex');
const equal = (a,b)=>typeof a==='string' && typeof b==='string' && a.length===64 && b.length===64 &&
  /^[0-9a-f]{64}$/.test(a) && /^[0-9a-f]{64}$/.test(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const random = (n=32)=>randomBytes(n).toString('base64url');
const guard = (ok,status,msg)=>{if(!ok)throw new Problem(status,msg)};
const ttl = 15*60000;
const resetTtl = 30*60000;
const stale = 'Los datos cambiaron. Actualiza el panel y vuelve a intentarlo.';

async function protect(secret) {
  guard(typeof secret==='string'&&secret.trim().length>=14&&Buffer.byteLength(secret)<=128,400,
    'Elige una contraseña de al menos 14 caracteres y hasta 128 bytes.');
  const salt=randomBytes(16).toString('hex');
  return salt+':'+(await derive(secret,salt,32,kdf)).toString('hex');
}
async function matches(secret,hash) {
  if(!hash||typeof secret!=='string'||Buffer.byteLength(secret)>128)return false;
  const [salt,stored]=hash.split(':');
  return equal(stored,(await derive(secret,salt,32,kdf)).toString('hex'));
}

export function setupDevelopers(db,{tx,body,send,hashPassword,mode,installationLabel}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS developer_gate (
      id INTEGER PRIMARY KEY CHECK(id=1), hash TEXT, activation TEXT,
      CHECK ((hash IS NULL) <> (activation IS NULL))
    );
    CREATE TABLE IF NOT EXISTS license_blocks (
      company TEXT PRIMARY KEY REFERENCES companies(id), blocked_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS developer_recovery (
      id INTEGER PRIMARY KEY CHECK(id=1), digest TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS developer_recovery_clear AFTER UPDATE OF hash ON developer_gate
    BEGIN DELETE FROM developer_recovery; END;
    CREATE TABLE IF NOT EXISTS user_resets (
      user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, digest TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS developer_events (
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL, code TEXT, username TEXT
    );
    CREATE TRIGGER IF NOT EXISTS reset_guard
    AFTER UPDATE OF hash, role, active ON users
    WHEN OLD.hash<>NEW.hash OR OLD.role<>NEW.role OR OLD.active<>NEW.active
    BEGIN DELETE FROM user_resets WHERE user=OLD.id; END;
  `);
  const gate=()=>db.prepare('SELECT hash,activation FROM developer_gate WHERE id=1').get();
  const file=db.prepare("PRAGMA database_list").all().find(x=>x.name==='main').file;
  const filename=basename(file)==='lumen.sqlite'?'ACTIVAR-PANEL.txt':basename(file)+'.activar-panel.txt';
  const keyPath=join(dirname(file),filename);
  // La llave solo se crea en la carpeta privada de la base. El sitio nunca la sirve.
  function initGate(){
    if(!file||gate()?.hash)return;
    tx(()=>{
      const g=gate();
      if(g?.hash)return;
      if(existsSync(keyPath)){
        const stat=lstatSync(keyPath);
        guard(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=100,409,'Revisa el archivo de activación.');
        const key=readFileSync(keyPath,'utf8').trim();
        if(g&&equal(digest(key),g.activation))return;
        throw new Problem(409,'Ya existe una llave de otra instalación. Resguárdala con su base anterior y reinicia Lumen.');
      }
      const key=random();
      writeFileSync(keyPath,key+'\r\n',{mode:0o600,flag:'wx'});
      db.prepare(`INSERT INTO developer_gate(id,activation) VALUES(1,?)
        ON CONFLICT(id) DO UPDATE SET activation=excluded.activation WHERE hash IS NULL`).run(digest(key));
    });
  }
  try{initGate()}catch{console.warn('No se pudo preparar la llave de desarrolladores. Revisa los permisos de la carpeta de datos.')}
  const sessions=new Map(),attempts=new Map(),revisionKey=randomBytes(32);
  const stamp=values=>createHmac('sha256',revisionKey).update(JSON.stringify(values)).digest('hex');
  const accountMark=u=>stamp([u.id,u.company,u.username,u.hash,u.role,u.active]);
  const keyMark=k=>stamp([k.code,k.digest]);
  const log=(action,code=null,username=null)=>{
    db.prepare('INSERT INTO developer_events(at,action,code,username) VALUES(?,?,?,?)').run(Date.now(),action,code,username);
    db.prepare('DELETE FROM developer_events WHERE id <= (SELECT max(id)-500 FROM developer_events)').run();
  };
  function attempt(addr){
    const now=Date.now();
    for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
    const a=attempts.get(addr)||{count:0,until:now+60000};
    guard(a.count<6 && attempts.size<500,429,'Espera un minuto para volver a intentarlo.');
    a.count++;attempts.set(addr,a);
  }
  function registerSession(hash){
    const token=random(),id=digest(token),expires=Date.now()+ttl;
    sessions.set(id,{hash,expires});
    setTimeout(()=>sessions.delete(id),ttl).unref();
    return {token,ttl};
  }
  function authorized(id){
    const s=sessions.get(id);
    guard(s&&s.expires>Date.now()&&s.hash===gate()?.hash,401,'El panel se bloqueó. Vuelve a ingresar.');
    return s
  }
  const blocked=company=>!!db.prepare('SELECT 1 FROM license_blocks WHERE company=?').get(company);
  function directory(){
    const companies=db.prepare(`SELECT c.id,c.code,c.name,o.plan,b.blocked_at AS blockedAt
      FROM companies c LEFT JOIN demo_orders o ON o.company=c.id
      LEFT JOIN license_blocks b ON b.company=c.id ORDER BY c.name COLLATE NOCASE,c.code`).all();
    const users=db.prepare(`SELECT u.id,u.username,u.name,u.company,u.role,u.active,u.hash,r.expires AS resetUntil
      FROM users u LEFT JOIN user_resets r ON r.user=u.id ORDER BY u.active DESC,u.name COLLATE NOCASE`).all()
      .map(u=>({id:u.id,company:u.company,username:u.username,name:u.name,role:u.role,active:!!u.active,
        resetUntil:u.resetUntil,revision:accountMark(u)}));
    const codes=db.prepare(`SELECT k.code,k.digest FROM registration_keys k WHERE k.used_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM companies c WHERE k.code=c.code) ORDER BY k.code`).all()
      .map(k=>({code:k.code,revision:keyMark(k)}));
    const events=db.prepare('SELECT at,action,code,username FROM developer_events ORDER BY id DESC LIMIT 60').all();
    return {companies,users,codes,events};
  }
  function issueCode(input){
    const code=typeof input.code==='string'&&input.code.trim()?
      credentialsId(input.code,'el código de empresa'):'lum-'+randomBytes(5).toString('hex');
    guard(!db.prepare('SELECT 1 FROM companies WHERE code=?').get(code),409,'Este código ya pertenece a una empresa.');
    const key=random(24);
    guard(db.prepare('INSERT OR IGNORE INTO registration_keys(code,digest) VALUES(?,?)').run(code,digest(key)).changes===1,
      409,'El código ya está reservado. Elige otro o revoca la invitación anterior.');
    log('Código generado',code);
    return {code,key};
  }
  function revokeCode(input){
    const code=credentialsId(input.code,'el código de empresa');
    const row=db.prepare('SELECT code,digest FROM registration_keys WHERE code=? AND used_at IS NULL').get(code);
    guard(row&&equal(input.revision,keyMark(row)),409,stale);
    db.prepare('DELETE FROM registration_keys WHERE code=? AND used_at IS NULL').run(code);
    log('Código revocado',code);return {ok:true}
  }
  function companyOf(input){
    guard(typeof input.company==='string'&&typeof input.code==='string',400,'Selecciona la empresa.');
    const row=db.prepare('SELECT id,code FROM companies WHERE id=? AND code=?').get(input.company,input.code);
    guard(row,404,'No se encontró esa empresa.');return row
  }
  function license(input){
    const c=companyOf(input);
    guard(typeof input.cancel==='boolean',400,'Selecciona la acción de licencia.');
    const block=db.prepare('SELECT blocked_at FROM license_blocks WHERE company=?').get(c.id);
    guard((block?.blocked_at??null)===input.previous&&!!block!==input.cancel,409,stale);
    if(input.cancel){
      db.prepare('INSERT INTO license_blocks(company,blocked_at) VALUES(?,?)').run(c.id,Date.now());
      db.prepare('DELETE FROM sessions WHERE user IN (SELECT id FROM users WHERE company=?)').run(c.id);
      db.prepare('UPDATE user_resets SET expires=0 WHERE user IN (SELECT id FROM users WHERE company=?)').run(c.id);
    }else db.prepare('DELETE FROM license_blocks WHERE company=?').run(c.id);
    log(input.cancel?'Licencia cancelada':'Licencia reactivada',c.code);
    return {ok:true}
  }
  function reset(input,disabledHash){
    const c=companyOf(input);
    guard(!blocked(c.id),409,'Reactiva la licencia antes de restablecer el acceso.');
    guard(typeof input.user==='string',400,'Selecciona una cuenta.');
    const u=db.prepare('SELECT * FROM users WHERE company=? AND id=? AND active=1').get(c.id,input.user);
    guard(u&&equal(input.revision,accountMark(u)),409,stale);
    const temporary='LU-'+random(18),expires=Date.now()+resetTtl;
    db.prepare('UPDATE users SET hash=? WHERE id=?').run(disabledHash,u.id);
    db.prepare('DELETE FROM sessions WHERE user=?').run(u.id);
    db.prepare('INSERT OR REPLACE INTO user_resets(user,digest,expires) VALUES(?,?,?)').run(u.id,digest(temporary),expires);
    log('Clave temporal emitida',c.code,u.username);
    return {code:c.code,username:u.username,temporary,expires};
  }
  const validTemp=(uid,secret)=>typeof secret==='string'&&/^LU-[a-zA-Z0-9_-]{24}$/.test(secret)&&
    equal(digest(secret),db.prepare('SELECT digest FROM user_resets WHERE user=? AND expires>?').get(uid,Date.now())?.digest);
  async function renew(input){
    const code=credentialsId(input.code,'el código de empresa'),username=credentialsId(input.username,'el usuario');
    function check(){
      const u=db.prepare(`SELECT u.id,u.company FROM users u JOIN companies c ON c.id=u.company
        WHERE c.code=? AND u.username=? AND u.active=1`).get(code,username);
      guard(u&&!blocked(u.company)&&validTemp(u.id,input.temporary),403,'La clave temporal venció o ya no es válida. Solicita otra al responsable de Lumen.');
      return u
    }
    const account=check();
    guard(input.password!==input.temporary,400,'Elige una nueva contraseña personal distinta de la clave temporal.');
    const hash=await hashPassword(input.password);
    return tx(()=>{
      const current=check();
      guard(current.id===account.id,409,stale);
      db.prepare('DELETE FROM user_resets WHERE user=?').run(current.id);
      db.prepare('UPDATE users SET hash=? WHERE id=?').run(hash,current.id);
      db.prepare('DELETE FROM sessions WHERE user=?').run(current.id);
      log('Contraseña renovada',code,username);
      return {ok:true}
    })
  }
  async function handle(req,res,path){
    const route=path.slice('/api/desarrollo/'.length);
    const addr=req.socket.remoteAddress;
    if(req.method==='GET'&&route==='estado'){
      const g=gate();
      return send(res,{configured:!!g?.hash,ready:!!g?.hash||!!g?.activation&&existsSync(keyPath),filename,mode,label:installationLabel})
    }
    if(req.method==='POST'&&route==='recuperar'){
      attempt(addr);
      const input=await body(req,2048);
      const code=typeof input.code==='string'?input.code.replace(/[\s-]/g,'').toUpperCase():'';
      const invalid='Código inválido, vencido o ya utilizado. Genera otro en el equipo de Lumen.';
      const ticket=digest(code),previous=gate()?.hash;
      guard(previous&&/^[A-F0-9]{32}$/.test(code)&&equal(ticket,
        db.prepare('SELECT digest FROM developer_recovery WHERE expires>?').get(Date.now())?.digest),403,invalid);
      guard(typeof input.secret==='string'&&input.secret.replace(/[\s-]/g,'').toUpperCase()!==code,400,'Usa una contraseña distinta del código.');
      const hash=await protect(input.secret);
      guard(!await matches(input.secret,previous),400,'Elige una contraseña distinta de la anterior.');
      tx(()=>{
        guard(db.prepare('DELETE FROM developer_recovery WHERE digest=? AND expires>?').run(ticket,Date.now()).changes===1,403,invalid);
        guard(db.prepare('UPDATE developer_gate SET hash=? WHERE id=1 AND hash=?').run(hash,previous).changes===1,409,stale);
        log('Contraseña del panel recuperada');
      });
      sessions.clear();attempts.delete(addr);
      return send(res,{ok:true})
    }
    if(req.method==='POST'&&(route==='activar'||route==='ingresar')){
      attempt(addr);
      const input=await body(req,2048);
      let hash;
      if(route==='activar'){
        const g=gate();
        guard(g?.activation,409,'El panel ya está configurado o la llave no está disponible.');
        guard(typeof input.key==='string'&&equal(digest(input.key.trim()),g.activation),403,'La llave de activación no corresponde a esta instalación.');
        guard(input.secret!==input.key.trim(),400,'Elige una contraseña diferente de la llave de activación.');
        hash=await protect(input.secret);
        tx(()=>{
          guard(db.prepare('UPDATE developer_gate SET hash=?,activation=NULL WHERE id=1 AND activation=? AND hash IS NULL').run(hash,g.activation).changes===1,409,stale);
          log('Panel activado')
        })
      }else{
        hash=gate()?.hash;
        guard(await matches(input.secret,hash)&&gate()?.hash===hash,403,'Contraseña de desarrolladores incorrecta.');
        log('Acceso al panel')
      }
      attempts.delete(addr);
      return send(res,registerSession(hash));
    }
    const id=digest(req.headers['x-lumen-developer']||'');
    authorized(id);
    if(req.method==='GET'&&route==='directorio')return send(res,directory());
    if(req.method==='POST'&&route==='salir'){sessions.delete(id);return send(res,{ok:true})}
    guard(req.method==='POST'&&['codigo','revocar','licencia','restablecer','clave'].includes(route),404,'Opción no encontrada.');
    const input=await body(req,2048);
    const current=authorized(id);
    attempt(addr);
    guard(await matches(input.secret,current.hash),403,'Confirma tu contraseña de desarrolladores.');
    attempts.delete(addr);
    const hash=route==='restablecer'?await hashPassword(random()):route==='clave'?await protect(input.next):null;
    const data=tx(()=>{
      authorized(id);
      if(route==='codigo')return issueCode(input);
      if(route==='revocar')return revokeCode(input);
      if(route==='licencia')return license(input);
      if(route==='restablecer')return reset(input,hash);
      guard(input.secret!==input.next,400,'Elige una contraseña nueva.');
      db.prepare('UPDATE developer_gate SET hash=? WHERE id=1').run(hash);
      log('Contraseña del panel cambiada');return {ok:true};
    });
    if(route==='clave')sessions.clear();
    return send(res,data)
  }
  return {handle,blocked,validTemp,renew};
}
