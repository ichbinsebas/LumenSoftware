import { setupAgenda } from './agenda.mjs';
import { setupDevelopers } from './desarrollo.mjs';
import { Problem, accents, checkState, createQuote, credentialsId, freshState, identifier, issueInvoice, label, roles, salesState, starts, themes } from './domain.mjs';
import { filterPlanData, mergePlanData, plans, setupCommerce } from './commerce.mjs';
import { Buffer } from 'node:buffer';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
function registrationVerifier(db) {
  const lookup = db.prepare('SELECT 1 FROM registration_keys WHERE code=? AND digest=? AND used_at IS NULL');
  const consume = db.prepare('UPDATE registration_keys SET used_at=? WHERE code=? AND digest=? AND used_at IS NULL');
  const invalid = () => new Problem(403, 'La contraseña de registro es inválida o ya fue utilizada para este código de empresa.');
  return {
    verify(code, key) {
      if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(key.trim())) throw invalid();
      const digest = createHash('sha256').update(key.trim()).digest('hex');
      if (!lookup.get(code, digest)) throw invalid();
      return digest;
    },
    consume(code, digest) {
      if (!consume.run(Date.now(), code, digest).changes) throw invalid();
    }
  };
}

export function createApi({db,tx,body,send,installation,secure,demo,mode,installationLabel,derive,cloud,initLocal}) {
const registration = registrationVerifier(db);
db.exec(`
  CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, rtn TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, company TEXT NOT NULL REFERENCES companies(id), username TEXT NOT NULL, name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'ventas')), hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    theme TEXT NOT NULL DEFAULT 'sistema', accent TEXT NOT NULL DEFAULT 'azul', start TEXT NOT NULL DEFAULT 'Inicio',
    UNIQUE(company, username)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY, context TEXT NOT NULL, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
  CREATE TABLE IF NOT EXISTS workspaces (company TEXT PRIMARY KEY REFERENCES companies(id), revision INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS operations (
    company TEXT NOT NULL REFERENCES companies(id), user TEXT NOT NULL REFERENCES users(id), request TEXT NOT NULL,
    type TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(company, user, request)
  );
`);
const commerce = setupCommerce(db);
const agenda = setupAgenda(db);
tx(() => db.exec(`
  CREATE TRIGGER IF NOT EXISTS companies_require_activation
  BEFORE INSERT ON companies
  WHEN NOT EXISTS (SELECT 1 FROM registration_keys WHERE code=NEW.code AND used_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM demo_orders WHERE company=NEW.id AND status='paid')
  BEGIN
    SELECT RAISE(ABORT, 'El registro de empresas requiere una clave autorizada o una licencia aprobada.');
  END;
  DROP TRIGGER IF EXISTS companies_require_registration;
`));
const lifetime = 12 * 60 * 60;

const digest = token => createHash('sha256').update(token).digest('hex');
const random = () => randomBytes(32).toString('base64url');
const cookieName = `${secure ? '__Host-lumen' : 'lumen'}_${mode}_${installation.id}`;
const previousCookieName = demo ? 'lumen_demo_session' : secure ? '__Host-lumen' : 'lumen_session';
const demoCookie = 'lumen_demo_purchase';
const cookie = (token, maxAge) => `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
const developers = setupDevelopers(db,{tx,body,send,hashPassword,mode,installationLabel,derive,cloud,initLocal});
const who = db.prepare(`SELECT u.*, c.name AS companyName, c.code, c.rtn, s.context, s.hash AS sessionHash, o.plan
  FROM sessions s JOIN users u ON u.id=s.user JOIN companies c ON c.id=u.company
  LEFT JOIN demo_orders o ON o.company=c.id
  WHERE s.hash=? AND s.expires>? AND u.active=1
    AND NOT EXISTS(SELECT 1 FROM license_blocks b WHERE b.company=u.company)
    AND NOT EXISTS(SELECT 1 FROM user_resets r WHERE r.user=u.id)`);
const getWorkspace = db.prepare('SELECT revision,data FROM workspaces WHERE company=?');
const updateWorkspace = db.prepare('UPDATE workspaces SET revision=revision+1,data=? WHERE company=?');
const operation = db.prepare('SELECT type,result FROM operations WHERE company=? AND user=? AND request=?');
const remember = db.prepare('INSERT INTO operations(company,user,request,type,result) VALUES (?,?,?,?,?)');
const userColumns = 'id,username,name,role,active';
const getUser = db.prepare(`SELECT ${userColumns} FROM users WHERE company=? AND id=?`);
const authAttempts = new Map();

function fail(status, message) {
  throw new Problem(status, message);
}

function checkedPassword(value) {
  if (typeof value !== 'string' || value.length < 10 || Buffer.byteLength(value) > 128) fail(400, 'Usa una contraseña de 10 caracteres o más y hasta 128 bytes.');
  return value;
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(checkedPassword(password), salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 128) return false;
  const [salt, expected] = (hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const computed = await derive(password, salt, 64);
  return timingSafeEqual(computed, Buffer.from(expected, 'hex')) && !!hash;
}

function rateLimit(address, action) {
  const now = Date.now();
  for (const [key, item] of authAttempts) if (item.until <= now) authAttempts.delete(key);
  const id = `${action}:${address}`;
  const entry = authAttempts.get(id) ?? {count: 0, until: now + 60_000};
  if (entry.count >= (action === 'login' ? 30 : 8) || (!authAttempts.has(id) && authAttempts.size >= 10000)) fail(429, 'Hay demasiados intentos. Espera un minuto.');
  entry.count++;
  authAttempts.set(id, entry);
}

function readToken(req, name) {
  const token = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.split('=')[1];
  return token && /^[\w-]{43}$/.test(token) ? token : null;
}

function session(req) {
  const token = readToken(req,cookieName);
  return token ? who.get(digest(token), Date.now()) : null;
}

function purchaseOwner(req) {
  const token = readToken(req,demoCookie);
  return token ? digest(token) : null;
}

function beginSession(req, res, userId, previous = session(req)) {
  const token = random();
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
  if (previous) db.prepare('DELETE FROM sessions WHERE hash=?').run(previous.sessionHash);
  const hash = digest(token);
  db.prepare('INSERT INTO sessions(hash,context,user,expires) VALUES (?,?,?,?)').run(hash,random(),userId,Date.now()+lifetime*1000);
  res.setHeader('Set-Cookie', cookie(token, lifetime));
  return who.get(hash,Date.now());
}

function previousSession(req) {
  if (readToken(req,cookieName)) return null;
  const token = readToken(req,previousCookieName);
  return token ? who.get(digest(token),Date.now()) : null;
}

function profile(user) {
  return {company: {id: user.company, code: user.code, name: user.companyName, rtn: user.rtn, plan: user.plan, demo},
    user: {id: user.id, username: user.username, name: user.name, role: user.role, theme: user.theme, accent: user.accent, start: user.start}, context: user.context};
}

function workspace(user) {
  const row = getWorkspace.get(user.company);
  const data = filterPlanData(JSON.parse(row.data),user.plan);
  return {revision: row.revision, data: user.role === 'admin' ? data : salesState(data)};
}

function admin(user) {
  if (user.role !== 'admin') fail(403, 'Esta función requiere el perfil Admin.');
}

function requireSameSession(req, user) {
  if (!user || req.headers['x-lumen-context'] !== user.context) fail(401, 'La sesión cambió o venció. Vuelve a ingresar.');
}

async function commercial(req,res,path) {
  if (req.method === 'GET' && path === '/api/comercial/config') return send(res,{demo,plans});
  if (!demo) fail(403,'La compra de prueba está desactivada. Abre el iniciador de la demostración.');
  if (req.method === 'POST' && path === '/api/comercial/pedidos') {
    rateLimit(req.socket.remoteAddress,'checkout');
    const input = await body(req);
    const previous = purchaseOwner(req);
    const token = previous ? null : random();
    const order = commerce.create(input.plan,previous ?? digest(token));
    if (token) res.setHeader('Set-Cookie',`${demoCookie}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${7 * 86400}`);
    return send(res,order,201);
  }
  const match = path.match(/^\/api\/comercial\/pedidos\/([a-f0-9-]{36})(\/resultado)?$/);
  if (!match) fail(404,'Compra no encontrada.');
  const owner = purchaseOwner(req);
  if (req.method === 'GET' && !match[2]) return send(res,commerce.status(match[1],owner));
  if (req.method === 'POST' && match[2]) return send(res,commerce.decide(match[1],owner,(await body(req)).outcome));
  fail(404,'Ruta de compra no encontrada.');
}

async function handle(req,res,path) {
  if (req.method === 'POST' && req.headers.origin !== `${secure ? 'https' : 'http'}://${req.headers.host}`) fail(403, 'Origen de la solicitud inválido.');
  if (path.startsWith('/api/desarrollo/')) return developers.handle(req,res,path);
  if (req.method==='POST' && path==='/api/renovar') {
    rateLimit(req.socket.remoteAddress,'renew');
    return send(res,await developers.renew(await body(req,2048)));
  }
  if (path.startsWith('/api/comercial/')) return commercial(req,res,path);
  const user = session(req);
  if (req.method === 'GET' && path === '/api/session') {
    const previous = user ? null : previousSession(req);
    const current = previous ? tx(() => beginSession(req,res,previous.id,previous)) : user;
    return send(res, {session: current ? profile(current) : null, registrationProtected: true,
      installation:{mode,label:installationLabel,origin:`${secure ? 'https' : 'http'}://${req.headers.host}`}});
  }

  if (req.method === 'POST') {
    if (path === '/api/login' || path === '/api/register') {
      rateLimit(req.socket.remoteAddress, path === '/api/login' ? 'login' : 'register');
      const input = await body(req);
      const code = credentialsId(input.code, 'el código de empresa');
      const username = credentialsId(input.username, 'el usuario');
      if (path === '/api/login') {
        const account = db.prepare('SELECT u.* FROM users u JOIN companies c ON c.id=u.company WHERE c.code=? AND u.username=? AND u.active=1').get(code, username);
        const valid=await verifyPassword(input.password, account?.hash);
        if (!account) fail(401, 'El código de empresa, el usuario o la contraseña no coinciden.');
        const temporary=tx(()=>{
          const current=db.prepare('SELECT active,hash FROM users WHERE id=?').get(account.id);
          if (!current?.active || current.hash!==account.hash) fail(401, 'El acceso cambió. Intenta ingresar de nuevo.');
          const reset=developers.validTemp(account.id,input.password);
          if(!valid&&!reset)fail(401,'El código de empresa, el usuario o la contraseña no coinciden.');
          if(developers.blocked(account.company))fail(403,'La licencia de esta empresa está cancelada. Contacta al responsable de Lumen.');
          if(reset)return true;
          beginSession(req,res,account.id,session(req) || previousSession(req));
          return false
        });
        if(temporary)return send(res,{passwordChangeRequired:true});
        return send(res, {});
      }
      const order = input.purchaseId;
      const consumingPurchase = order !== undefined;
      const owner = consumingPurchase ? purchaseOwner(req) : null;
      if (consumingPurchase && !demo) fail(403,'La activación de licencias de prueba está desactivada.');
      if (consumingPurchase) commerce.ready(order,owner);
      const grant = consumingPurchase ? null : registration.verify(code, input.registrationKey);
      const companyName = label(input.companyName, 100, 'el nombre de la empresa');
      const rtn = label(input.rtn ?? '', 30, 'el RTN', true);
      const name = label(input.name, 80, 'el nombre del administrador');
      const hash = await hashPassword(input.password);
      const id = randomUUID();
      const company = randomUUID();
      tx(() => {
        if (consumingPurchase) commerce.claim(order,owner,company);
        else registration.consume(code, grant);
        if (db.prepare('SELECT 1 FROM companies WHERE code=?').get(code)) fail(409, 'El código de empresa ya está ocupado.');
        db.prepare('INSERT INTO companies VALUES (?,?,?,?)').run(company, code, companyName, rtn);
        db.prepare('INSERT INTO users(id,company,username,name,role,hash) VALUES (?,?,?,?,?,?)').run(id, company, username, name, 'admin', hash);
        db.prepare('INSERT INTO workspaces(company,data) VALUES (?,?)').run(company, JSON.stringify(freshState()));
        beginSession(req,res,id,session(req) || previousSession(req));
      });
      return send(res, {}, 201);
    }
  }

  requireSameSession(req, user);
  if (req.method==='GET' && path==='/api/vigencia') return send(res,{ok:true});
  if (req.method === 'GET' && path === '/api/agenda') return send(res, agenda.read(user));
  if (req.method === 'GET' && path === '/api/workspace') return send(res, workspace(user));
  if (req.method === 'GET' && path === '/api/users') {
    admin(user);
    return send(res, {users: db.prepare(`SELECT ${userColumns} FROM users WHERE company=? ORDER BY active DESC, name COLLATE NOCASE, username`).all(user.company)});
  }
  if (req.method !== 'POST') fail(404, 'Ruta no encontrada.');
  const input = await body(req);
  const current = session(req);
  requireSameSession(req, current);
  return write(req, res, path, input, current);
}

