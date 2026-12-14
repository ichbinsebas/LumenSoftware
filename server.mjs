import http from 'node:http';
import https from 'node:https';
import { createHash, randomBytes, scrypt } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFileSync, existsSync,writeFileSync,lstatSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { openLumenDatabase } from './registration.mjs';
import { localStartup, startListening } from './startup.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const host = process.env.LUMEN_HOST || '127.0.0.1';
const demo = process.env.LUMEN_COMMERCE_DEMO === '1';
const port = Number(process.env.LUMEN_PORT || (demo ? 8790 : 8787));
const cert = process.env.LUMEN_TLS_CERT;
const key = process.env.LUMEN_TLS_KEY;
const secure = Boolean(cert && key);
const loopback = !secure && host === '127.0.0.1';
const automatic = loopback && !process.env.LUMEN_PORT;
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('LUMEN_PORT debe ser un número de puerto válido.');
if ((cert && !key) || (!cert && key) || (!secure && host !== '127.0.0.1')) {
  throw Error('Para habilitar el acceso desde otros equipos, configura LUMEN_TLS_CERT y LUMEN_TLS_KEY con un certificado HTTPS.');
}
if (demo && !loopback) throw Error('Las compras de prueba están disponibles solo en 127.0.0.1.');

const db = openLumenDatabase({demo});
import { createApi } from './api.mjs';
import { Problem } from './domain.mjs';

function initLocal({gate,digest,equal,guard,random}) {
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
  return {filename,available:()=>existsSync(keyPath)};
}
function fail(status,message){throw new Problem(status,message)}
const installation = localStartup(db);
const local = loopback ? installation : null;
const mode = demo ? 'demo' : 'habitual';
const installationLabel = process.env.LUMEN_INSTALLATION_LABEL?.trim().slice(0,65)
  || `Copia ${installation.id.slice(0,6).toUpperCase()}`;

const api=createApi({db,tx,body,send,installation,secure,demo,mode,installationLabel,derive:promisify(scrypt),initLocal});
function tx(handler) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = handler();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function send(res, data, status = 200) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(data));
}

async function body(req, limit = 30_000_000) {
  const type = req.headers['content-type']?.split(';')[0];
  if (type !== 'application/json') fail(415, 'Se requiere un cuerpo JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      fail(413, limit===30_000_000?'El archivo supera el límite de 30 MB.':'La solicitud es demasiado grande.');
    }
    chunks.push(chunk);
  }
  let input;
  try { input = JSON.parse(Buffer.concat(chunks)); }
  catch { fail(400, 'El contenido JSON no es válido.'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'Se esperaba un objeto JSON.');
  return input;
}

const assets = new Map([
  ['/desarrolladores', ['desarrolladores.html', 'text/html']],
  ['/desarrolladores/', ['desarrolladores.html', 'text/html']],
  ['/desarrolladores.js', ['desarrolladores.js', 'text/javascript']],
  ['/desarrolladores.css', ['desarrolladores.css', 'text/css']],
  ['/lumen-claro.png', ['lumen-claro.png', 'image/png']],
  ['/lumen-oscuro.png', ['lumen-oscuro.png', 'image/png']],
  ['/prism.js', ['prism.js', 'text/javascript']],
  ['/prisma.js', ['prisma.js', 'text/javascript']],
  ['/prisma.css', ['prisma.css', 'text/css']],
  ['/agenda.js', ['agenda.js', 'text/javascript']],
  ['/lumi.js', ['lumi.js', 'text/javascript']],
  ['/lumi.css', ['lumi.css', 'text/css']],
  ['/agenda.css', ['agenda.css', 'text/css']],
  ['/lumi.png', ['lumi.png', 'image/png']],
  ['/icono.svg', ['icono.svg', 'image/svg+xml']],
  ['/fonts/inter-400.ttf', ['fonts/inter-400.ttf', 'font/ttf']],
  ['/fonts/inter-500.ttf', ['fonts/inter-500.ttf', 'font/ttf']],
  ['/fonts/inter-600.ttf', ['fonts/inter-600.ttf', 'font/ttf']],
  ['/fonts/inter-700.ttf', ['fonts/inter-700.ttf', 'font/ttf']],
  ['/fonts/instrument-italic.ttf', ['fonts/instrument-italic.ttf', 'font/ttf']],
  ['/', ['index.html', 'text/html']], ['/empresa.js', ['empresa.js', 'text/javascript']],
  ['/empresa.css', ['empresa.css', 'text/css']], ['/lumen.js', ['lumen.js', 'text/javascript']],
  ['/lumen.webp', ['lumen.webp', 'image/webp']], ['/comercial', ['comercial.html', 'text/html']],
  ['/checkout.js', ['checkout.js', 'text/javascript']]
]);

