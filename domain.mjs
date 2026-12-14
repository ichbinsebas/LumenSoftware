import { randomUUID } from 'node:crypto';

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireValue(test, message) {
  if (!test) throw new Problem(400, message);
}

export function label(value, max, field, optional = false) {
  requireValue(typeof value === 'string', `Revisa ${field}.`);
  const clean = value.trim();
  requireValue((optional || clean.length) && clean.length <= max && !/[<\u0000-\u001f]/.test(clean), `Revisa ${field}.`);
  return clean;
}

export function credentialsId(value, field) {
  const clean = label(value, 40, field).toLowerCase();
  requireValue(/^[a-z0-9][a-z0-9._-]{2,39}$/.test(clean), `Usa de 3 a 40 letras sin tildes, números, puntos o guiones para ${field}.`);
  return clean;
}

export const roles = ['admin', 'ventas'];
export const themes = ['sistema', 'claro', 'oscuro'];
export const accents = ['azul', 'verde', 'violeta'];
export const starts = ['Lumi', 'Calendario', 'Inicio', 'Inventario', 'Facturación', 'Cotizaciones de venta'];
export const identifier = /^[a-zA-Z0-9._+-]{1,100}$/;
const collections = ['clients', 'sellers', 'invoices', 'debts', 'products', 'groups', 'quotes', 'orders', 'moves', 'accounts', 'journal', 'bankAccounts', 'bankMoves', 'bankRecs', 'registers', 'dailyClosures', 'salesQuotes'];

export function freshState() {
  return {
    clients: [{id: 'c1', name: 'Consumidor final', rtn: '', phone: '', email: '', address: ''}],
    sellers: [{id: 's1', name: 'Vendedor general', phone: '', commission: 0, goal: 20000}],
    registers: [{id: 'cash-1', name: 'Caja 1'}, {id: 'cash-2', name: 'Caja 2'}],
    invoices: [],
    seq: 1, invSeq: 1, accountSeq: 1, salesQuoteSeq: 1
  };
}

function records(value, key) {
  requireValue(Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item)), `La lista ${key} contiene registros inválidos.`);
}

export function checkState(value) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.clients) && Array.isArray(value.sellers) && Array.isArray(value.invoices), 'Selecciona un respaldo válido de LUMEN.');
  for (const key of Object.keys(value)) {
    if (collections.includes(key)) records(value[key], key);
    else requireValue(['seq', 'invSeq', 'accountSeq', 'salesQuoteSeq'].includes(key) && Number.isSafeInteger(value[key]) && value[key] > 0, `Campo de respaldo inválido: ${key}.`);
  }
  for (const key of collections) {
    const ids = new Set();
    for (const row of value[key] ?? []) {
      requireValue(typeof row.id === 'string' && identifier.test(row.id) && !ids.has(row.id), `Identificador inválido o duplicado en ${key}.`);
      ids.add(row.id);
      if (['invoices', 'orders', 'quotes', 'salesQuotes'].includes(key)) records(row.items, 'productos del documento');
      if (row.payments !== undefined) records(row.payments, 'abonos');
      if (key === 'journal') records(row.lines, 'asiento');
      if (['clients', 'sellers', 'products', 'groups', 'registers'].includes(key)) requireValue(typeof row.name === 'string', `Falta un nombre en ${key}.`);
      if (key === 'products') requireValue(typeof row.sku === 'string' && Number.isFinite(Number(row.stock)) && Number.isFinite(Number(row.price)), 'Hay productos con código, existencias o precio inválidos.');
    }
  }
  const refs = new Set(['id', 'client', 'seller', 'product', 'account', 'group', 'parent', 'register', 'box', 'rec', 'reverses', 'reversedBy', 'order', 'invoiceId']);
  function checkFields(entry, depth = 0) {
    requireValue(depth <= 12, 'El respaldo tiene una estructura inválida.');
    if (!entry || typeof entry !== 'object') return;
    for (const [key, val] of Object.entries(entry)) {
      requireValue(!['__proto__', 'constructor', 'prototype'].includes(key), 'El respaldo contiene un campo inválido.');
      if (typeof val === 'string') {
        requireValue(!/[<\u0000]/.test(val), 'Los textos del respaldo contienen caracteres incompatibles.');
        if (refs.has(key) && val) requireValue(identifier.test(val), 'El respaldo contiene una referencia inválida.');
        if (key === 'date' && val) requireValue(/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?$/.test(val), 'El respaldo contiene una fecha inválida.');
      } else checkFields(val, depth + 1);
    }
  }
  checkFields(value);
  return value;
}

