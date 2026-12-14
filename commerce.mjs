import { randomUUID } from 'node:crypto';
import { Problem } from './domain.mjs';

export const plans = Object.freeze({
  basico: {name:'LUMEN Básico', amount:250000, currency:'HNL'},
  profesional: {name:'LUMEN Profesional', amount:480000, currency:'HNL'}
});

const basicCollections = ['clients','sellers','invoices','products','groups','moves','registers','dailyClosures','salesQuotes','seq','salesQuoteSeq'];

export function filterPlanData(data, plan) {
  if (plan !== 'basico') return data;
  return Object.fromEntries(basicCollections.filter(key => Object.hasOwn(data,key)).map(key => [key,data[key]]));
}

export function mergePlanData(current, proposed, plan) {
  if (plan !== 'basico') return proposed;
  const next = {...current};
  for (const key of basicCollections) delete next[key];
  return {...next,...filterPlanData(proposed,plan)};
}

export function setupCommerce(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS demo_orders (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      plan TEXT NOT NULL CHECK(plan IN ('basico','profesional')),
      amount INTEGER NOT NULL CHECK(amount>0),
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','rejected')),
      created_at INTEGER NOT NULL,
      decided_at INTEGER,
      company TEXT UNIQUE REFERENCES companies(id) DEFERRABLE INITIALLY DEFERRED,
      claimed_at INTEGER
    );
  `);

  const findOrder = db.prepare('SELECT * FROM demo_orders WHERE id=? AND owner=?');
  const createOrder = db.prepare('INSERT INTO demo_orders(id,owner,plan,amount,currency,created_at) VALUES (?,?,?,?,?,?)');
  const decideOrder = db.prepare("UPDATE demo_orders SET status=?,decided_at=? WHERE id=? AND owner=? AND status='pending'");
  const claimOrder = db.prepare("UPDATE demo_orders SET company=?,claimed_at=? WHERE id=? AND owner=? AND status='paid' AND company IS NULL");

  function get(id, owner) {
    const order = typeof id === 'string' && owner ? findOrder.get(id,owner) : null;
    if (!order) throw new Problem(404,'Esta compra de prueba no está disponible en este navegador.');
    return order;
  }

  function details(order) {
    return {id:order.id, plan:order.plan, planName:plans[order.plan].name, amount:order.amount, currency:order.currency,
      status:order.company ? 'activated' : order.status};
  }

  return {
    create(plan, owner) {
      if (typeof plan !== 'string' || !Object.hasOwn(plans,plan)) throw new Problem(400,'Selecciona Básico o Profesional.');
      const id = randomUUID();
      createOrder.run(id,owner,plan,plans[plan].amount,plans[plan].currency,Date.now());
      return details(get(id,owner));
    },
    status(id, owner) { return details(get(id,owner)); },
    decide(id, owner, outcome) {
      if (!['paid','rejected'].includes(outcome)) throw new Problem(400,'Selecciona un resultado de prueba.');
      const order = get(id,owner);
      if (order.status !== 'pending' && order.status !== outcome) throw new Problem(409,'Esta compra ya tiene un resultado.');
      decideOrder.run(outcome,Date.now(),id,owner);
      const decided = get(id,owner);
      if (decided.status !== outcome) throw new Problem(409,'Esta compra ya tiene un resultado.');
      return details(decided);
    },
    ready(id, owner) {
      const order = get(id,owner);
      if (order.company) throw new Problem(409,'Esta licencia ya se activó. Ingresa con tu cuenta Admin.');
      if (order.status !== 'paid') throw new Problem(402,'La compra debe estar aprobada antes de crear una empresa.');
    },
    claim(id, owner, company) {
      if (!claimOrder.run(company,Date.now(),id,owner ?? '').changes) {
        throw new Problem(409,'Esta licencia ya se activó o la compra dejó de estar disponible.');
      }
    }
  };
}