async function handle(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (!secure && !/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host ?? '')) fail(403, 'Abre LUMEN desde 127.0.0.1.');
  if (req.method === 'GET' && assets.has(path)) {
    const [file, type] = assets.get(path);
    const payload = readFileSync(join(root, 'public', file));
    if (file==='desarrolladores.html') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Cross-Origin-Opener-Policy','same-origin');
    }
    res.writeHead(200, {'Content-Type': /^(?:image|font)\//.test(type) ? type : `${type}; charset=utf-8`, 'Cache-Control': 'no-cache'});
    res.end(payload);
    return;
  }
  if (!path.startsWith('/api/')) fail(404, 'Página no encontrada.');
  if (local?.reply(req,res,path)) return;
  return api(req,res,path);
}

const listener = (req, res) => void handle(req, res).catch(error => {
  if (res.headersSent) return res.end();
  if (!(error instanceof Problem)) console.error(error);
  send(res, {error: error instanceof Problem ? error.message : 'Ocurrió un error. Intenta nuevamente.'}, error instanceof Problem ? error.status : 500);
});
export const server = secure ? https.createServer({cert: readFileSync(cert), key: readFileSync(key)}, listener) : http.createServer(listener);
let databaseOpen = true;
function closeDatabase() {
  if (!databaseOpen) return;
  databaseOpen = false;
  db.close();
}
server.once('close',closeDatabase);
function stop() {
  if (server.listening) server.close();
  else closeDatabase();
}
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
void startListening(server,{host,port,automatic,local}).then(started => {
  const url = `${secure ? 'https' : 'http'}://${host}:${started.port}/`;
  if (started.reused) console.log(`LUMEN ya está abierto en ${url}`);
  else {
    if (automatic && started.port !== port) console.log(`LUMEN está usando el puerto alternativo ${started.port}.`);
    console.log(`LUMEN listo en ${url}`);
  }
  console.log(`Instalación: ${demo ? 'Demo de compras' : 'LUMEN habitual'} · ${installationLabel}`);
  const shop = `${url}comercial#planes`;
  const target = demo && !process.argv.includes('--ingresar') ? shop : url;
  if (demo) console.log(`Tienda de prueba: ${shop}`);
  if (loopback && process.platform === 'win32' && !demo && process.argv.includes('--mascota')) {
    if (started.reused) console.log('Para mostrar la mascota de escritorio, cierra la consola de Lumen que estaba abierta e inicia LUMEN CON LUMI.');
    else import('./desktop.mjs').then(({launchPet})=>launchPet(started.port)).catch(()=>{
      console.warn('No se pudo abrir la mascota de escritorio. Puedes usar Lumi dentro de Lumen.');
    });
  }
  if (process.platform === 'win32' && process.argv.includes('--abrir') && host === '127.0.0.1') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', target], {windowsHide: true}, error => {
      if (error) console.log(`Abre esta dirección en tu navegador: ${target}`);
    });
  }
  if (started.reused) closeDatabase();
}).catch(error => {
  console.error(`LUMEN no pudo iniciar. ${error.message}`);
  stop();
  process.exitCode = 1;
});
