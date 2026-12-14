import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function issueRecovery(db){
  const code=randomBytes(16).toString('hex').toUpperCase();
  db.exec('BEGIN IMMEDIATE');
  try{
    if(!db.prepare('SELECT 1 FROM developer_gate WHERE id=1 AND hash IS NOT NULL').get())
      throw Error('inactive');
    db.prepare('INSERT OR REPLACE INTO developer_recovery(id,digest,expires) VALUES(1,?,?)')
      .run(createHash('sha256').update(code).digest('hex'),Date.now()+600000);
    db.prepare('INSERT INTO developer_events(at,action) VALUES(?,?)').run(Date.now(),'Código de recuperación generado en el equipo');
    db.exec('COMMIT');
    return code.match(/.{4}/g).join('-');
  }catch(error){db.exec('ROLLBACK');throw error}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  let db;
  try{
    const demo=process.argv.includes('--demo');
    const file=(demo?process.env.LUMEN_DEMO_DB:process.env.LUMEN_DB)||
      fileURLToPath(new URL(demo?'./datos/lumen-compras-demo.sqlite':'./datos/lumen.sqlite',import.meta.url));
    if(!existsSync(file)||!process.stdout.isTTY)throw Error('setup');
    db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
    const code=issueRecovery(db);
    console.log(demo?'LUMEN | Compras de prueba':'LUMEN | Panel de desarrolladores');
    console.log('En Olvide mi contrasena, escribe este codigo privado de un solo uso.\n');
    console.log('  '+code+'\n');
    console.log('Vence en 10 minutos. No lo compartas. Cierra esta ventana al terminar.');
  }catch(e){
    console.error(e.message==='inactive'?'Activa primero el panel de desarrolladores.':'Abre Lumen actualizado en este equipo y vuelve a ejecutar RECUPERAR-PANEL.cmd.');
    process.exitCode=1;
  }finally{db?.close()}
}