async function write(req, res, path, input, user) {
  if (path === '/api/agenda') return send(res,tx(() => agenda.write(user,input)));
  if (path === '/api/logout') {
    db.prepare('DELETE FROM sessions WHERE hash=?').run(user.sessionHash);
    res.setHeader('Set-Cookie', cookie('', 0));
    return send(res, {});
  }
  if (path === '/api/profile') {
    const name = label(input.name, 80, 'tu nombre');
    if (!themes.includes(input.theme) || !accents.includes(input.accent) || !starts.includes(input.start) || (user.role === 'ventas' && input.start === 'Inicio')) fail(400, 'Selecciona preferencias válidas.');
    db.prepare('UPDATE users SET name=?,theme=?,accent=?,start=? WHERE id=?').run(name, input.theme, input.accent, input.start, user.id);
    return send(res, {session: profile({...user, name, theme: input.theme, accent: input.accent, start: input.start})});
  }
  if (path === '/api/password') {
    if (!(await verifyPassword(input.current, user.hash))) fail(400, 'La contraseña actual no coincide.');
    const hash = await hashPassword(input.password);
    const current = session(req);
    requireSameSession(req, current);
    if (current.hash !== user.hash) fail(409, 'La contraseña cambió. Vuelve a ingresar.');
    tx(() => {
      db.prepare('UPDATE users SET hash=? WHERE id=?').run(hash, user.id);
      db.prepare('DELETE FROM sessions WHERE user=? AND hash<>?').run(user.id, user.sessionHash);
    });
    return send(res, {});
  }
  if (path === '/api/company') {
    admin(user);
    const companyName = label(input.name, 100, 'el nombre de la empresa');
    const rtn = label(input.rtn ?? '', 30, 'el RTN', true);
    db.prepare('UPDATE companies SET name=?,rtn=? WHERE id=?').run(companyName, rtn, user.company);
    return send(res, {session: profile({...user, companyName, rtn})});
  }
  if (path === '/api/users/create' || path === '/api/users/update') {
    admin(user);
    const creating = path.endsWith('/create');
    const name = label(input.name, 80, 'el nombre');
    const {role} = input;
    if (!roles.includes(role)) fail(400, 'Selecciona Admin o Ventas.');
    const hash = creating || input.password ? await hashPassword(input.password) : null;
    const current = session(req);
    requireSameSession(req, current);
    admin(current);
    if (creating) {
      const username = credentialsId(input.username, 'el usuario');
      if (db.prepare('SELECT 1 FROM users WHERE company=? AND username=?').get(user.company, username)) fail(409, 'Ese usuario ya existe en esta empresa.');
      db.prepare('INSERT INTO users(id,company,username,name,role,hash,start) VALUES (?,?,?,?,?,?,?)').run(randomUUID(), user.company, username, name, role, hash, role === 'ventas' ? 'Facturación' : 'Inicio');
    } else {
      if (typeof input.id !== 'string' || typeof input.active !== 'boolean') fail(400, 'Revisa los datos del usuario.');
      tx(() => {
        const target = getUser.get(user.company, input.id);
        if (!target) fail(404, 'Usuario no encontrado en esta empresa.');
        const active = Number(input.active);
        if (target.id === user.id && (role !== 'admin' || !active)) fail(400, 'Pide a otro administrador que cambie tu acceso.');
        if (target.active && target.role === 'admin' && (!active || role !== 'admin')) {
          const {count} = db.prepare("SELECT COUNT(*) AS count FROM users WHERE company=? AND role='admin' AND active=1").get(user.company);
          if (count <= 1) fail(400, 'La empresa necesita al menos un administrador activo.');
        }
        db.prepare("UPDATE users SET name=?,role=?,active=?,hash=COALESCE(?,hash),start=CASE WHEN ?='ventas' AND start='Inicio' THEN 'Facturación' ELSE start END WHERE company=? AND id=?").run(name, role, active, hash, role, user.company, target.id);
        if (!active || role !== target.role || hash) db.prepare('DELETE FROM sessions WHERE user=? AND hash<>?').run(target.id, target.id === user.id ? user.sessionHash : '');
      });
    }
    return send(res, {session: profile(session(req))});
  }
  if (path === '/api/workspace' || path === '/api/import') {
    admin(user);
    const data = checkState(input.data);
    tx(() => {
      const old = getWorkspace.get(user.company);
      if (input.revision !== old.revision) fail(409, 'Los datos cambiaron en otra sesión. Actualiza y vuelve a intentar.');
      if (path === '/api/import' && old.revision !== 0) fail(409, 'Importa el respaldo en una empresa sin operaciones registradas.');
      updateWorkspace.run(JSON.stringify(mergePlanData(JSON.parse(old.data),data,user.plan)), user.company);
    });
    return send(res, workspace(user));
  }
  if (path === '/api/quotes' || path === '/api/invoices') {
    if (typeof input.request !== 'string' || !identifier.test(input.request)) fail(400, 'El identificador de operación no es válido.');
    const id = tx(() => {
      const existing = operation.get(user.company, user.id, input.request);
      if (existing) {
        if (existing.type !== path) fail(409, 'La operación ya se registró con otro tipo de documento.');
        return existing.result;
      }
      const row = getWorkspace.get(user.company);
      if (input.revision !== row.revision) fail(409, 'Los datos cambiaron en otra sesión. Actualiza el formulario e intenta de nuevo.');
      const data = JSON.parse(row.data);
      const create = path === '/api/invoices' ? issueInvoice : createQuote;
      const result = create(data, input, user);
      updateWorkspace.run(JSON.stringify(data), user.company);
      remember.run(user.company, user.id, input.request, path, result);
      return result;
    });
    return send(res, {...workspace(user), id}, 201);
  }
  fail(404, 'Ruta no encontrada.');
}

return handle;
}
