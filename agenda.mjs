import { randomUUID } from 'node:crypto';
import { Problem } from './domain.mjs';

const MAX_ITEMS = 1500;
const MAX_HISTORY = 100;

function check(ok, message) {
  if (!ok) throw new Problem(400, message);
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function plainText(value, length, required, message) {
  check(typeof value === 'string' && value.length <= length && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), message);
  const text = value.trim();
  check(!required || text, message);
  return text;
}

function validate(item) {
  check(record(item), 'Revisa la actividad.');
  const {kind='task', date, time='', done=false, priority=false} = item;
  const title = plainText(item.title, 160, true, 'Escribe un título de hasta 160 caracteres.');
  const notes = plainText(item.notes ?? '', 1200, false, 'Las notas pueden tener hasta 1,200 caracteres.');
  check(!/[\n\r]/.test(title), 'El título debe ir en una sola línea.');
  check(kind === 'task' || kind === 'event', 'Elige una tarea o un evento.');
  check(validDate(date), 'Elige una fecha válida.');
  check(typeof time === 'string' && (!time || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)), 'Elige una hora válida.');
  check(typeof done === 'boolean' && typeof priority === 'boolean', 'Revisa el estado y la prioridad de la actividad.');
  return [kind, title, date, time, notes, Number(priority), Number(done)];
}

function itemFrom(row) {
  return {...row, priority: Boolean(row.priority), done: Boolean(row.done)};
}

// All writes are called inside the same BEGIN IMMEDIATE wrapper used by the main server.
// The active role is part of the scope, so an account switched to Ventas cannot read an Admin conversation.
export function setupAgenda(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS agenda_items (' +
      'id TEXT PRIMARY KEY, company TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, ' +
      'owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, profile TEXT NOT NULL, ' +
      'kind TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, notes TEXT NOT NULL, ' +
      'priority INTEGER NOT NULL, done INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);' +
    'CREATE INDEX IF NOT EXISTS agenda_by_owner ON agenda_items(company,owner,profile,date,time);' +
    'CREATE TABLE IF NOT EXISTS lumi_messages (' +
      'seq INTEGER PRIMARY KEY AUTOINCREMENT, company TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, ' +
      'owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, profile TEXT NOT NULL, ' +
      'role TEXT NOT NULL, text TEXT NOT NULL, createdAt INTEGER NOT NULL);' +
    'CREATE INDEX IF NOT EXISTS lumi_by_owner ON lumi_messages(company,owner,profile,seq)'
  );

  const where = ' WHERE company=? AND owner=? AND profile=?';
  const fields = 'id,kind,title,date,time,notes,priority,done,version';
  const list = db.prepare('SELECT ' + fields + ' FROM agenda_items' + where + ' ORDER BY date,time,priority DESC,title');
  const find = db.prepare('SELECT ' + fields + ' FROM agenda_items' + where + ' AND id=?');
  const count = db.prepare('SELECT COUNT(*) AS n FROM agenda_items' + where);
  const add = db.prepare('INSERT INTO agenda_items(company,owner,profile,id,kind,title,date,time,notes,priority,done) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const update = db.prepare('UPDATE agenda_items SET kind=?,title=?,date=?,time=?,notes=?,priority=?,done=?,version=version+1' + where + ' AND id=? AND version=?');
  const remove = db.prepare('DELETE FROM agenda_items' + where + ' AND id=? AND version=?');
  const append = db.prepare('INSERT INTO lumi_messages(company,owner,profile,role,text,createdAt) VALUES (?,?,?,?,?,?)');
  const clear = db.prepare('DELETE FROM lumi_messages' + where);
  const prune = db.prepare('DELETE FROM lumi_messages' + where + ' AND seq <= (SELECT seq FROM lumi_messages' + where + ' ORDER BY seq DESC LIMIT 1 OFFSET ?)');
  const history = db.prepare('SELECT role,text,createdAt FROM lumi_messages' + where + ' ORDER BY seq DESC LIMIT ?');
  const messages = scope => history.all(...scope,MAX_HISTORY).reverse().map(row => ({...row}));
  const chatScope = user => [user.company,user.id,user.role+'/'+(user.plan || 'habitual')];

  function scopeOf(user) {
    if (!user?.id || !user.company || !['admin','ventas'].includes(user.role)) throw new Problem(401,'Vuelve a ingresar para usar la agenda.');
    return [user.company,user.id,user.role];
  }

  function requireVersion(scope, item) {
    check(typeof item.id === 'string' && /^[a-f0-9-]{36}$/.test(item.id), 'Revisa el identificador de la actividad.');
    const row = find.get(...scope,item.id);
    if (!row) throw new Problem(404,'La actividad ya no está disponible.');
    if (item.version !== row.version) throw new Problem(409,'La actividad cambió en otra sesión. Revisa los cambios antes de volver a intentarlo.');
  }

  return {
    read(user) {
      const scope = scopeOf(user);
      return {items:list.all(...scope).map(itemFrom),messages:messages(chatScope(user))};
    },
    write(user, input) {
      const scope = scopeOf(user);
      check(record(input), 'Faltan los datos de la agenda.');
      if (input.action === 'save') {
        const fields = validate(input.item);
        let {id,version} = input.item;
        if (id === undefined) {
          check(version === undefined, 'Revisa la versión de la actividad.');
          check(count.get(...scope).n < MAX_ITEMS, 'Alcanzaste el límite de 1,500 actividades. Elimina algunas que ya terminaste.');
          id = randomUUID();
          add.run(...scope,id,...fields);
        } else {
          requireVersion(scope, input.item);
          update.run(...fields,...scope,id,version);
        }
        return {item:itemFrom(find.get(...scope,id))};
      }
      if (input.action === 'delete') {
        requireVersion(scope,input);
        remove.run(...scope,input.id,input.version);
        return {id:input.id};
      }
      if (input.action === 'clear') {
        clear.run(...chatScope(user));
        return {messages:[]};
      }
      if (input.action === 'append') {
        check(Array.isArray(input.messages) && input.messages.length >= 1 && input.messages.length <= 4, 'Envía entre uno y cuatro mensajes.');
        const batch = input.messages.map(entry => {
          check(record(entry) && ['user','assistant'].includes(entry.role), 'Revisa el autor del mensaje.');
          return [entry.role,plainText(entry.text, 4000, true, 'El mensaje debe tener entre 1 y 4,000 caracteres.')];
        });
        const now = Date.now(), chat=chatScope(user);
        for (const [role,text] of batch) append.run(...chat,role,text,now);
        prune.run(...chat,...chat,MAX_HISTORY);
        return {messages:messages(chat)};
      }
      throw new Problem(400,'Acción de agenda desconocida.');
    }
  };
}
