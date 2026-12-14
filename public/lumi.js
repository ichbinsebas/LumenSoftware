'use strict';
/* Lumi. Clasificador en español, consultas locales y acciones revisables de agenda.
   Esta parte no accede a la red, al DOM ni al resto de los módulos de Lumen. */
(() => {
const plain = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = s => plain(s).replace(/[^a-z0-9]+/g, ' ').trim();
const moneyL = new Intl.NumberFormat('es-HN', {minimumFractionDigits:2, maximumFractionDigits:2});
const money = n => 'L ' + moneyL.format(n);
const quantity = n => Number(n || 0).toLocaleString('es-HN', {maximumFractionDigits:2});
const count = (n, one, many=one+'s') => `${n} ${n===1 ? one : many}`;
const total = (rows, get) => rows.reduce((v, x) => v + Math.round((Number(get(x)) || 0) * 100), 0) / 100;
const valid = n => n && !n.deleted && !n.cancelled;
const pad = v => String(v).padStart(2, '0');
const day = d => [String(d.getFullYear()).padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const dayJS = s => new Date(s+'T12:00:00');
const add = (d,n) => {const v = new Date(d); v.setDate(v.getDate()+n); return v};
const format = d => dayJS(d).toLocaleDateString('es-HN',{day:'numeric',month:'short',year:'numeric'});
const timeOf = ts => new Date(ts).toLocaleTimeString('es-HN',{hour:'2-digit',minute:'2-digit'});
const prioritySort = (a,b) => a.date.localeCompare(b.date) || Number(!!b.priority)-Number(!!a.priority) || (a.time||'24').localeCompare(b.time||'24');
const filter = (r,d) => !r || (d>=r.from && d<=r.to);
const goTo = name => ({kind:'go', name});
const ask = (name, prompt=name) => ({kind:'ask', name, prompt});
const agenda = date => ({kind:'calendar', date, name:'Ver calendario'});
const reply = (text,...actions) => ({text, actions:actions.filter(Boolean)});
const restricted = name => reply(`Tu perfil o plan no incluye ${name}. Si necesitas acceso, consúltalo con quien administra tu empresa.`, goTo('Mi perfil'));
const lines = (rows, fn, n=5) => rows.slice(0,n).map(x => '\n• '+fn(x)).join('') + (rows.length>n ? `\nY ${rows.length-n} más.` : '');
const examples = {
  hello:'hola|buenos días|buenas tardes|qué tal|hola lumi|muchas gracias|gracias|buenas noches',
  overview:'resumen|resumen de mi negocio|cómo va mi empresa|dame el panorama de hoy|informe de hoy|organiza mi negocio|cómo va todo|qué debo priorizar|cómo va la tienda|ayúdame a organizar el negocio|organiza mi día|estado del negocio|cómo estamos|reporte general|balance del día',
  sales:'ventas|facturas|ventas de hoy|cuánto vendí|cuánto vendimos este mes|cómo van mis ventas|cuánto se facturó|total facturado|importe de las facturas|informe de ventas|facturación de la semana|últimas ventas|cuántas ventas hice ayer|total vendido ayer|ver facturas emitidas|cuánto ingresó por ventas|cuánto vendí la semana pasada',
  popular:'qué se vendió más|cuál es mi producto estrella|artículos más vendidos|qué productos se venden mejor|top de productos|productos con más ventas|qué vendemos más|mis mejores vendedores|quién vendió más|ventas por vendedor',
  stock:'inventario|stock|revisar existencias|qué productos debo reponer|artículos por agotar|qué tengo que reabastecer|qué se está agotando|hay productos con poco stock|cuáles faltan en almacén|qué hay que comprar|inventario bajo|qué productos se acabaron|stock crítico|se me está acabando algo|qué falta en bodega|cuántas unidades quedan|existencia de producto|dime el precio de venta|productos sin existencias|precio por sku|quedan unidades de',
  credit:'cuentas por cobrar|quién me debe|cuánto me deben|clientes con saldo|cartera de clientes|facturas pendientes de cobro|facturas vencidas|tengo crédito por recuperar|qué tengo por cobrar|saldos vencidos|cobros atrasados|a quién cobrar hoy|cobranza pendiente|cuánto falta cobrar|pendientes de cobro',
  debts:'cuentas por pagar|qué tengo que pagar|pagos pendientes|cuánto debo a proveedores|deudas|pagos vencidos|a quién le debo|mis deudas con proveedores|cuánto debo pagar|vencimientos de proveedores|qué debo a mis proveedores|mis gastos por pagar',
  quotes:'cotizaciones|cotizaciones pendientes|qué ofertas me quedan por facturar|cuántas cotizaciones hice|presupuestos de clientes|cotizaciones de venta sin facturar',
  agenda:'agenda|qué tengo pendiente|qué hay para mañana|qué toca hacer|qué tareas me quedan|tareas pendientes|mis pendientes|mis recordatorios|qué reuniones tengo|muéstrame el calendario|mi agenda para hoy|compromisos de la semana|cuáles son mis próximas citas|lista de tareas|pendientes atrasados|qué eventos tengo|qué tengo que hacer|qué vence hoy|hay algún vencimiento|qué tengo hoy|mis citas',
  create:'recuérdame llamar|pon un recordatorio|crea una tarea|agenda una cita|agendar reunión|anota comprar mañana|programa un evento|añade al calendario|quiero crear un recordatorio|tengo una reunión mañana|programar cita|mañana tengo que llamar|apunta una tarea|registra una cita',
  complete:'completa la tarea|marca como hecho|ya terminé la tarea|dar por finalizada tarea|ya hice la tarea|marca la reunión como completada',
  help:'ayuda|qué puedes hacer|cómo funciona lumen|ayúdame|cómo se usa|necesito ayuda|quién eres|guíame|qué sabes hacer|qué haces|cómo empiezo|manual de usuario'
};

// k vecinos más cercanos. Los rasgos léxicos y trigramas se ponderan por
// frecuencia inversa en el corpus local. Los trigramas toleran faltas menores.
function fit(dataset) {
  const ignored = new Set('a al con de del en hay el la lo los las un una unos por para se mi mis me te tengo tiene es y o que como cuanto cuanta cuantos cuantas cuales esta este hoy ayer manana semana mes dame ver quiero puedes por favor lumi'.split(' '));
  function features(text) {
    const v = new Map();
    let prev = '';
    for (const w of words(text).split(' ')) {
      if (!w || ignored.has(w)) continue;
      v.set(':'+w,1.6);
      if (prev) v.set(prev+' '+w,.68);
      const padded = '^'+w+'$';
      for(let j=0;j<=padded.length-3;j++) v.set(padded.slice(j,j+3),.43);
      prev = w;
    }
    return v;
  }
  const corpus = [], df = new Map();
  for(const [label, group] of Object.entries(dataset)){
    for(const example of group.split('|')){
      const feats = features(example);
      if(!feats.size) continue;
      corpus.push({label,feats});
      for(const k of feats.keys()) df.set(k,1+(df.get(k)||0));
    }
  }
  function vector(feats) {
    let norm = 0;
    for(const [k,x] of feats){
      const weight = x*(1+Math.log((1+corpus.length)/(1+(df.get(k)||0))));
      feats.set(k,weight);
      norm += weight*weight;
    }
    if(norm) for(const [k,x] of feats) feats.set(k, x/Math.sqrt(norm));
    return feats;
  }
  for(const item of corpus) vector(item.feats);
  return q => {
    const v = vector(features(q));
    const best = new Map();
    for(const {label,feats} of corpus) {
      let sim = 0;
      for(const [k,w] of feats) sim += w*(v.get(k)||0);
      if(!best.has(label)) best.set(label,[]);
      best.get(label).push(sim);
    }
    let intent='unknown', score=0;
    for(const [label,vals] of best){
      const [top,a=0,b=0] = vals.sort((a,b)=>b-a);
      const similarity = top + .18*a + .09*b;
      if(similarity>score){score=similarity;intent=label}
    }
    return {intent:score>=.22?intent:'unknown', score};
  };
}
const classify = fit(examples);
const weekdays = ['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
const months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const dateError = 'Revisa la fecha e indícame el día, mes y año, por ejemplo «15/06/2027».';
function dates(input, now, schedule=false) {
  const text = plain(input).replace(/\b(?:de|por) la manana\b/g,s=>' '.repeat(s.length));
  const today = day(now);
  function single(d,m){
    const value = day(d);
    return {from:value,to:value,span:m,label:format(value)};
  }
  function calendar(y,mo,d,m){
    const date = new Date(y,mo-1,d,12);
    m.schedule=schedule;
    if(y<1000 || y>9999 || date.getMonth()!==mo-1 || date.getDate()!==d || date.getFullYear()!==y) return {error:dateError};
    if(!m.hasYear && m.schedule && day(date)<today) date.setFullYear(y+1);
    return single(date,m);
  }
  let m = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if(m){m.hasYear=true;return calendar(+m[1],+m[2],+m[3],m)}
  m=text.match(/\b(\d{1,2})[/.–-](\d{1,2})(?:[/.–-](\d{4}|\d{2}))?\b/);
  if(m){m.hasYear=!!m[3];return calendar(m[3]?+m[3]+(m[3].length===2?2000:0):now.getFullYear(),+m[2],+m[1],m)}
  m=text.match(new RegExp('\\b(\\d{1,2}) (?:de )?('+months.join('|')+')(?: (?:de(?:l)? )?(\\d{4}))?\\b'));
  if(m){m.hasYear=!!m[3];return calendar(m[3]? +m[3]:now.getFullYear(),1+months.indexOf(m[2]),+m[1],m)}
  m=text.match(/\b(pasado manana|manana|anteayer|antier|ayer|hoy)\b/);
  if(m) return single(add(now,{'pasado manana':2,manana:1,anteayer:-2,antier:-2,ayer:-1,hoy:0}[m[0]]),m);
  m=text.match(/\b(?:dentro de|en) (un|una|\d{1,3}) (dia|semana)s?\b/);
  if(m) return single(add(now,(m[1].startsWith('un')?1:+m[1])*(m[2]==='dia'?1:7)),m);
  m=text.match(new RegExp('\\b(?:proximo |este )?('+weekdays.join('|')+')\\b'));
  if(m){
    const diff = (weekdays.indexOf(m[1])-now.getDay()+7)%7;
    return single(add(now,diff||(+m[0].startsWith('proximo')*7)),m);
  }
  m=text.match(/\b(?:(?:esta|este|proxima|proximo|el|la) )?(semana|mes|ano)(?: (pasad[oa]|anterior|siguiente|proxim[oa]|que viene|actual))?\b/);
  if(m){
    const delta = /pasad|anterior/.test(m[0])?-1:/proxim|siguiente|que viene/.test(m[0])?1:0;
    const monday = add(now,-((now.getDay()+6)%7)+delta*7);
    const y=now.getFullYear(), mo=now.getMonth()+delta;
    const [a,b] = m[1]==='semana'?[monday,add(monday,6)]:m[1]==='mes'?[new Date(y,mo,1),new Date(y,mo+1,0)]:[new Date(y+delta,0,1),new Date(y+delta,11,31)];
    return {from:day(a),to:day(b),span:m,label:format(day(a))+' – '+format(day(b))};
  }
  m=text.match(/\b(ultimos|proximos) (\d{1,3}) dias\b/);
  if(m && +m[2]>0){
    const [a,b]=m[1]==='ultimos'?[add(now,1-m[2]),now]:[now,add(now,m[2]-1)];
    return {from:day(a),to:day(b),span:m,label:format(day(a))+' – '+format(day(b))};
  }
  return null;
}

function clock(text) {
  const n=plain(text);
  const m=n.match(/\b(?:(?:a (?:las? )?|para las? |desde las? )(\d{1,2})(?::(\d{1,2}))?|(\d{1,2}):(\d{1,2})|(\d{1,2})(?=\s*(?:am|pm|[ap]\.\s*m\.|h\b)))(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?|de la (?:manana|tarde|noche)|horas?|h))?(?!\w|:\d)/);
  if(!m){
    const noon=n.match(/\b(?:a(?:l| la| las)? )?(mediodia|medianoche)\b/);
    return noon?{time:noon[1]==='mediodia'?'12:00':'00:00',span:noon}:{time:''};
  }
  let h = Number(m[1]??m[3]??m[5]);
  const min = Number(m[2]??m[4]??0), suffix = m[6]??'';
  if(h>=24 || min>=60 || (suffix && !suffix.startsWith('h') && (h<1||h>12))) return {error:'La hora debe estar entre 00:00 y 23:59. Prueba «a las 15:30».'};
  if(/^(a|p)|manana|tarde|noche/.test(suffix)) h = h%12 + (/^p|tarde|noche/.test(suffix)?12:0);
  return {time:pad(h)+':'+pad(min),span:m};
}
function schedule(input, now, r) {
  r=dates(input,now,true);
  const timing = clock(input);
  if(timing.error) return reply(timing.error,agenda(day(now)));
  if(r && r.from !== r.to) return reply('¿En qué día de ese período quieres agendarlo? Puedes escribir «Recuérdame llamar a Rosa el martes a las 10».',agenda(r.from));
  const n=words(input), isEvent=/\b(cita|evento|reunion|sesion|visita|junta|entrevista|videollamada)\b/.test(n);
  const priority=/\b(prioridad alta|urgente|importante|prioritario|prioritaria)\b/.test(n);
  let title = input.normalize('NFC');
  const spans=[timing.span,r?.span].filter(Boolean).sort((a,b)=>b.index-a.index);
  for(const m of spans) title=title.slice(0,m.index)+' '+title.slice(m.index+m[0].length);
  title = title.replace(/\b(?:para\s+)?(?:el|la|este)\s+(?=con\b)/gi,'').replace(/[¿¡!?.:,;]+/g,' ').replace(/["«»“”]/g,'').replace(/\s+/g,' ').trim();
  const strip = [/^(?:hola |lumi |por favor |podrías |puedes |quiero que |necesito que |me puedes |me podrías |ayúdame a |quiero |tengo que |tengo |necesito )/i,
    /^(?:recu[eé]rdame|recordarme|recordar|recuerdes|ag[eé]ndame|ag[eé]ndalo|agenda(?:r|s)?|programa(?:r|me)?|progr[aá]mame|organiza|an[oó]tame|anota(?:r)?|apunta(?:r)?|ponme|pon|ponte|a[nñ]ade|agrega(?:r)?|crea(?:r|s)?|cr[eé]ame|guarda(?:r)?|incluye|registra(?:r)?|crees|agendes|guardes|agend[eé])\b/i,
    /^(?:en (?:mi |el )?(?:agenda|calendario)|una nueva|un nuevo|una|un|la|el|de|del|para|que|a|en|nueva|nuevo|tarea|recordatorio|pendiente|evento|llamad[oa]|urgente|importante)\b/i];
  for(let i=0;i<16;i++){
    const prev=title; title = strip.reduce((t,re)=>t.replace(re,'').trim(),title);
    if(prev===title) break;
  }
  title=title.replace(/(?:^| )(?:prioridad alta|urgente|importante|prioritari[oa]|por favor|en mi calendario|en la agenda)\b/gi,' ').replace(/\s+/g,' ').trim().replace(/(?: (?:para|el|de|a|este|la|del|en|por|las|los))+$/i,'').trim();
  title=title.replace(/^(?:en mi (?:agenda|calendario) |en el calendario )/i,'');
  if(!title) title=isEvent?'Reunión':'';
  if(!title || title.length>160) return reply('Dime qué quieres recordar con un título de hasta 160 caracteres. Por ejemplo, «Recuérdame pedir café mañana a las 9».',agenda(r?.from||day(now)));
  title=title.charAt(0).toUpperCase()+title.slice(1);
  const item={title,date:r?.from||day(now),time:timing.time,kind:isEvent?'event':'task',priority,notes:'',done:false};
  return propose(item);
}
const itemText = item => `${item.title} · ${format(item.date)}${item.time?' · '+item.time:''}${item.priority?' · Prioridad alta':''}`;
function propose(item) {
  return {...reply(`¿Guardo ${item.kind==='event'?'este evento':'esta tarea'} en tu calendario?\n${itemText(item)}`), draft:{op:'save', item}};
}

const guides = [
  [/cotiz\w*.*(?:compra|proveedor)|orden de compra/,'Cotizaciones','Elige «Nueva cotización de compra», añade el proveedor y sus productos. Cuando confirme, conviértela en orden de compra y regístrala como recibida al ingresar la mercancía.'],
  [/cotiz|presupuesto|oferta/,'Cotizaciones de venta','Pulsa «Nueva cotización». Elige cliente y productos, revisa cantidades e impuestos y guarda. Puedes usar «Ver / PDF» para compartirla o «Facturar» cuando tu cliente acepte.'],
  [/abono|cobr|credito|vencil?miento/,'Cuentas por cobrar','Filtra por cliente y revisa el saldo de cada factura. Para registrar un pago, abre la factura pendiente, elige «Cobrar», escribe el importe recibido y revisa la fecha antes de guardar.'],
  [/factur|vender|venta/,'Facturación','Elige «Nueva factura». Selecciona cliente, vendedor y caja. Añade productos por código o un servicio. Revisa cantidades, impuestos y el total. Indica contado o crédito y confirma la emisión.'],
  [/inventario|stock|producto|existenci/,'Inventario','Pulsa «Nuevo producto». Escribe el nombre, código, unidad, costo y precio. Define el mínimo y la existencia inicial antes de guardar.'],
  [/proveedor|cuentas por pagar|deuda/,'Cuentas por pagar','Agrega el proveedor, la referencia del documento, el vencimiento y el importe. Registra cada abono en la cuenta correspondiente.'],
  [/cliente/,'Clientes','Crea un cliente e ingresa su nombre y sus datos de contacto. Una vez guardado, podrás seleccionarlo en una factura o cotización.'],
  [/vendedor/,'Vendedores','Crea un vendedor, añade sus datos y define la meta y la comisión. Selecciónalo al facturar para seguir sus ventas.'],
  [/caja|cierre/,'Cierre diario de ventas','Selecciona la fecha, contrasta los cobros y el total por caja y exporta el informe. El cierre bloquea las ediciones de facturas y pagos de ese día.'],
  [/respaldo|copia|datos de empresa|rtn|importa/,'Empresa','En «Respaldos» puedes guardar un archivo JSON con los datos operativos de la empresa. La importación requiere una empresa sin operaciones registradas.'],
  [/usuari|permisos|equipo/,'Usuarios','Pulsa «Nuevo usuario», completa los datos y elige el perfil. Ventas puede consultar el inventario, cotizar y facturar. Admin dispone de todos los módulos del plan.'],
  [/clave|contrasena|perfil|tema|color|oscuro/,'Mi perfil','En «Mi perfil» puedes elegir el tema, el color y la pantalla de inicio. Para cambiar tu contraseña, escribe la actual y confirma la nueva en el formulario de seguridad. Evita compartirlas en el chat.'],
  [/banco|bancari/,'Cuentas bancarias','Registra el banco, el nombre y número de la cuenta, la fecha y el saldo inicial. Cada movimiento se asocia a esa cuenta.'],
  [/asiento|contab/,'Asientos contables','Selecciona las cuentas y registra los importes del debe y del haber. Revisa que los totales coincidan antes de guardar.'],
  [/calendario|agenda|tarea|cita|recordatorio|evento/,'Calendario','Elige un día del calendario y añade una tarea o evento. También puedes escribirme «Recuérdame llamar al proveedor mañana a las 10» y confirmar el borrador.']
];
function guide(q,can) {
  const target = guides.find(([re])=>re.test(q));
  if(!target) return reply('Puedo consultar ventas, señalar qué productos reponer y ayudarte a organizar tu día. Pregúntame cómo usar un módulo o pídeme que prepare una tarea.',ask('Mis pendientes'),ask('Ventas de hoy'),ask('Cómo facturar'));
  const [,name,text]=target;
  if(!can(name)) return restricted(name);
  if(name==='Inventario' && !can('Clientes')) return reply('Busca un artículo por nombre, código o grupo para consultar sus existencias y su precio. El perfil Admin gestiona los cambios del inventario.',goTo(name));
  return reply(text,goTo(name));
}
function answer(intent,ctx,q,range,input){
  const {data:d,items=[],can,now}=ctx;
  const today=day(now);
  const open = () => items.filter(i=>!i.done && (!i.readonly || (i.module && can(i.module)))).sort(prioritySort);
  const invoices = () => (d.invoices||[]).filter(valid);
  const linksSales = () => goTo(can('Ventas')?'Ventas':'Facturación');
  const low = p => +p.stock <= +(p.min||0);
  const productLine = p => `${p.name} · ${quantity(p.stock)} ${/^unidad$/i.test(p.unit)?(+p.stock===1?'unidad':'unidades'):p.unit||'uds.'}${p.min!=null?' · mínimo '+quantity(p.min):''}`;
  const datesLabel=range?.label||'Todo el historial';
  if(intent==='hello')return reply(q.includes('gracias')?'¡Con gusto! Estoy aquí cuando me necesites.':'¡Hola! Soy Lumi. ¿Revisamos tus pendientes o las ventas de hoy?',ask('Mi agenda de hoy'),ask('Ventas de hoy'));
  if(intent==='help') return guide(q,can);
  if(intent==='create') return schedule(input,now,range);
  if(intent==='complete'){
    const clean = s => words(s).split(' ').filter(w=>w.length>1 && !/^(?:de|en|del|ya|por|mi|que|el|la|lo|los|las|tareas?|recordatorio|pendiente|evento|cita|marca|marcar|list[oa]|como|hech[oa]|hice|termine|completa\w*|finaliza\w*|termina\w*|dar|he|se|lumi|gracias|para|favor|hoy|ayer|manana)$/.test(w));
    const tokens = clean(q);
    const rows = open().filter(x=>!x.readonly && x.kind!=='due' && filter(range,x.date) && tokens.every(w=>words(x.title).split(' ').includes(w)));
    if(!rows.length) return reply('No encuentro una tarea o evento pendiente con esos datos. Revisa el título o la fecha en el calendario.',agenda(range?.from||today));
    const proposed=rows.length===1?rows[0]:null;
    if(proposed) return {...reply(`¿Marco este pendiente como completado?\n${itemText(proposed)}`), draft:{op:'toggle',item:proposed}};
    return reply('Tengo varios pendientes. ¿Cuál quieres completar?'+lines(rows,itemText),agenda(rows[0].date));
  }
  if(intent==='agenda'){
    const onlyLate=/atrasad|vencid|retrasad/.test(q), dues=/vencim|vence\b/.test(q), tasks=/tareas?/.test(q), events=/cita|reunion|eventos?/.test(q);
    const rows = open().filter(i=>filter(range,i.date)&&(!onlyLate||i.date<today)&&(!dues||i.kind==='due')&&(!tasks||i.kind==='task')&&(!events||i.kind==='event'));
    const title = range?.label||(onlyLate?'Pendientes atrasados':dues?'Vencimientos':'Tu agenda');
    return reply(`${title}\n${rows.length?count(rows.length,'pendiente'):'No hay pendientes que coincidan.'}`+lines(rows,itemText,7),agenda(range?.from||rows[0]?.date||today),ask('Planificar mi día','Organiza mi día'));
  }
  if(intent==='overview'){
    const period = range||{from:today,to:today,label:format(today)};
    const sales = can('Facturación')?invoices().filter(i=>filter(period,i.date)):[];
    const personal = open().filter(i=>i.date<=period.to);
    const lowStock=can('Inventario')?(d.products||[]).filter(low):[];
    const quotes = can('Cotizaciones de venta')?(d.salesQuotes||[]).filter(x=>!x.invoiceId):[];
    const late=personal.filter(i=>i.date<period.from).length;
    const upcoming=personal.filter(i=>i.date>=period.from);
    const points = [];
    if(can('Facturación'))points.push(`${money(total(sales,x=>x.total))} en ${count(sales.length,'factura')}`);
    if(can('Inventario'))points.push(`${count(lowStock.length,'producto')} ${can('Clientes')?'en el mínimo o por debajo':'sin existencias'}`);
    if(can('Cotizaciones de venta'))points.push(`${count(quotes.length,'cotización sin facturar','cotizaciones sin facturar')}`);
    points.push(`${count(upcoming.length,'pendiente')} en tu agenda${late?' y '+count(late,'anterior','anteriores'):''}`);
    const priority = personal[0]?`Empieza por «${personal[0].title}»${personal[0].time?' a las '+personal[0].time:''} (${format(personal[0].date)}).`:
      lowStock.length?`Revisa primero los pedidos para reponer «${lowStock[0].name}».`:
      quotes.length?'Haz seguimiento a las cotizaciones sin facturar.':'Tu agenda está al día para este período.';
    return reply(`Resumen · ${period.label}${lines(points,x=>x)}\n\n${priority}`, agenda(period.from),lowStock.length?ask('Ver inventario bajo','Productos por reponer'):ask('Revisar ventas','Ventas de hoy'));
  }
  if(intent==='sales'||intent==='popular'){
    if(!can('Facturación'))return restricted('Facturación');
    const rows=invoices().filter(x=>filter(range,x.date));
    if(intent==='popular' || /mas vendid|top de productos|vendedor/.test(q)){
      const salespeople=/vendedo|quien vendio/.test(q);
      if(salespeople&&!can('Vendedores'))return restricted('Vendedores');
      const totals=new Map();
      const inc=(name,value)=>totals.set(name,(totals.get(name)||0)+Number(value||0));
      const names = salespeople?new Map((d.sellers||[]).map(v=>[v.id,v.name])):null;
      for(const x of rows){
        if(salespeople)inc(names.get(x.seller)||'Sin vendedor',x.total);
        else for(const item of x.items||[]) inc(item.name||item.sku||'Sin nombre',item.qty);
      }
      const best=Array.from(totals.entries()).sort((a,b)=>b[1]-a[1]);
      return reply((salespeople?'Ventas por vendedor':'Más vendidos por cantidad')+' · '+datesLabel+'\n'+(best.length?'Primeros '+Math.min(best.length,5)+lines(best,([n,v])=>n+' · '+(salespeople?money(v):quantity(v)+' uds.')):'No hay ventas en el período.'),linksSales());
    }
    const billed=total(rows,x=>x.total);
    const average=rows.length?billed/rows.length:0;
    const current=rows.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const detail=rows.length?`\nPromedio por factura de ${money(average)}.${lines(current,x=>`${x.number} · ${format(x.date)} · ${money(x.total)}`,3)}`:'\nNo hay facturas vigentes en ese período.';
    return reply(`Ventas · ${datesLabel}\n${money(billed)} en ${count(rows.length,'factura')}.${detail}`,linksSales(),ask('Más vendidos','Productos más vendidos'+(range?.span?' '+range.span[0]:'')));
  }
  if(intent==='stock'){
    if(!can('Inventario'))return restricted('Inventario');
    const p=d.products||[];
    const lookFor=plain(input).replace(/[^a-z0-9\-_. ]/g,' ').split(/\s+/).filter(x=>x.length>1&&!/^(?:de|del|los?|las?|un[oa]?|que|articulos?|productos?|queda[n]?|por|para|en|cuanto[s]?|cuanta[s]?|me|hay|se|son|es|cual|es|la|sku|nombre|precio|stock|venta|inventario|dime|consulta|ver|mostrar|existencias?|unidades|costo|cantidad|tengo|tenemos|tienen?|mi|el|con|mis|pasame|favor|puedes|bodega|almacen|codigos?|quedaron|busca|buscar|lumi|valen?|cuestan?)$/.test(x));
    if(/\bcostos?\b/.test(q)&&!can('Clientes'))return restricted('Costos de inventario');
    const specific = /\b(hay |busca|buscar|precio|cuesta|cuestan|vale|valor|sku|codigo|costo|quedan|tenemos|stock de|existencias de|inventario de|hay de)\b/.test(q);
    const onlyOut=/agotad|se acabaron|sin (?:existencias|stock)/.test(q);
    if(specific && lookFor.length && !onlyOut && !/reponer|bajo|minimo|falta|agotando|hay productos|hay articulos/.test(q)){
      const matches=p.filter(x=>lookFor.every(w=>plain(x.name+' '+x.sku).includes(w)));
      const showCost=/\bcosto\b/.test(q)&&can('Clientes');
      return reply(!matches.length?'No encontré ese artículo. Escribe «Stock de» seguido del nombre o código.':
        count(matches.length,'coincidencia')+lines(matches,x=>`${x.name} (${x.sku}) · ${quantity(x.stock)} ${x.unit||'uds.'} · ${showCost?'Costo':'Precio'} ${money(showCost?x.cost:x.price)}`),goTo('Inventario'));
    }
    const lowStock = p.filter(x=>onlyOut?+x.stock<=0:low(x)).sort((a,b)=>a.stock-b.stock);
    const label = (!can('Clientes')||onlyOut)?'sin existencias':'en el mínimo o por debajo';
    return reply(!p.length?'Todavía no hay productos en el inventario.':
      `${count(lowStock.length,'producto')} ${label}, de ${p.length} en el catálogo.`+lines(lowStock,productLine),
      goTo('Inventario'),lowStock.length&&ask('Planear reposición','Recuérdame revisar los productos por reponer mañana a las 9'));
  }
  if(intent==='quotes'){
    if(!can('Cotizaciones de venta'))return restricted('Cotizaciones de venta');
    const all=(d.salesQuotes||[]).filter(x=>filter(range,x.date)), pending=all.filter(x=>!x.invoiceId);
    return reply(`Cotizaciones · ${datesLabel}\nHay ${all.length} en total y ${pending.length} sin facturar por ${money(total(pending,x=>x.total))}.`+lines(pending,x=>`${x.number} · ${format(x.date)} · ${money(x.total)}`),goTo('Cotizaciones de venta'));
  }
  if(intent==='credit'||intent==='debts'){
    const ar=intent==='credit', module=ar?'Cuentas por cobrar':'Cuentas por pagar';
    if(!can(module))return restricted(module);
    const names=new Map((d.clients||[]).map(x=>[x.id,x.name]));
    const late=/vencid|atrasad|en mora/.test(q);
    let rows=(ar?invoices().filter(x=>x.condition==='Crédito'):(d.debts||[]).filter(valid)).map(x=>({
      title:ar?names.get(x.client)||x.number:x.name,
      date:ar?x.dueDate:x.date, pending:Math.round(100*(Number(ar?x.total:x.amount)-Number(x.paid||0)))/100
    })).filter(x=>x.pending>0&&filter(range,x.date)&&(!late||x.date&&x.date<today));
    rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
    const overdue=rows.filter(x=>x.date&&x.date<today);
    return reply(`${module}${range?' · vencimiento '+range.label:''}${late?' · vencidas':''}\n${money(total(rows,x=>x.pending))} de saldo pendiente.${overdue.length&&!late?' De ese saldo, '+money(total(overdue,x=>x.pending))+' están vencidos.':''}`+lines(rows,x=>`${x.title} · ${money(x.pending)}${x.date?' · '+format(x.date):''}`),
    goTo(module),rows.length&&ask('Agendar revisión',`Recuérdame revisar las ${module.toLowerCase()} mañana a las 9`));
  }
  return reply('Me falta contexto para responder. Puedo ayudarte con tus ventas, inventario, tareas y los pasos para usar Lumen. Prueba «¿Cuánto vendí este mes?» o «Recuérdame llamar a Ana mañana a las 10».',ask('Resumen del negocio'),ask('Mi agenda'),ask('Ayuda'));
}

function respond(input,ctx){
  input = String(input||'').normalize('NFC').trim().slice(0,600);
  const context={items:[],data:{},can:()=>false,now:new Date(), ...ctx};
  const q=words(input), range=dates(input,context.now);
  const previous=context.previous;
  const result=(intent,item)=>({intent,...item});
  if(range?.error)return result('invalid',reply(range.error));
  const model=classify(input);
  let intent=model.intent;
  const mentions = /\b(agenda|calendario|recordatorio|tareas?|citas?|eventos?|reuniones?|reunion|pendiente)\b/.test(q);
  const explicitCreate = /^(?:agenda (?!de|del|del dia|para|por|hoy|manana|esta|este|mi)(?![0-9])\w+.+|recordatorio |tarea |cita con )/.test(q) || /\b(recu[e]rdame|recordame|agendar|agendame|agendes|agendas|programa(?:me|r|s)?|programes|anota(?:me|r|s)?|apunta(?:me|r)?|ponme|recordarme)\b/.test(q)||/\bagenda (?:un |una |el |la )?(?:reunion|cita|evento|tarea|llamada|revisar|llamar|comprar|recordatorio)\b/.test(q)||mentions&&/\b(crea(?:me|r|s)?|guarda(?:r|me)?|pon|agrega(?:me|r|s)?|registra(?:r|me)?|anade|nueva|nuevo|incluye|mete|avisa(?:me)?)\b/.test(q);
  const complete=/\b(completa|completar|termina|terminar|finaliza|finalizar|ya hice|ya termine|ya complete|ya he terminado|he terminado|marca.+(?:completad[oa]|hech[oa]|terminad[oa]|list[oa]))\b/.test(q);
  const guidance=/\b(como (?:factura|facturar|hago|hacer|funciona|puedo|creo|abro|usar|uso|agendo|cambio|registro|crear|emitir|emit[o]|convierto|genero|preparo|facturo|agregar|agrego|veo|ver|cobrar|pagar|dar|calculo|se)|ayuda (?:con|para|de)|ayudame a (?:hacer|crear|registrar|agregar|emitir)|donde|pasos para|ensename|guiame|explicame|abre|abrir|ir a|llevame|haz una factura|registra una factura|crea una factura|nueva factura)\b/.test(q);
  const follow=previous && range && /^(?:(?:y|para|de|del|en|el|la|ahora|durante|las|los) )*(?:hoy|ayer|manana|pasado|esta|este|semana|mes|ano|ultimos|proximos|proxim[oa]|[0-9]|lunes|martes|miercoles|jueves|viernes|sabado|domingo)/.test(q);
  if(guidance) intent='help';
  else if(!mentions&&/\b(borra|elimina|anula|modifica|paga|cambia|cobra|cancela)\b/.test(q))return result('readonly',reply('Desde el chat solo puedo guardar y completar tareas y eventos. Para modificar datos comerciales, entra en el módulo y revisa los cambios.',...guide(q,context.can).actions));
  else if(mentions && /\b(borra|elimina|cancela|reprograma|mueve|cambia|modifica|pospon|quita)\b/.test(q))return result('edit',reply('Abre el día en tu calendario, selecciona el pendiente y revisa los cambios antes de guardar.',agenda(range?.from||day(context.now))));
  else if(/\b(no me|no) (?:recu[e]rdes|crees|recuerdame|agendes|quiero|completes|marques)\b/.test(q))return result('cancel',reply('De acuerdo. Tu calendario sigue igual.'));
  else if(complete)intent='complete';
  else if(explicitCreate||range&&/\b(tengo (?:una? |que )|necesito |debo |reunion con |cita con |llamar a )/.test(q)&&!/\b(que|cuanto|cuales|cuando)\b/.test(q.slice(0,10)))intent='create';
  else if(follow&&['sales','popular','overview','credit','debts','agenda','quotes'].includes(previous.intent)) intent=previous.intent;
  else if(previous&&/^(?:y )?(?:las |los )?(vencid[oa]s|atrasad[oa]s|pendientes)$/.test(q)&&['credit','debts','agenda'].includes(previous.intent))intent=previous.intent;
  else if(/\b(organiza|organizar|planear|planifica|planificar|prioriz\w*|resumen|panorama|mi negocio|mi empresa|como va todo)\b/.test(q)&&!/\b(ventas|stock|inventario|facturacion|cuentas)\b/.test(q)) intent='overview';
  else if(/\b(mas vendid[oa]s?|por vendedor|quien vendio mas)\b/.test(q))intent='popular';
  else if(/\b(pagos?|pagar|deudas?|debo a|debo pagar|proveedores)\b/.test(q))intent='debts';
  else if(/\b(cobros?|cobrar|cartera|cobranza|me debe[n]?|facturas? (?:vencidas?|pendientes?)|credito|saldos? vencid\w*)\b/.test(q))intent='credit';
  else if(/\b(stock|existencias?|precios?|sku|reponer|reabastecer|inventario|productos?|agotado\w*|cuesta|unidades|cuestan|costos?)\b/.test(q))intent='stock';
  else if(/\b(cotizaci\w*|presupuestos?)\b/.test(q))intent='quotes';
  else if(/\b(ventas?|vendo|vendi\w*|facturas?|facturacion|facturamos|facturado|facture|facturo)\b/.test(q))intent='sales';
  else if(mentions || range&&/\b(que tengo|que hay|que toca|que hago|que hacer|pendientes)\b/.test(q))intent='agenda';
  else if(/^(ayuda|como |necesito ayuda|que haces|que puedes|quien eres|puedes ayudarme)/.test(q))intent='help';
  // Una coincidencia estadística nunca lleva por sí sola a una escritura.
  else if(intent==='create'||intent==='complete')intent='agenda';
  let response = answer(intent,context,q,range,input);
  if(response.text.length>3950)response.text=response.text.slice(0,3949)+'…';
  return result(intent,response);
}

// La ventana de chat conserva borradores de la sesión. El historial persistente
// contiene texto. Al recargar no se reactivan acciones de mensajes anteriores.
const glyphs={
  agenda:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m3 0h.1M7 17.5h2m3 0h2"/>',
  graph:'<path d="M4 4v16h16M8 15v-3m5 3V8m5 7V5"/>',
  plan:'<path d="m3 6 1.7 1.7L8.5 4M11 6h10M3 12l1.7 1.7L8.5 10M11 12h10M3 18l1.7 1.7L8.5 16M11 18h10"/>',
  box:'<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  send:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
  clear:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.5 1.7c-1 1.1-2 1.3-2 3.3m0 3h.01"/>',
  go:'<path d="M6 18 18 6M7 6h11v11"/>',
  confirm:'<path d="m5 12 4 4L19 6"/>',
  chat:'<path d="M3 12a9 9 0 1 1 5 8.1L3 21l.95-5A9 9 0 0 1 3 12ZM8 12h.01M12 12h.01M16 12h.01"/>',
  local:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>'
};
const icon=k=>`<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[k]||''}</svg>`;
const suggestions=[
  ['plan','Organiza mi día','Organiza mi día'],
  ['graph','Ventas de hoy','¿Cuánto vendí hoy?'],
  ['box','Revisar inventario','¿Qué productos debo reponer?'],
  ['help','Aprender a facturar','¿Cómo hago una factura?']
];
const userName = () => lumen.session.user.name?.trim().split(/\s+/)[0].slice(0,28)||'';
const root = () => document.getElementById('lumi-chat');
const $ = sel => root()?.querySelector(sel);
const api = () => window.LumenAgenda;
const isActive = s => state === s && lumen.session?.context===s.context;
let state;
function refreshComposer(){
  const box=$('textarea');
  if(!box)return;
  box.style.height='auto';
  box.style.height=Math.min(126,box.scrollHeight)+'px';
  $('.lm-send').disabled=state.busy||!box.value.trim();
}
function welcome(){
  const start=document.createElement('div');
  start.className='lm-welcome';
  start.innerHTML=`<div class="lm-portrait"><img src="/lumi.png" alt=""></div>
    <h2></h2>
    <p>Consulta tus ventas, organiza la agenda o descubre cómo usar Lumen.</p>
    <div class="lm-suggestions"></div>`;
  start.querySelector('h2').textContent=userName()?`Hola, ${userName()}. ¿Qué organizamos hoy?`:'¿Qué organizamos hoy?';
  for(const [key,title,prompt] of suggestions){
    const b=document.createElement('button');
    b.type='button'; b.className='lm-suggest';
    b.innerHTML=`<span>${icon(key)}</span><span>${title}</span>${icon('go')}`;
    b.onclick=()=>void send(prompt);
    start.querySelector('.lm-suggestions').append(b);
  }
  return start;
}
function message(row) {
  const node=document.createElement('div');
  const mine=row.role==='user';
  node.className='lm-message '+(mine?'lm-mine':'lm-answer');
  node.innerHTML=`${mine?'':'<img src="/lumi.png" alt="">'}<div class="lm-content"><div class="lm-meta"><b>${mine?'Tú':'Lumi'}</b><time></time></div><div class="lm-bubble"></div></div>`;
  node.querySelector('time').textContent=timeOf(row.createdAt);
  node.querySelector('.lm-bubble').textContent=row.text;
  return node;
}
function button(name,kind,handler,ico){
  const b=document.createElement('button');
  b.type='button'; b.className='lm-button lm-'+kind;
  if(ico)b.innerHTML=icon(ico);
  b.append(document.createTextNode(name)); b.onclick=handler;
  return b;
}
function toolbar(actions,draft){
  const node=document.createElement('div'); node.className='lm-tools';
  if(draft){
    node.append(button(draft.op==='save'?'Guardar en calendario':'Completar','primary',()=>void send('Confirmar'),'confirm'));
    if(draft.op==='save')node.append(button('Editar','ghost',()=>{
      if(state.busy || state.draft!==draft)return;
      api().edit({...draft.item});
      state.draft=null;
      node.remove();
    }));
    node.append(button('Cancelar','ghost',()=>void send('Cancelar')));
  } else for(const a of actions||[]){
    if(a.kind==='go'&&!visiblePage(a.name))continue;
    node.append(button(a.name,'ghost',()=>{
      if(a.kind==='calendar')api().open(a.date);
      else if(a.kind==='go'){if(visiblePage(a.name))go(a.name)}
      else void send(a.prompt);
    }, a.kind==='calendar'?'agenda':a.kind==='go'?'go':'chat'));
  }
  return node;
}
function present(s){
  if(!isActive(s)||!root())return;
  const log=$('.lm-log'), panel=$('.lm-scroll'), rows=s.messages;
  const empty=!rows.length&&!s.busy;
  root().classList.toggle('lm-empty',empty);
  root().classList.toggle('lm-busy',s.busy);
  log.setAttribute('aria-busy',String(s.busy));
  log.replaceChildren();
  if(empty)log.append(welcome());
  rows.forEach((row,i)=>{
    const item=message(row);
    if(i===rows.length-1&&row.role==='assistant'&&!s.busy)item.querySelector('.lm-content').append(toolbar(s.actions,s.draft));
    log.append(item);
  });
  if(s.busy){
    const busy=document.createElement('div');busy.className='lm-loading';
    busy.innerHTML='<i></i><i></i><i></i><span>Un momento…</span>';log.append(busy);
  }
  const clear=$('.lm-clear');
  clear.hidden=!rows.length;
  clear.disabled=s.busy;
  $('.lm-note').textContent=s.warning||'';
  $('.lm-note').hidden=!s.warning;
  $('.lm-quick').hidden=empty||s.busy||!!s.draft;
  refreshComposer();
  requestAnimationFrame(()=>{if(panel.isConnected)panel.scrollTop=panel.scrollHeight});
}
const newRow = (role,text) => ({role,text,createdAt:Date.now()});
async function begin(s){
  try{
    const {messages}=await api().load(true);
    if(isActive(s))s.messages=messages.slice(-100);
  }catch{
    s.warning='No pude abrir el historial. Puedes seguir consultando los datos disponibles.';
  }finally{s.busy=false;present(s)}
}
function mount(){
  document.getElementById('crumb').textContent='Lumi';
  const container=document.getElementById('content');
  if(root()&&state&&isActive(state))return;
  const extra=!!window.LumenLumiExtra?.enabled;
  container.innerHTML=`<div id="lumi-chat">
    <div class="lm-top">
      <div class="lm-heading"><img src="/lumi.png" alt=""><div><h1>Lumi</h1><span>${extra?'Asistente de Lumen':'Asistente local'}</span></div></div>
      <div class="lm-controls">
        <button class="lm-button lm-ghost lm-cal" type="button" aria-label="Abrir calendario">${icon('agenda')}<span>Calendario</span></button>
        <button class="lm-button lm-ghost lm-clear" type="button" aria-label="Borrar historial de chat" title="Borrar historial de chat" hidden>${icon('clear')}</button>
      </div>
    </div>
    <div class="lm-scroll"><div class="lm-log" role="log" aria-label="Conversación con Lumi" aria-live="polite" aria-relevant="additions"></div></div>
    <div class="lm-bottom">
      <div class="lm-quick" hidden></div>
      <p class="lm-note" role="status" hidden></p>
      <form class="lm-composer">
        <textarea rows="1" aria-label="Escribe a Lumi" placeholder="Pregúntame algo o pídeme agendar una tarea…" maxlength="600" autocomplete="off"></textarea>
        <button class="lm-send" type="submit" title="Enviar" aria-label="Enviar mensaje" disabled>${icon('send')}</button>
      </form>
      <div class="lm-hint">${icon('local')}<span>${extra?'Las preguntas abiertas pueden pasar al modelo configurado.':'IA local · Historial privado de tu usuario'}</span></div>
    </div>
  </div>`;
  const input=$('textarea');
  if(!state||!isActive(state)){
    state={context:lumen.session.context, messages:[],draft:null,previous:null,busy:true,typed:'',warning:'',actions:[]};
    state.ready=begin(state);
  }
  const s=state;
  input.value=s.typed;
  input.oninput=()=>{s.typed=input.value;refreshComposer()};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault(); if(input.value.trim()&&!s.busy)void send(input.value,true)}};
  $('.lm-composer').onsubmit=e=>{e.preventDefault();if(input.value.trim()&&!s.busy)void send(input.value,true)};
  $('.lm-cal').onclick=()=>api().open(day(new Date()));
  for(const [k,name,prompt] of [['plan','Mi día','Organiza mi día'],['agenda','Mis pendientes','Mis pendientes'],['help','Ayuda','Ayuda']]){
    $('.lm-quick').append(button(name,'hint-btn',()=>void send(prompt),k));
  }
  $('.lm-clear').onclick=async()=>{
    if(s.busy||!confirm('¿Borrar tu historial de Lumi en esta empresa? Las tareas y los eventos se conservarán.'))return;
    s.busy=true;present(s);
    try{
      await api().clearMessages();
      s.messages=[];s.draft=null;s.actions=[];s.previous=null;s.warning='';
    }catch{s.warning='No se pudo borrar el historial. Revisa la conexión y vuelve a intentarlo.'}
    finally{s.busy=false;present(s)}
  };
  present(s);
}
async function accept(draft){
  const {op,item}=draft;
  try{
    const saved=op==='save'?await api().save(item):await api().toggle(item);
    return {intent:'agenda',...reply((op==='save'?'Guardé en tu calendario':'Completé el pendiente')+' «'+saved.title+'» · '+format(saved.date)+(saved.time?' · '+saved.time:'')+'.',agenda(saved.date),ask('Mis pendientes'))};
  }catch(e){
    return {intent:'agenda',...reply(e.status===409?'Ese pendiente cambió desde que lo consultaste. Vuelve a revisar su estado.':'No pude confirmar el cambio. Revisa el día en el calendario antes de intentarlo de nuevo.',agenda(item.date))};
  }
}
async function getResponse(text,s){
  const n=words(text);
  if(s.draft){
    if(/^(si|confirmar|confirmo|adelante|guardalo|guardala|guardar|ok|dale|hazlo|completar|si por favor)$/.test(n))return accept(s.draft);
    if(/^(cancelar|cancela|no|mejor no|olvidalo|descartar)$/.test(n))return {intent:'cancel',...reply('Borrador descartado. Tu agenda sigue igual.')};
    if(s.draft.op==='save' && /^(mejor |cambia.+ |para |a |el |la |a las |manana|hoy|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo)/.test(n)){
      const r=dates(text,new Date(),true), t=clock(text);
      if(r?.error||t.error)return {...reply(r?.error||t.error),draft:s.draft};
      if(r?.from&&r?.from===r?.to||t.time)return {intent:'create',...propose({...s.draft.item,date:r?.from||s.draft.item.date,time:t.time||s.draft.item.time})};
    }
  }
  const ctx={data:db,items:[],can:visiblePage,previous:s.previous};
  let result=respond(text,ctx);
  if(['agenda','overview','complete'].includes(result.intent)){
    try{
      await api().load(true);
      ctx.items=api().list();
      result=respond(text,{...ctx,data:db});
    }catch{
      if(result.intent==='overview')result=respond('Ventas de hoy',ctx);
      else result=reply('No pude consultar la agenda. Comprueba tu conexión y vuelve a intentarlo.',agenda(day(new Date())));
      s.warning='No se pudo actualizar tu calendario.';
    }
  }
  if(result.intent==='unknown' && window.LumenLumiExtra?.enabled){
    try{
      const free=await window.LumenLumiExtra.answer(text);
      if(typeof free==='string'&&free.trim())result={intent:'extra',...reply(free.trim().slice(0,4000))};
    }catch{s.warning='No pude consultar el modelo adicional. Las funciones locales siguen disponibles.'}
  }
  return result;
}
async function send(value,fromBox=false){
  const s=state, text=String(value??'').trim().slice(0,600);
  if(!s||!text||!isActive(s))return;
  await s.ready;
  if(!isActive(s)||s.busy)return;
  s.busy=true;s.warning='';
  if(fromBox){s.typed='';if($('textarea'))$('textarea').value=''}
  const mine=newRow('user',text);
  s.messages.push(mine); present(s);
  try{
    const next=await getResponse(text,s);
    if(!isActive(s))return;
    s.draft=next.draft||null;
    s.actions=next.actions||[];
    if(next.intent && !['hello','unknown'].includes(next.intent))s.previous={intent:next.intent};
    const row=newRow('assistant',next.text);
    s.messages.push(row);
    try{s.messages=await api().appendMessages([mine,row])}
    catch{s.warning='Los últimos mensajes podrían perderse al salir. Comprueba la conexión.';s.messages=s.messages.slice(-100)}
  }catch{
    s.actions=[];s.draft=null;
    s.messages.push(newRow('assistant','No pude completar la consulta. Prueba otra vez o revisa los datos en el módulo correspondiente.'));
  }finally{
    s.busy=false;present(s);
    if(isActive(s)&&root()&&matchMedia('(pointer:fine)').matches)$('textarea').focus({preventScroll:true});
  }
}
window.LumenLumi=Object.freeze({render:mount,ask:send,respond,classify});
})();