function pick(row, fields) {
  return Object.fromEntries(fields.map(key => [key, row[key]]));
}

export function salesState(data) {
  const select = (key, fields) => (data[key] ?? []).map(row => pick(row, fields));
  return {
    products: select('products', ['id', 'name', 'sku', 'unit', 'stock', 'price', 'group']),
    groups: select('groups', ['id', 'name']),
    clients: select('clients', ['id', 'name']),
    sellers: select('sellers', ['id', 'name']),
    registers: select('registers', ['id', 'name']),
    dailyClosures: select('dailyClosures', ['date', 'reopenedAt']),
    salesQuotes: (data.salesQuotes ?? []).map(quote => ({...pick(quote, ['id', 'number', 'client', 'date', 'concept', 'invoiceId', 'discount', 'tax', 'subtotal', 'total']), items: quote.items.map(item => pick(item, ['product', 'name', 'sku', 'qty', 'price']))})),
    invoices: (data.invoices ?? []).filter(invoice => !invoice.deleted).map(invoice => ({
      ...pick(invoice, ['id', 'number', 'client', 'seller', 'register', 'date', 'dueDate', 'condition', 'method', 'concept', 'subtotal', 'discount', 'tax', 'total', 'paid', 'cancelled', 'quoteNumber']),
      items: invoice.items.map(item => pick(item, ['name', 'sku', 'qty', 'price'])),
      payments: (invoice.payments ?? []).map(payment => pick(payment, ['date', 'amount', 'method']))
    }))
  };
}

const round = number => Math.round(number * 100) / 100;

function decimal(value, min, max, name) {
  requireValue(typeof value === 'number' || (typeof value === 'string' && value.trim()), `Revisa ${name}.`);
  const number = Number(value);
  requireValue(Number.isFinite(number) && number >= min && number <= max && round(number) === number, `Revisa ${name}. Usa hasta dos decimales.`);
  return number;
}

function dateValue(value, name) {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), `Revisa ${name}.`);
  const date = new Date(`${value}T00:00:00Z`);
  requireValue(!Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value, `Revisa ${name}.`);
  return value;
}

function nextNumber(data, seq, key, prefix, requested = '') {
  const used = new Set(data[key].map(row => String(row.number).toLowerCase()));
  let number = requested;
  if (!number) {
    do number = `${prefix}-${String(data[seq]++).padStart(5, '0')}`;
    while (used.has(number.toLowerCase()));
  }
  if (used.has(number.toLowerCase())) throw new Problem(422, 'El número ya se usó. Indica otro número.');
  const match = number.match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
  if (match && Number.isSafeInteger(+match[1] + 1)) data[seq] = Math.max(data[seq], +match[1] + 1);
  return number;
}

function buildLines(data, input, allowServices) {
  requireValue(Array.isArray(input) && input.length > 0 && input.length <= 150, 'Agrega entre 1 y 150 líneas.');
  return input.map(line => {
    requireValue(line && typeof line === 'object', 'Hay una línea inválida.');
    const qty = decimal(line.qty, 0.01, 1000000, 'la cantidad');
    if (line.product) {
      const product = (data.products ?? []).find(item => item.id === line.product);
      requireValue(product, 'Un producto ya no está disponible. Actualiza el catálogo.');
      return {product: product.id, name: product.name, sku: product.sku, qty, price: decimal(product.price, 0, 100000000, 'el precio del producto'), cost: Number(product.cost) || 0};
    }
    requireValue(allowServices, 'Selecciona un producto de inventario.');
    return {sku: '', name: label(line.name, 200, 'el concepto del servicio'), qty, price: decimal(line.price, 0, 100000000, 'el precio del servicio'), service: true};
  });
}

function totals(items, input) {
  const discount = decimal(input.discount ?? 0, 0, 100, 'el descuento');
  const tax = decimal(input.tax ?? 0, 0, 100, 'el impuesto');
  const subtotal = round(items.reduce((sum, item) => sum + item.qty * item.price, 0));
  const total = round(subtotal * (1 - discount / 100) * (1 + tax / 100));
  requireValue(total > 0, 'El total debe ser positivo.');
  return {discount, tax, subtotal, total};
}

