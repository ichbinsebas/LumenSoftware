'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => [String(d.getFullYear()).padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  const today = () => iso(new Date());
  const parse = text => new Date(text+'T12:00:00');
  const valid = s => typeof s === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
  const shift = (text,n) => {
    const d = parse(text);
    d.setDate(d.getDate()+n);
    return iso(d);
  };
  const label = (text, opts) => parse(text).toLocaleDateString('es-HN',opts);
  const monthLabel = text => label(text,{month:'long'});
  const upper = str => str.slice(0,1).toUpperCase()+str.slice(1);
  const dayLabel = text => upper(label(text,{weekday:'long',month:'long',day:'numeric'}));
  const compare = (a,b) => a.date.localeCompare(b.date) || Number(a.done)-Number(b.done)
    || (a.time||'24:00').localeCompare(b.time||'24:00') || Number(b.priority)-Number(a.priority) || a.title.localeCompare(b.title,'es');
  const icons = {
    add:'M12 5v14M5 12h14', prev:'m15 18-6-6 6-6', next:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
    chevron:'M5 12h14m-6-6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',
    flag:'M5 21V4c5-5 8 4 14 0v10c-6 4-9-5-14 0', check:'M5 12l4 4L19 6',
    edit:'m15 5 4 4m-16 12 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16z',
    calendar:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM3 10h18M8 3v4M16 3v4M8 15l2 2 5-4',
    receipt:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h4',
    remove:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    refresh:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
    time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 7v5l4 2'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;

  let selected = today(), filter='all', state = null, sessionKey = '', pending=Promise.resolve(), fetching=null;
  const copy = data => structuredClone(data);
  const current = () => lumen.session?.context;
  function enqueue(action) {
    const context = current();
    const run = pending.then(async()=>{
      if (!context || context !== current()) throw Error('Vuelve a ingresar a tu empresa.');
      if (context !== sessionKey) {
        if (sessionKey) {
          selected = today();
          filter='all';
        }
        sessionKey = context;
        state = null;
      }
      return action();
    });
    pending = run.catch(()=>{});
    return run;
  }
  function changed() {
    if ($('ag-calendar')) draw();
    window.dispatchEvent(new CustomEvent('lumen:agenda'));
  }
  async function sync(force=false) {
    if (!state || force) {
      const fresh = await lumen.api('agenda');
      const update = !state || JSON.stringify(state.items) !== JSON.stringify(fresh.items);
      state = fresh;
      if (update) changed();
    }
    return copy(state);
  }
  function load(refresh=false) {
    if (fetching && fetching.context === current() && fetching.pending === pending) return fetching.result.then(copy);
    const result = enqueue(()=>sync(refresh));
    fetching = {context:current(),pending,result};
    const reset = () => { if (fetching?.result===result) fetching = null; };
    result.then(reset,reset);
    return result;
  }
  const applyItem = data => enqueue(async()=>{
    if (!state) await sync();
    let result;
    try {
      result = await lumen.api('agenda',data);
    } catch(e) {
      if ([404,409].includes(e.status)) await sync(true).catch(()=>{});
      throw e;
    }
    const id = result.item?.id ?? result.id;
    state.items = state.items.filter(item=>item.id!==id);
    if (result.item) state.items.push(result.item);
    state.items.sort(compare);
    changed();
    return copy(result.item ?? id);
  });
  const save = item => applyItem({action:'save',item:copy(item)});
  const toggle = item => save({...item,done:!item.done});
  const remove = item => applyItem({action:'delete',id:item.id,version:item.version});
  const log = input => enqueue(async()=>{
    if (!state) await sync();
    const {messages} = await lumen.api('agenda',input);
    state.messages = messages;
    return copy(messages);
  });

  function canRead(name) {
    return lumen.admin() && visiblePage(name);
  }
  function dueDates() {
    const items=[];
    const add = (row,date,amount,module,kind,person,number) => {
      if (!valid(date) || !Number.isFinite(amount) || amount<=0 || row.cancelled || row.deleted) return;
      items.push({
        id:module+'-'+row.id, kind:'due', title:kind+' · '+person, date,time:'',priority:false,done:false,
        notes:[number,money(amount)].filter(Boolean).join(' · '), amount, readonly:true, module
      });
    };
    if (canRead('Cuentas por cobrar')) {
      const clients=new Map(db.clients.map(c=>[c.id,c.name]));
      for (const row of db.invoices) {
        if (row.condition==='Crédito') add(row,row.dueDate,balance(row),'Cuentas por cobrar','Cobro',clients.get(row.client) || 'Cliente',row.number);
      }
    }
    if (canRead('Cuentas por pagar')) {
      for (const row of db.debts) {
        const amount = Math.round((Number(row.amount)-Number(row.paid||0))*100)/100;
        add(row,row.date,amount,'Cuentas por pagar','Pago',row.name||'Proveedor',row.doc);
      }
    }
    return items;
  }
  function list() {
    if (!current()) return [];
    const own = state && sessionKey === current() ? copy(state.items) : [];
    return own.concat(dueDates()).sort(compare);
  }
  const button = (cmd,name,symbol,extra='',css='') =>
    `<button type="button" data-ag="${cmd}" class="ag-control ${css}" aria-label="${safe(name)}" title="${safe(name)}" ${extra}>${icon(symbol)}</button>`;
  function open(date=today()) {
    selected = valid(date) ? date : today();
    filter='all';
    go('Calendario');
  }

  function edit(draft={}) {
    if (draft.readonly) {
      if (canRead(draft.module) && ['Cuentas por pagar','Cuentas por cobrar'].includes(draft.module)) go(draft.module);
      return;
    }
    const modal = $('modal');
    if (modal.open || !current()) return;
    const isNew = !draft.id;
    const event = draft.kind==='event';
    const date = valid(draft.date) ? draft.date : selected;
    modal.innerHTML = `<form id="ag-editor" aria-labelledby="ag-title">
      <div class="ag-flex"><h2 id="ag-title">${isNew?'Nueva':'Editar'} actividad</h2>${button('close','Cerrar','close')}</div>
      <div class="ag-segments" role="radiogroup" aria-label="Tipo de actividad">
        <label><input type="radio" name="kind" value="task" ${event?'':'checked'}><span>${icon('check')}Tarea</span></label>
        <label><input type="radio" name="kind" value="event" ${event?'checked':''}><span>${icon('calendar')}Evento</span></label>
      </div>
      <label>Título<input name="title" required maxlength="160" placeholder="Ej. Revisar pedidos" autocomplete="off" autofocus value="${safe(draft.title)}"></label>
      <div class="ag-pair">
        <label>Fecha<input name="date" required type="date" min="0001-01-01" max="9999-12-31" value="${date}"></label>
        <label>Hora opcional<input type="time" name="time" value="${safe(draft.time)}"></label>
      </div>
      <label>Notas<textarea name="notes" rows="3" maxlength="1200" placeholder="Añade detalles de la actividad">${safe(draft.notes)}</textarea></label>
      <div class="ag-checks"><label><input name="priority" type="checkbox" ${draft.priority?'checked':''}>Prioritaria</label>
        ${isNew?'':`<label><input name="done" type="checkbox" ${draft.done?'checked':''}>Completada</label>`}</div>
      <div class="ag-help">${icon('lock')}Solo tú puedes ver esta actividad.</div>
      <div role="alert" id="ag-error" class="ag-warning"></div>
      <div class="ag-formbuttons">${isNew?'':button('remove','Eliminar actividad','remove','','ag-delete')}
        <button type="button" data-ag="close" class="secondary">Cancelar</button>
        <button type="submit" class="ag-primary">${isNew?'Guardar actividad':'Guardar cambios'}</button>
      </div></form>`;
    const form = $('ag-editor');
    const error = $('ag-error');
    for (const el of form.querySelectorAll('[data-ag="close"]')) el.onclick=()=>modal.close();
    const busy = e=>{if (form.inert) e.preventDefault()};
    modal.addEventListener('cancel',busy);
    modal.addEventListener('close',()=>modal.removeEventListener('cancel',busy),{once:true});
    async function commit(item) {
      if (form.inert) return;
      form.inert = true;
      error.textContent='';
      try {
        if (item) {
          const result = await save(item);
          selected = result.date;
          filter = 'all';
          if ($('ag-calendar')) draw();
        } else await remove(draft);
        modal.close();
        lumen.notice(item?'Actividad guardada.':'Actividad eliminada.');
      } catch (e) {
        error.textContent = e.message;
        form.inert=false;
        if (e.status===409 || e.status===404) {
          form.querySelector('[type="submit"]').disabled=true;
          const del = form.querySelector('[data-ag="remove"]');
          if (del) del.disabled=true;
        }
      }
    }
    const removeButton = form.querySelector('[data-ag="remove"]');
    if (removeButton) removeButton.onclick = ()=> {
      if (confirm('¿Eliminar esta actividad del calendario?')) void commit(null);
    };
    form.onsubmit = e=>{
      e.preventDefault();
      const input = Object.fromEntries(new FormData(form));
      if (!input.title.trim()) {
        error.textContent = 'Escribe un título para la actividad.';
        form.elements.namedItem('title').focus();
        return;
      }
      void commit({...input,priority:!!input.priority,done:!!input.done,id:draft.id,version:draft.version});
    };
    modal.showModal();
  }

  const typeNames = {task:'Tarea',event:'Evento',due:'Vencimiento'};
  function weeks(items,now) {
    const days = new Map();
    for (const item of items) {
      if (!days.has(item.date)) days.set(item.date,[]);
      days.get(item.date).push(item);
    }
    const start = selected.slice(0,7)+'-01';
    const first = parse(start);
    const offset = (first.getDay()+6)%7;
    const last = parse(start);
    last.setMonth(last.getMonth()+1,0);
    const cells = Math.max(35,Math.ceil((offset+last.getDate())/7)*7);
    let out = '';
    for (let i=-offset;i<cells-offset;i++) {
      const date = shift(start,i);
      if (!valid(date)) {
        out+='<span></span>';
        continue;
      }
      const events = days.get(date)||[];
      const title = dayLabel(date);
      const count = events.length;
      const visible = events.slice(0,2);
      const chips = visible.map(item=>`<span class="ag-chip ag-${item.kind} ${item.done?'ag-finished':''}">${item.priority&&!item.done?'! ':''}${safe(item.title)}</span>`).join('');
      const dots = [...new Set(events.map(item=>item.done?'done':item.kind))].slice(0,3)
        .map(key=>`<span class="ag-dot ag-${key}"></span>`).join('');
      out += `<button type="button" class="ag-cell ${date.slice(0,7)!==start.slice(0,7)?'ag-outside':''}" data-ag="day" data-date="${date}"
        aria-label="${title}${count?', '+count+' '+(count===1?'actividad':'actividades'):''}"
        aria-pressed="${date===selected}" tabindex="${date===selected?'0':'-1'}" ${date===now?'aria-current="date"':''}
        title="${safe([title,...events.slice(0,6).map(item=>item.title)].join(' · '))}">
        <span class="ag-cellhead"><span class="ag-number">${Number(date.slice(8))}</span>${count>2?`<span class="ag-extra">+${count-2}</span>`:''}</span>
        ${chips}<span class="ag-dots">${dots}</span></button>`;
    }
    return out;
  }

  function activity(item,now) {
    const sub = item.readonly ? item.notes : [item.time||'Todo el día',typeNames[item.kind],item.done?'Completada':''].filter(Boolean).join(' · ');
    const key = `data-id="${safe(item.id)}"`;
    return `<div class="ag-row ag-${item.kind} ${item.done?'ag-finished':''}">
      ${item.readonly?`<span class="ag-receipt">${icon('receipt')}</span>`:button('toggle',(item.done?'Reabrir ':'Completar ')+item.title,'check',key+' aria-pressed="'+item.done+'"','ag-checkbox')}
      <button type="button" class="ag-info" data-ag="edit" ${key} title="${item.readonly?'Ver '+item.module:'Editar actividad'}">
        <strong>${safe(item.title)}</strong><span>${safe(sub)}</span>
        ${!item.readonly&&item.notes?`<span class="ag-note">${safe(item.notes)}</span>`:''}
        ${item.priority&&!item.done?`<small class="ag-priority">${icon('flag')}Prioritaria</small>`:''}
        ${item.readonly?`<small class="ag-link">${item.date<now?'Vencida · ':''}Ver ${item.module.toLowerCase()}</small>`:''}
      </button>
      ${button('edit',item.readonly?'Abrir '+item.module:'Editar '+item.title,item.readonly?'chevron':'edit',key,'ag-pencil')}
    </div>`;
  }
  function sidePanel(items,now) {
    const dayItems=items.filter(item=>item.date===selected);
    const showDay = upper(label(selected,{weekday:'long'}));
    const next = items.filter(item=>!item.done && item.date>selected).slice(0,3);
    const overdue = items.filter(item=>!item.done && item.date<now);
    const dayHeading = selected===now?'Hoy':selected===shift(now,1)?'Mañana':showDay;
    const empty = `<div class="ag-empty">${icon('calendar')}<strong>${filter==='all'?'Día libre':'Sin actividades de este tipo'}</strong>
      ${filter==='all'?'<button type="button" class="ag-link" data-ag="new">Añadir actividad</button>':'<button type="button" class="ag-link" data-ag="filter" data-type="all">Quitar filtro</button>'}</div>`;
    const upcoming = next.map(item=>`<button type="button" class="ag-upcoming ag-${item.kind}" data-ag="day" data-date="${item.date}">
      <span class="ag-datebox"><b>${Number(item.date.slice(8))}</b>${monthLabel(item.date).slice(0,3)}</span>
      <span><strong>${safe(item.title)}</strong><span>${typeNames[item.kind]}${item.time?' · '+item.time:''}${item.date.slice(0,4)!==selected.slice(0,4)?' · '+item.date.slice(0,4):''}</span></span>${icon('chevron')}</button>`).join('');
    return `<div class="ag-side">
      <div class="ag-sheet ag-today">
        <div class="ag-flex"><div><span class="ag-eyebrow">${dayHeading}</span>
          <h2 id="ag-daylabel">${label(selected,{day:'numeric',month:'long'})}</h2></div>
          ${button('new','Añadir actividad el '+dayLabel(selected),'add','','ag-add')}</div>
        <div class="ag-rows" aria-labelledby="ag-daylabel">${dayItems.map(item=>activity(item,now)).join('')||empty}</div>
      </div>
      ${overdue.length?`<button type="button" class="ag-overdue" data-ag="day" data-date="${overdue[0].date}">${icon('time')}${overdue.length===1?'1 actividad vencida':overdue.length+' actividades vencidas'}${icon('chevron')}</button>`:''}
      ${next.length?`<div class="ag-sheet ag-coming"><h3>Próximas actividades</h3>${upcoming}</div>`:''}
    </div>`;
  }
  function moveMonth(delta) {
    const month = parse(selected.slice(0,7)+'-01');
    month.setMonth(month.getMonth()+delta);
    if (valid(iso(month))) selectMonth(iso(month).slice(0,7));
  }
  function selectMonth(value) {
    if (!valid(value+'-01')) return;
    const end = parse(value+'-01');
    end.setMonth(end.getMonth()+1,0);
    selected = value+'-'+pad(Math.min(Number(selected.slice(8)),end.getDate()));
    draw();
  }
  function chooseDate(value,focusDay) {
    if (!valid(value)) return;
    selected = value;
    draw();
    if (focusDay) $('ag-calendar')?.querySelector('[data-ag="day"][aria-pressed="true"]')?.focus({preventScroll:true});
  }
  async function click(e) {
    const target=e.target.closest('button[data-ag]');
    if (!target || target.disabled) return;
    const {ag,id,date,type} = target.dataset;
    if (ag==='day') return chooseDate(date,true);
    if (ag==='new') return edit({kind:filter==='event'?'event':'task'});
    if (ag==='filter') {
      filter=type;
      draw();
      $('ag-calendar')?.querySelector('[data-type="'+filter+'"]')?.focus({preventScroll:true});
      return;
    }
    if (ag==='today') chooseDate(today());
    if (ag==='prev') moveMonth(-1);
    if (ag==='next') moveMonth(1);
    if (ag==='reload') {
      lumen.notice('');
      target.disabled=true;
      try {await load(true);draw()} catch (err) {lumen.notice(err.message,true)}
      finally {target.disabled=false}
      return;
    }
    if (['today','prev','next'].includes(ag)) $('ag-calendar')?.querySelector('[data-ag="'+ag+'"]')?.focus({preventScroll:true});
    if (!id) return;
    const item = list().find(row=>row.id===id);
    if (!item) return;
    if (ag==='edit') return edit(item);
    if (ag==='toggle' && !item.readonly) {
      target.disabled=true;
      try {
        await toggle(item);
        $('ag-calendar')?.querySelector('[data-ag="toggle"][data-id="'+item.id+'"]')?.focus({preventScroll:true});
      } catch(err) {lumen.notice(err.message,true)}
      finally {target.disabled=false}
    }
  }
  function arrows(e) {
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    if (!e.target.classList.contains('ag-cell') || !Object.hasOwn(offset,e.key)) return;
    e.preventDefault();
    chooseDate(shift(selected,offset[e.key]),true);
  }
  function draw() {
    const view=$('ag-calendar');
    if (!view || !state) return;
    const now=today();
    const items = list();
    const filtered = filter==='all'?items:items.filter(i=>i.kind===filter);
    const options = [['all','Todo'],['task','Tareas'],['event','Eventos']];
    if (canRead('Cuentas por cobrar')||canRead('Cuentas por pagar')) options.push(['due','Vencimientos']);
    view.innerHTML=`<div class="ag-header ag-flex"><div><h1>Calendario</h1>
        <p>${options.length>3?'Tus actividades privadas y los vencimientos de tu empresa.':'Tus tareas y eventos, visibles solo para ti.'}</p></div>
        <button type="button" data-ag="new" class="ag-primary">${icon('add')}Nueva actividad</button>
      </div>
      <div class="ag-layout">
        <div class="ag-sheet ag-month">
          <div class="ag-toolbar ag-flex">
            <div class="ag-monthpicker">
              <h2 aria-live="polite">${upper(monthLabel(selected))} <span>${selected.slice(0,4)}</span></h2>${icon('down')}
              <input type="month" value="${selected.slice(0,7)}" min="0001-01" max="9999-12" aria-label="Elegir mes y año">
            </div>
            <div class="ag-tools">${button('prev','Mes anterior','prev',selected.startsWith('0001-01')?'disabled':'')}
              <button data-ag="today" class="ag-control" type="button">Hoy</button>
              ${button('next','Mes siguiente','next',selected.startsWith('9999-12')?'disabled':'')}</div>
          </div>
          <div class="ag-filters" role="group" aria-label="Filtrar actividades">
            ${options.map(([key,text])=>`<button type="button" data-ag="filter" data-type="${key}" aria-pressed="${filter===key}">${key==='all'?'':`<span class="ag-dot ag-${key}"></span>`}${text}</button>`).join('')}
          </div>
          <div class="ag-week" aria-hidden="true">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=>`<span>${d}</span>`).join('')}</div>
          <div class="ag-grid" role="group" aria-label="Selecciona el día con las flechas del teclado">${weeks(filtered,now)}</div>
          <div class="ag-foot ag-flex"><span>${icon('lock')}Agenda personal</span><button data-ag="reload" type="button">${icon('refresh')}Actualizar</button></div>
        </div>
        ${sidePanel(filtered,now)}
      </div>`;
    const picker=view.querySelector('[type="month"]');
    picker.onchange=()=>selectMonth(picker.value);
    picker.onclick=()=>{try{picker.showPicker?.()}catch{}};
  }
  function render() {
    if ($('crumb')) $('crumb').textContent='Calendario';
    $('content').innerHTML='<div id="ag-calendar"><h1>Calendario</h1><p role="status">Cargando agenda…</p></div>';
    const view=$('ag-calendar');
    view.onclick=click;
    view.onkeydown=arrows;
    if (state && current()===sessionKey) draw();
    load(true).then(()=>{
      if (view.isConnected && !view.querySelector('.ag-grid')) draw();
    }).catch(error=>{
      if (!view.isConnected) return;
      if (state) lumen.notice(error.message,true);
      else view.innerHTML=`<p class="ag-warning" role="alert">${safe(error.message)}</p><button class="ag-primary" type="button" data-ag="reload">Volver a intentar</button>`;
    });
  }
  window.addEventListener('focus',()=>{
    if ($('ag-calendar') && !$('modal').open && current()) load(true).catch(error=>lumen.notice(error.message,true));
  });
  window.LumenAgenda = Object.freeze({
    render, redraw:draw, open, load, list, edit, save, toggle, remove,
    appendMessages:messages=>log({action:'append',messages:copy(messages)}),
    clearMessages:()=>log({action:'clear'})
  });
})();
