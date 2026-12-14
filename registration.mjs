import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { credentialsId, Problem } from './domain.mjs';

const defaultFile = fileURLToPath(new URL('./datos/lumen.sqlite', import.meta.url));
const defaultDemoFile = fileURLToPath(new URL('./datos/lumen-compras-demo.sqlite', import.meta.url));
const hashKey = key => createHash('sha256').update(key).digest('hex');

export function openLumenDatabase({demo = false} = {}) {
  const main = resolve(process.env.LUMEN_DB || defaultFile);
  const filename = demo ? resolve(process.env.LUMEN_DEMO_DB || defaultDemoFile) : main;
  if (demo && [main,defaultFile].some(path => path.toLowerCase() === filename.toLowerCase())) {
    throw Error('La demostración necesita una base de datos separada de la instalación habitual.');
  }
  mkdirSync(dirname(filename), {recursive: true});
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS registration_keys (
      code TEXT PRIMARY KEY,
      digest TEXT NOT NULL,
      used_at INTEGER
    );
  `);
  return db;
}

export function issueRegistrationKey(db, companyCode) {
  const code = credentialsId(companyCode, 'el código de empresa');
  const key = randomBytes(24).toString('base64url');
  db.exec('BEGIN IMMEDIATE');
  try {
    const companiesExist = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='companies'").get();
    if (companiesExist && db.prepare('SELECT 1 FROM companies WHERE code=?').get(code)) {
      throw new Problem(409, 'Esta empresa ya está registrada. Usa sus credenciales de ingreso.');
    }
    db.prepare(`INSERT INTO registration_keys (code,digest) VALUES (?,?)
      ON CONFLICT(code) DO UPDATE SET digest=excluded.digest,used_at=NULL`).run(code, hashKey(key));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return {code, key};
}

export function registrationVerifier(db) {
  const lookup = db.prepare('SELECT 1 FROM registration_keys WHERE code=? AND digest=? AND used_at IS NULL');
  const consume = db.prepare('UPDATE registration_keys SET used_at=? WHERE code=? AND digest=? AND used_at IS NULL');
  const invalid = () => new Problem(403, 'La contraseña de registro es inválida o ya fue utilizada para este código de empresa.');
  return {
    verify(code, key) {
      if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(key.trim())) throw invalid();
      const digest = hashKey(key.trim());
      if (!lookup.get(code, digest)) throw invalid();
      return digest;
    },
    consume(code, digest) {
      if (!consume.run(Date.now(), code, digest).changes) throw invalid();
    }
  };
}