export function createQuote(data, input, user) {
  data.salesQuotes ??= [];
  data.salesQuoteSeq ??= 1;
  requireValue(data.clients.some(row => row.id === input.client), 'Selecciona un cliente disponible.');
  const items = buildLines(data, input.items, false).map(({cost, ...item}) => item);
  const quote = {
    id: randomUUID(), number: nextNumber(data, 'salesQuoteSeq', 'salesQuotes', 'CV'), client: input.client,
    concept: label(input.concept ?? '', 220, 'el concepto', true), date: dateValue(input.date, 'la fecha'),
    ...totals(items, input), items, createdBy: user.id
  };
  data.salesQuotes.push(quote);
  return quote.id;
}

export function issueInvoice(data, input, user) {
  const quote = input.quoteId ? (data.salesQuotes ?? []).find(item => item.id === input.quoteId) : null;
  requireValue(!input.quoteId || quote, 'La cotización ya no está disponible.');
  if (quote?.invoiceId) throw new Problem(409, 'La cotización ya tiene una factura.');
  const client = quote?.client ?? input.client;
  requireValue(data.clients.some(row => row.id === client), 'Selecciona un cliente disponible.');
  requireValue(data.sellers.some(row => row.id === input.seller), 'Selecciona un vendedor disponible.');
  requireValue((data.registers ?? freshState().registers).some(row => row.id === input.register), 'Selecciona una caja disponible.');
  const date = dateValue(input.date, 'la fecha de emisión');
  requireValue(!(data.dailyClosures ?? []).some(row => row.date === date && !row.reopenedAt), 'La fecha de emisión está cerrada.');
  requireValue(['Contado', 'Crédito'].includes(input.condition), 'Selecciona la condición de pago.');
  const credit = input.condition === 'Crédito';
  const dueDate = credit ? dateValue(input.dueDate, 'el vencimiento') : '';
  const method = credit ? '' : input.method;
  requireValue(credit ? dueDate >= date : ['Efectivo', 'Tarjeta', 'Transferencia', 'Cheque', 'Otro', 'Sin especificar'].includes(method), 'Revisa la condición de pago y el vencimiento.');
  const items = quote ? quote.items.map(item => {
    const product = (data.products ?? []).find(row => row.id === item.product);
    requireValue(product, 'Un producto de la cotización ya no está disponible.');
    return {...item, cost: Number(product.cost) || 0};
  }) : buildLines(data, input.items, true);
  const amounts = totals(items, quote ?? input);
  const byProduct = new Map();
  for (const item of items) {
    if (item.product) byProduct.set(item.product, round((byProduct.get(item.product) ?? 0) + item.qty));
  }
  data.seq ??= 1;
  const customNumber = user.role === 'admin' ? label(input.number ?? '', 70, 'el número de factura', true) : '';
  const number = nextNumber(data, 'seq', 'invoices', 'FAC', customNumber);
  const timestamp = new Date().toISOString();
  data.moves ??= [];
  for (const [id, qty] of byProduct) {
    const product = data.products.find(row => row.id === id);
    const before = Number(product.stock);
    const after = round(before - qty);
    if (!Number.isFinite(after) || after < 0) throw new Problem(422, `Stock insuficiente para ${product.sku}: disponible ${before}, solicitado ${qty}.`);
    product.stock = after;
    data.moves.push({id: randomUUID(), product: id, name: product.name, sku: product.sku, date: timestamp, delta: -qty, before, after, ref: `Venta · ${number}`, cost: Number(product.cost) || 0});
  }
  const invoice = {
    id: randomUUID(), number, client, seller: input.seller, register: input.register, date, dueDate,
    condition: input.condition, method, concept: label(input.concept ?? quote?.concept ?? '', 220, 'el concepto', true),
    ...amounts, items, paid: credit ? 0 : amounts.total, payments: [], stockPosted: true, createdAt: timestamp, createdBy: user.id,
    ...(quote ? {quoteNumber: quote.number} : {})
  };
  data.invoices.push(invoice);
  if (quote) quote.invoiceId = invoice.id;
  return invoice.id;
}
