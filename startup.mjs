import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';

const probePath = '/api/lumen-instance';

export function localStartup(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS lumen_startup (
    id INTEGER PRIMARY KEY CHECK (id=1), secret TEXT NOT NULL, port INTEGER
  )`);
  db.prepare('INSERT OR IGNORE INTO lumen_startup (id,secret) VALUES (1,?)').run(randomBytes(32).toString('hex'));
  const {secret} = db.prepare('SELECT secret FROM lumen_startup WHERE id=1').get();

  const derive = purpose => createHmac('sha256',secret).update(purpose).digest('hex');
  const proof = nonce => derive(`lumen-startup-v2:${nonce}`);
  return {
    id: derive('lumen-installation-id').slice(0,24),
    reply(req, res, path) {
      if (req.method !== 'GET' || path !== probePath) return false;
      const nonce = req.headers['x-lumen-nonce'];
      if (typeof nonce !== 'string' || !/^[a-f0-9]{48}$/.test(nonce)) {
        res.writeHead(404);
      } else {
        res.writeHead(204, {'Cache-Control':'no-store','X-Lumen-Proof':proof(nonce)});
      }
      res.end();
      return true;
    },
    find(port) {
      const nonce = randomBytes(24).toString('hex');
      const expected = proof(nonce);
      return new Promise(resolve => {
        const req = http.get({host:'127.0.0.1',port,path:probePath,headers:{'X-Lumen-Nonce':nonce},agent:false}, res => {
          res.resume();
          resolve(res.statusCode === 204 && res.headers['x-lumen-proof'] === expected);
        });
        const deadline = setTimeout(() => req.destroy(), 500);
        req.once('error', () => resolve(false));
        req.once('close', () => clearTimeout(deadline));
      });
    },
    previousPort() {
      return db.prepare('SELECT port FROM lumen_startup WHERE id=1').get().port;
    },
    remember(port) {
      db.prepare('UPDATE lumen_startup SET port=? WHERE id=1').run(port);
    }
  };
}

function listen(server, host, port) {
  return new Promise((resolve,reject) => {
    function failed(error) {
      server.off('listening', ready);
      reject(error);
    }
    function ready() {
      server.off('error', failed);
      resolve(server.address().port);
    }
    server.once('listening', ready);
    server.once('error', failed);
    server.listen(port,host);
  });
}

export async function startListening(server, {host,port,automatic,local}) {
  if (!automatic) {
    try { return {port:await listen(server,host,port), reused:false}; }
    catch (error) {
      if (error.code === 'EADDRINUSE' && local && await local.find(port)) return {port,reused:true};
      if (error.code === 'EADDRINUSE') throw Error(`El puerto configurado ${port} está ocupado. Cambia LUMEN_PORT o inicia en modo automático.`);
      throw error;
    }
  }

  const recent = local.previousPort();
  const choices = new Set([recent, ...Array.from({length:10},(_,index) => port + index), 0]);
  choices.delete(null);
  for (const candidate of choices) {
    try {
      const actual = await listen(server,host,candidate);
      local.remember(actual);
      return {port:actual,reused:false};
    } catch (error) {
      if (!['EADDRINUSE','EACCES'].includes(error.code) || candidate === 0) throw error;
      if (await local.find(candidate)) {
        local.remember(candidate);
        return {port:candidate,reused:true};
      }
    }
  }
}
