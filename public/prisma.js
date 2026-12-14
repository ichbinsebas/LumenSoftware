'use strict';
// Interfaz Prisma. La información de negocio conserva el modelo y las operaciones del servidor Lumen.
window.Prisma = (() => {
 const id = key=>document.getElementById(key), one = q=>document.querySelector(q);
 const icons={
  search:'<circle cx="10.5" cy="10.5" r="6.9"/><path d="m16 16 5 5"/>',
  menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
  collapse:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m7-11-3 3 3 3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  home:'<rect x="3" y="3" width="7" height="7" rx="1.65"/><rect x="14" y="3" width="7" height="7" rx="1.65"/><rect x="3" y="14" width="7" height="7" rx="1.65"/><rect x="14" y="14" width="7" height="7" rx="1.65"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h.05m4 0h.05m4 0h.05M8 17.5h.05m4 0h.05"/>',
  lumi:'<path d="M10 3.5c1.8 6.4 2.2 6.9 8.5 8.5-6.3 1.7-6.7 2-8.5 8.5C8.3 14 8 13.7 1.5 12 8 10.4 8.3 9.9 10 3.5ZM19 2v6m-3-3h6m-2 11v4m-2-2h4"/>',
  bell:'<path d="M6 9a6 6 0 0 1 12 0c0 5 2.6 6.5 2.6 7.5 0 .8-.6 1.2-1.5 1.2H4.9c-.9 0-1.5-.4-1.5-1.2C3.4 15.5 6 14 6 9ZM9.5 20.5a4 4 0 0 0 5 0"/>',
  building:'<path d="M3 21h18M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17m0-13h4v13M8 7h.3M11.6 7h.3M8 10.5h.3m3.3 0h.3M8 14h.3m3.3 0h.3M9 21v-3h2v3"/>',
  users:'<circle cx="9" cy="7.5" r="3.5"/><path d="M2.5 20v-1.5A4.5 4.5 0 0 1 7 14h4a4.5 4.5 0 0 1 4.5 4.5V20m0-16a3.7 3.7 0 0 1 0 7m2 3a4.5 4.5 0 0 1 4 4.5V20"/>',
  exit:'<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m6-13 5 5-5 5M9 12h12"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',
  right:'<path d="M4 12h16M14 6l6 6-6 6"/>',send:'<path d="M12 20V4m-7 7 7-7 7 7"/>',arrow:'<path d="M5 19 18.5 5.5M7 5.5h11.5V17"/>',
  doc:'<path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21ZM9 7h6m-6 4h6m-6 4h3"/>',
  cash:'<rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.1m11.8 0h.1"/>',
  wallet:'<path d="M19 9V6H5a2 2 0 0 1 0-4h11m-13 2v14a2 2 0 0 0 2 2h14v-5M21 9h-5a3 3 0 0 0 0 6h5zM16.5 12h.1"/>',
  box:'<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  down:'<path d="m6 9 6 6 6-6"/>',next:'<path d="m9 6 6 6-6 6"/>',check:'<path d="m5 12 5 5L19 7"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  task:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m7.5 12 3 3 6-6"/>',
  graph:'<path d="M4 3v17h17M8 15l5-6 3 3 5-7"/>'
 };
 const ico=k=>`<svg class="p-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.doc}</svg>`;
 const mobile=()=>matchMedia('(max-width:880px)').matches;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const read=(k,d='')=>{try{return localStorage.getItem('prisma-'+k)??d}catch{return d}};
 const store=(k,v)=>{try{localStorage.setItem('prisma-'+k,v)}catch{}};
 const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 const initials=s=>String(s??'').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
 const datePlus=(n=0,base=localDate())=>{let d=new Date(base+'T12:00:00');d.setDate(d.getDate()+n);return localDate(d)};
 const fmt=(s,opt={day:'numeric',month:'short'})=>{const d=new Date(s+'T12:00:00');return Number.isFinite(+d)?d.toLocaleDateString('es-HN',opt).replace(/\./g,''):'Sin fecha'};
 const nice=s=>s[0].toUpperCase()+s.slice(1);
 let current='',abortScene,range=7,agendaDay,drawerOpen=false,hiddenPet=false,showList=[],activeResult=0;
 const allInvoices=()=>db.invoices.filter(x=>!x.cancelled&&!x.deleted);
 const lowStock=()=>db.products.filter(p=>Number(p.stock)<=Number(p.min||0));
 function scene(el,login){
  if(!el||!window.PrismScene)return;
  const fx=PrismScene(el);
  if(!fx)return;
  const observer=new ResizeObserver(resize),vis=new IntersectionObserver(([e])=>{visible=e.isIntersecting;wake()});
  let frame=0,last=-100,elapsed=0,x=0,y=0,tx=0,ty=0,visible=true,dead=false,stopped=false;
  function paint(ts){
   frame=0;if(!visible||dead||document.hidden||stopped)return;
   if(ts-last>28||reduce.matches){
    if(last>=0)elapsed+=Math.min(85,ts-last);
    x+=(tx-x)*.08;y+=(ty-y)*.08;last=ts;
    fx.draw({time:elapsed/1000,x,y,mobile:login,reduced:reduce.matches,gentle:!login})
   }
   if(!reduce.matches)wake()
  }
  function wake(){if(!dead&&visible&&!document.hidden&&!frame&&!stopped)frame=requestAnimationFrame(paint)}
  function resize(){
   if(!el.clientWidth||!el.clientHeight)return;
   fx.resize(el.clientWidth,el.clientHeight,Math.min(2,devicePixelRatio));last=-100;
   if(stopped)fx.draw({time:elapsed/1000,x,y,mobile:login,reduced:reduce.matches,gentle:!login});
   else wake()
  }
  function point(e){tx=(e.clientX/innerWidth-.5)*1.8;ty=(e.clientY/innerHeight-.5)*1.8}
  observer.observe(el);vis.observe(el);resize();window.addEventListener('pointermove',point,{passive:true});document.addEventListener('visibilitychange',wake);reduce.addEventListener('change',wake);
  function dispose(){dead=true;cancelAnimationFrame(frame);observer.disconnect();vis.disconnect();window.removeEventListener('pointermove',point);document.removeEventListener('visibilitychange',wake);reduce.removeEventListener('change',wake);fx.destroy()}
  dispose.stop=stop=>{if(stopped===stop)return;stopped=stop;last=-100;if(!stop)wake()};
  return dispose
 }
 function accessShow(){
  const canvas=id('access-prism'),prism=scene(canvas,true),panel=one('#access .access-brand');
  const controls=id('access-controls'),pause=id('access-pause'),portrait=one('#access-lumi img');
  if(!panel||!controls||!portrait||!pause)return prism;
  const buttons=[...controls.querySelectorAll('[data-slide]')],copies=[...panel.querySelectorAll('[data-copy]')];
  const delay=7200;
  let active=0,paused=false,visible=true,ready=false,disposed=false,remaining=delay,since=0,timer=0,progress=null;
  const canPlay=()=>ready&&!paused&&visible&&!document.hidden&&!disposed;
  function sync(){
   if(disposed)return;
   const running=canPlay();
   panel.classList.toggle('out-of-view',!visible||document.hidden);
   panel.classList.toggle('paused',paused);
   prism?.stop(paused||active!==0||!visible||document.hidden);
   const label=paused?'Reanudar presentación':'Pausar presentación';
   pause.title=label;pause.setAttribute('aria-label',label);
   if(!running){
    if(timer){clearTimeout(timer);timer=0;remaining=Math.max(0,remaining-(performance.now()-since))}
    progress?.pause();
    return
   }
   if(timer)return;
   since=performance.now();
   timer=setTimeout(()=>select((active+1)%buttons.length),remaining);
   progress?.play()
  }
  function select(n){
   if(disposed)return;
   clearTimeout(timer);timer=0;remaining=delay;active=n;
   progress?.cancel();progress=null;
   const name=buttons[n].dataset.slide;
   panel.dataset.scene=name;
   copies.forEach(copy=>copy.setAttribute('aria-hidden',String(copy.dataset.copy!==name)));
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
   if(!reduce.matches&&buttons[n].animate){
    const track=buttons[n].querySelector('i');
    progress=track.animate([{transform:'scaleX(.12)'},{transform:'scaleX(1)'}],{duration:delay,fill:'forwards'});
    progress.pause()
   }
   sync()
  }
  function start(){
   if(ready||disposed||!portrait.naturalWidth)return;
   ready=true;controls.hidden=false;select(0)
  }
  const visibility=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()});
  visibility.observe(panel);
  const toggle=()=>{paused=!paused;sync()};
  const choice=e=>{const b=e.target.closest('[data-slide]');if(b)select(buttons.indexOf(b))};
  const motion=()=>{if(ready)select(active)};
  pause.addEventListener('click',toggle);controls.addEventListener('click',choice);
  document.addEventListener('visibilitychange',sync);reduce.addEventListener('change',motion);
  if(portrait.complete)start();else portrait.addEventListener('load',start,{once:true});
  return ()=>{
   disposed=true;clearTimeout(timer);progress?.cancel();visibility.disconnect();prism?.();
   portrait.removeEventListener('load',start);pause.removeEventListener('click',toggle);
   controls.removeEventListener('click',choice);document.removeEventListener('visibilitychange',sync);reduce.removeEventListener('change',motion)
  }
 }
 abortScene=accessShow();
 const modules=()=>navModules.map(m=>({...m,items:m.items.filter(i=>visiblePage(i.page))})).filter(m=>m.items.length);
 const primary=[['Inicio','home'],['Calendario','calendar'],['Lumi','lumi']];
 const settings=[['Empresa','building'],['Usuarios','users']];
 function nav(){
  const nav=id('nav'),scroll=nav.scrollTop;
  const button=([name,key])=>`<button type="button" class="nav-root ${name===page?'active':''}" title="${name}" data-to="${name}" ${name===page?'aria-current="page"':''}>${ico(key)}<span>${name}</span>${key==='lumi'?'<i>IA</i>':''}</button>`;
  nav.innerHTML=primary.filter(([p])=>visiblePage(p)).map(button).join('')+'<div class="nav-caption">Operaciones</div>'+modules().map(m=>{
   const open=expanded.has(m.id),active=m.items.some(i=>page===i.page);
   return `<div class="nav-group"><button class="nav-root nav-module ${active?'module-current':''}" id="toggle-${m.id}" title="${m.label}" type="button" aria-controls="children-${m.id}" aria-expanded="${open}" data-group="${m.id}">${navIcon(m.icon)}<span>${m.label}</span><svg viewBox="0 0 24 24" fill="none" class="nav-chevron ${open?'open':''}" stroke="currentColor" stroke-width="2" aria-hidden="true">${icons.next}</svg></button>
   <div id="children-${m.id}" class="nav-children" ${open?'':'hidden'}>${m.items.map(i=>`<button type="button" data-to="${i.page}" class="nav-child ${i.page===page?'active':''}" ${i.page===page?'aria-current="page"':''}>${i.label}</button>`).join('')}</div></div>`
  }).join('')+(lumen.admin()?'<div class="nav-caption">Configuración</div>'+settings.map(button).join(''):'');
  nav.scrollTop=scroll;
  id('avatar').textContent=initials(lumen.session.user.name);
  requestAnimationFrame(()=>{const a=nav.querySelector('[aria-current]');if(!a)return;const r=a.getBoundingClientRect(),b=nav.getBoundingClientRect();if(r.top<b.top||r.bottom>b.bottom)nav.scrollTop+=r.top-b.top-16});
 }
 function enter(next){
  abortScene?.();abortScene=null;
  if(current!==next)close();
  current=next;
  id('content').dataset.view=next;
  id('app').dataset.view=next;
  id('pet').hidden=hiddenPet||next==='Lumi';
  if(next==='Lumi')id('crumb').textContent='Asistente / Lumi';
  if(next!=='Lumi'&&id('pet').style.left)requestAnimationFrame(()=>window.dispatchEvent(new Event('prisma:ajustar-mascota')));
  updateCount();
  if(next==='Calendario')id('crumb').textContent='Calendario';
  document.title=next+' · '+lumen.session.company.name+' · Lumen';
  if(location.hash==='#lumi'&&next!=='Lumi'||location.hash==='#calendario'&&next!=='Calendario')history.replaceState(null,'',location.pathname+location.search);
 }
 function setRail(hide){
  id('app').classList.toggle('mini',hide);
  one('[data-collapse]').setAttribute('aria-label',hide?'Expandir menú':'Contraer menú');store('mini',hide?'1':'0')
 }
 function drawer(open){
  drawerOpen=open;id('app').classList.toggle('drawer-open',open);id('veil').hidden=!open;
  id('rail').inert=mobile()&&!open;
  id('drawer').setAttribute('aria-expanded',open);
  if(mobile())id('app').querySelector('main').inert=open;
  if(open)one('[data-collapse]').focus()
 }
 function hidePop(){id('dropdown').hidden=true;id('create').setAttribute('aria-expanded','false');id('notifs').setAttribute('aria-expanded','false')}
 function close(){drawer(false);hidePop();if(id('palette').open)id('palette').close()}
 function actions(){
  const opts=[
   ['Factura','doc',()=>newInvoice()],['Cotización de venta','doc',()=>salesQuoteForm()],
   ['Tarea','task',()=>LumenAgenda.edit({kind:'task',date:localDate()})],
   ['Evento','calendar',()=>LumenAgenda.edit({kind:'event',date:localDate()})]];
  if(lumen.admin())opts.splice(2,0,['Cliente','users',()=>editPerson('clients')],['Producto','box',()=>editProduct()],['Vendedor','users',()=>editPerson('sellers')]);
  return opts;
 }
 function alerts(){
  const items=(window.LumenAgenda?.list()||[]).filter(t=>!t.done&&t.date<=localDate());
  let list=items.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.title,t.kind==='due'?'wallet':'calendar',()=>LumenAgenda.open(t.date),t.date===localDate()?'Hoy':fmt(t.date)]);
  const low=lowStock();if(low.length)list.unshift([low.length===1?'1 producto con stock bajo':low.length+' productos con stock bajo','box',()=>go('Inventario'),'Inventario']);
  return list
 }
 function updateCount(){const n=alerts().length;id('notifs').innerHTML=ico('bell')+(n?'<i></i>':'');id('notifs').title=n?n+' avisos pendientes':'Sin avisos'}
 function popup(which){
  const drop=id('dropdown'),visible=drop.dataset.key===which&&!drop.hidden;
  hidePop();if(visible)return;
  const create=which==='create',opts=create?actions():alerts();
  drop.dataset.key=which;drop.innerHTML=`<strong>${create?'Crear en Lumen':'Notificaciones'}</strong>`+opts.map(([title,icon,,note],i)=>`<button type="button" data-item="${i}">${ico(icon)}<span>${esc(title)}${note?'<small>'+esc(note)+'</small>':''}</span></button>`).join('')+(opts.length?'':'<p>Todo al día. Sin avisos pendientes.</p>');
  drop.onclick=e=>{const btn=e.target.closest('[data-item]');if(btn){close();opts[Number(btn.dataset.item)][2]()}};
  drop.hidden=false;id(which).setAttribute('aria-expanded','true')
 }
 function openSearch(){
  close();const box=id('palette');
  box.innerHTML=`<div class="palette-line">${ico('search')}<input id="findbox" placeholder="Buscar módulos, productos o acciones…" autocomplete="off" aria-label="Buscar"><button aria-label="Cerrar buscador" id="exit-search">Esc</button></div><div id="findlist"></div>`;
  box.showModal();id('exit-search').onclick=close;
  const q=id('findbox');q.focus();
  const doResult=i=>{if(!showList[i])return;close();showList[i][2]()};
  const mark=i=>{activeResult=i;box.querySelectorAll('[data-hit]').forEach((b,j)=>b.classList.toggle('active',i===j));box.querySelector('[data-hit].active')?.scrollIntoView({block:'nearest'})};
  function find(){
   const value=norm(q.value.trim());
   let list=[...primary,...settings,['Mi perfil','users']].filter(([p])=>visiblePage(p)).map(([p,k])=>[p,k,()=>go(p),'Sección']);
   for(const m of modules())for(const item of m.items)list.push([item.label,m.id==='inventory'?'box':'doc',()=>go(item.page),m.label]);
   list.push(...actions().map(([n,k,fn])=>['Crear '+n.toLowerCase(),k,fn,'Acción']));
   showList=value?list.filter(([n,,,k])=>norm(n+' '+k).includes(value)):[...list.slice(0,5),...list.slice(-actions().length)];
   if(value){
    const records=(rows,make,key,p,term)=>{for(const row of rows){if(showList.length>=60)break;let n=make(row);if(norm(n).includes(value))showList.push([n,key,()=>{go(p);const search=id('search');if(search){search.value=term(row);filterRows(search.value)}},p])}};
    records(db.products,p=>p.name+' · '+p.sku,'box','Inventario',p=>p.sku);
    if(lumen.admin())records(db.clients,c=>c.name,'users','Clientes',c=>c.name);
    for(const x of db.invoices)if(showList.length<60&&!x.deleted&&norm(x.number+' '+client(x.client)).includes(value))showList.push([x.number+' · '+client(x.client),'doc',()=>viewInvoice(x.id),'Facturación']);
   }
   id('findlist').innerHTML=showList.map(([n,k,,info],i)=>`<button data-hit="${i}">${ico(k)}<span>${esc(n)}</span><small>${esc(info)}</small></button>`).join('')||'<p>No hay coincidencias. Prueba otro nombre o código.</p>';mark(0)
  }
  q.oninput=find;
  q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doResult(activeResult)}else if(['ArrowUp','ArrowDown'].includes(e.key)&&showList.length){e.preventDefault();mark((activeResult+(e.key==='ArrowDown'?1:-1)+showList.length)%showList.length)}};
  id('findlist').onclick=e=>{const b=e.target.closest('[data-hit]');if(b)doResult(+b.dataset.hit)};find()
 }

 function schedule(){
  const target=id('today-card');if(!target)return;
  const today=localDate();if(!agendaDay)agendaDay=today;
  const tasks=LumenAgenda.list(),visible=tasks.filter(t=>t.date===agendaDay),start=datePlus(-((new Date(today+'T12:00:00').getDay()+6)%7));
  target.innerHTML=`<div class="p-head"><h3>Mi agenda</h3><button id="full-week" aria-label="Abrir calendario" title="Abrir calendario">${ico('arrow')}</button></div>
  <div class="p-week">${Array.from({length:7},(_,i)=>{
    const d=datePlus(i,start);
    return `<button data-date="${d}" title="${fmt(d)}" aria-pressed="${d===agendaDay}" class="${d===today?'now':''} ${tasks.some(t=>t.date===d&&!t.done)?'busy':''}"><small>${'LMXJVSD'[i]}</small>${+d.slice(8)}</button>`
  }).join('')}</div>
  <div class="p-agenda">${visible.slice(0,3).map((t,j)=>`<button class="p-event ${t.kind} ${t.done?'done':''}" data-event="${j}"><i></i><span>${esc(t.title)}</span><small>${t.done?ico('check'):t.time||'Todo el día'}</small></button>`).join('')||'<p>No hay pendientes para '+(today===agendaDay?'hoy':fmt(agendaDay))+'.</p>'}</div>
  <div class="p-flex"><button id="add-task">${ico('plus')}Añadir tarea</button>${visible.length>3?'<button id="all-tasks">Ver '+visible.length+'</button>':''}</div>`;
  target.onclick=e=>{
   let b=e.target.closest('button');if(!b)return;
   if(b.dataset.date){agendaDay=b.dataset.date;schedule()}
   if(b.id==='full-week'||b.id==='all-tasks')LumenAgenda.open(agendaDay);
   if(b.id==='add-task')LumenAgenda.edit({kind:'task',date:agendaDay});
   if(b.hasAttribute('data-event')){const t=visible[+b.dataset.event];if(t.readonly)go(t.module);else LumenAgenda.edit(t)}
  }
 }
 function graph(){
  const chart=id('chart-area');
  if(!chart)return;
  const inv=allInvoices(),values=new Map();
  for(const x of inv)values.set(x.date,(values.get(x.date)||0)+Number(x.total));
  const series=Array.from({length:range},(_,i)=>{const date=datePlus(i+1-range);return {date,value:values.get(date)||0}});
  const before=sum(inv.filter(x=>x.date>=datePlus(1-2*range)&&x.date<series[0].date),x=>x.total);
  const total=sum(series,x=>x.value),diff=before?(total-before)/before*100:null;
  const max=Math.max(...series.map(x=>x.value),1),mag=10**Math.floor(Math.log10(max)),step=Math.ceil(max*4/mag)*mag/16;
  const cap=step*4;
  const pts=series.map((s,i)=>[i*560/(range-1),150-s.value*150/cap]);
  const path=pts.reduce((s,[x,y],i)=>{if(!i)return 'M0 '+y;const [a,b]=pts[i-1],c=(x+a)/2;return s+` C${c},${b} ${c},${y} ${x},${y}`},'');
  const compact=v=>v>=1000000?+(v/1000000).toFixed(1)+' M':v>=1000?+(v/1000).toFixed(1)+' k':+v.toFixed(2);
  chart.innerHTML=`<div class="p-total"><b>${money(total)}</b>${diff===null?'':`<span class="${diff<0?'down':''}" title="Frente a los ${range} días anteriores">${diff>=0?'↗':'↘'} ${Math.abs(diff).toFixed(1)} %</span>`}</div>
  <div class="graphbox"><div class="plot">
  ${[0,1,2,3,4].map(i=>`<div class="rule" style="top:${i*25}%"><small>${compact((4-i)*step)}</small></div>`).join('')}
  <svg viewBox="0 0 560 150" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--primary)" stop-opacity=".23"/><stop offset="100%" stop-color="var(--primary)" stop-opacity=".01"/></linearGradient><linearGradient id="lineGrad"><stop stop-color="#14b5ee"/><stop offset=".53" stop-color="var(--primary)"/><stop offset="1" stop-color="#8453ff"/></linearGradient></defs>
  <path d="${path} L560 150 L0 150 Z" fill="url(#areaGrad)"/><path d="${path}" fill="none" stroke="url(#lineGrad)" stroke-width="3.2" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>
  ${series.map((s,i)=>`<button type="button" class="point ${i===range-1?'end':''}" style="left:${pts[i][0]/5.6}%;top:${pts[i][1]/1.5}%;--w:${96/(range-1)}%" aria-label="${fmt(s.date)}, ${money(s.value)}" data-n="${i}" tabindex="${i===0?0:-1}"><span>${fmt(s.date)} · ${money(s.value)}</span></button>`).join('')}
  </div><div class="x-legend">${Array.from({length:range===7?7:6},(_,i)=>{const d=series[Math.round(i*(range-1)/(range===7?6:5))].date;return `<small>${range===7?nice(fmt(d,{weekday:'short'})):fmt(d)}</small>`}).join('')}</div></div>`;
  for(const b of chart.querySelectorAll('.point')){
   b.onkeydown=e=>{const n=+b.dataset.n+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0);if(n!==+b.dataset.n)chart.querySelector('[data-n="'+n+'"]')?.focus()};
   b.onclick=()=>b.focus()
  }
 }
 function home(){
  id('crumb').textContent='Inicio';
  const inv=allInvoices(),now=localDate(),low=lowStock(),user=lumen.session.user;
  const todayInv=inv.filter(x=>x.date===now),recent=[...inv].reverse().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5);
  const metrics=[
   ['Ventas de hoy',money(sum(todayInv,x=>x.total)),'cash','Ventas'],
   ['Por cobrar',money(sum(inv,balance)),'wallet',visiblePage('Cuentas por cobrar')?'Cuentas por cobrar':'Facturación'],
   ['Facturas vigentes',inv.length,'doc','Facturación'],
   ['Stock bajo',low.length,'box','Inventario']
  ];
  id('content').innerHTML=`<div class="prisma-home">
   <div class="welcome"><canvas aria-hidden="true" id="prism-home"></canvas><div class="welcome-text">
    <div class="p-date">${ico('sun')}${nice(fmt(now,{weekday:'long',day:'numeric',month:'long'}))}</div>
    <h1>Hola, <em>${esc(user.name.trim().split(/\s/)[0])}.</em></h1>
    <form id="intro-ask">${ico('lumi')}<input type="text" maxlength="650" aria-label="Pregúntale a Lumi" id="ask-start" autocomplete="off" placeholder="Pregúntale a Lumi sobre tu negocio…"><button aria-label="Enviar a Lumi" title="Abrir chat con Lumi">${ico('send')}</button></form>
   </div></div>
   <div class="indicators">${metrics.map(([label,value,key,to])=>`<button class="metric p-${key}" data-to="${to}"><span><i>${ico(key)}</i>${label}${ico('arrow')}</span><b class="${String(value).length>14?'tight':''}">${value}</b></button>`).join('')}</div>
   <div class="p-pair"><article class="p-card sales-chart"><div class="p-head"><h3>Ventas</h3><select id="range-pick" aria-label="Período de ventas">${[7,14,30].map(n=>`<option value="${n}" ${n===range?'selected':''}>Últimos ${n} días</option>`).join('')}</select></div><div id="chart-area"></div></article>
    <article class="p-card" id="today-card"></article></div>
   <div class="p-pair"><article class="p-card"><div class="p-head"><h3>Facturas recientes</h3><button data-to="Facturación">Ver todas ${ico('right')}</button></div>
    <div class="latest">${recent.map((x,i)=>`<button data-invoice="${i}"><i>${esc(initials(client(x.client)))}</i><span>${esc(client(x.client))}<small>${esc(x.number)} · ${fmt(x.date)}</small></span><u class="${balance(x)?'pending':''}">${balance(x)?'Por cobrar':'Pagada'}</u><strong>${money(x.total)}</strong></button>`).join('')||'<p>Tus próximas facturas aparecerán aquí.</p><button id="first-inv">Crear factura</button>'}</div></article>
    <article class="p-card"><div class="p-head"><h3>Por reponer</h3><button data-to="Inventario" title="Ver inventario" aria-label="Ver inventario">${ico('arrow')}</button></div>
    <div class="latest">${low.slice(0,5).map((p,j)=>`<button data-stock="${j}"><i>${ico('box')}</i><span>${esc(p.name)}<small>${esc(p.sku)} · Mínimo ${esc(p.min)}</small></span><strong>${esc(p.stock)} ud.</strong></button>`).join('')||'<p>'+(db.products.length?'Todos los productos superan su mínimo.':'Agrega productos para controlar sus existencias.')+'</p><button data-to="Inventario">Abrir inventario</button>'}</div></article></div>
    <div class="p-extras"><button data-to="Ventas">${ico('graph')}Rendimiento por vendedor</button><button id="p-export">Exportar ventas</button><button id="p-backup">Respaldo JSON</button></div>
  </div>`;
  abortScene=scene(id('prism-home'),false);graph();schedule();updateCount();
  id('intro-ask').onsubmit=e=>{e.preventDefault();const text=id('ask-start').value.trim();go('Lumi');if(text)LumenLumi.ask(text)};
  id('range-pick').onchange=e=>{range=Number(e.target.value);graph()};
  id('p-export').onclick=exportCSV;id('p-backup').onclick=backup;
  if(id('first-inv'))id('first-inv').onclick=()=>newInvoice();
  one('.prisma-home').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.invoice)viewInvoice(recent[+b.dataset.invoice].id);
   if(b.dataset.stock){const p=low[+b.dataset.stock];go('Inventario');id('search').value=p.sku;filterRows(p.sku)}
  }
 }

 function pet(){
  const b=id('pet-grab'),p=id('pet');let drag=null,moved=false;
  function place(x,y){
   const left=Math.max(10,Math.min(x,innerWidth-p.offsetWidth-10)),top=Math.max(10,Math.min(y,innerHeight-p.offsetHeight-10));
   p.style.left=left+'px';p.style.top=top+'px';p.style.right=p.style.bottom='auto'
  }
  const adjust=()=>{if(!p.hidden&&p.style.left)place(p.offsetLeft,p.offsetTop)};
  addEventListener('resize',adjust);
  addEventListener('prisma:ajustar-mascota',adjust);
  b.onpointerdown=e=>{if(e.button||!e.isPrimary)return;moved=false;drag=[e.clientX,e.clientY,p.offsetLeft,p.offsetTop];b.setPointerCapture(e.pointerId)};
  b.onpointermove=e=>{
   if(!drag)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
   if(Math.hypot(dx,dy)>5)moved=true;
   if(moved){p.classList.add('moving');place(drag[2]+dx,drag[3]+dy)}
  };
  b.onlostpointercapture=()=>{drag=null;p.classList.remove('moving')};
  b.onclick=e=>{if(!moved||!e.detail)go('Lumi');moved=false};
  b.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();place(p.offsetLeft+({ArrowLeft:-32,ArrowRight:32}[e.key]||0),p.offsetTop+({ArrowUp:-32,ArrowDown:32}[e.key]||0))};
  id('dock').innerHTML=ico('x');
  id('dock').onclick=()=>{togglePet(false);lumen.notice('Puedes volver a mostrar a Lumi en Mi perfil. El chat sigue disponible en el menú.')};
  window.addEventListener('lumen:agenda',()=>{if(!lumen.session)return;schedule();updateCount()});
  window.addEventListener('focus',()=>{if(lumen.session&&!id('modal').open&&page!=='Calendario')LumenAgenda.load(true).catch(()=>{})});
  LumenAgenda.load().catch(e=>lumen.notice(e.message,true));
 }
 const pk=key=>key+'-'+lumen.session.user.id;
 function togglePet(yes){
  hiddenPet=!yes;id('pet').hidden=hiddenPet||page==='Lumi';store(pk('pet'),yes?'1':'0');
  if(id('pet-visible'))id('pet-visible').checked=yes;
  if(yes)id('pet').removeAttribute('style')
 }
 function preferences(){
  const extra=window.LumenLumiExtra;
  const card=document.createElement('div');card.className='panel settings-card pet-prefs';
  card.innerHTML=`<img width="68" alt="" src="/lumi.png"><h3>Lumi</h3><p class="muted">Arrastra la mascota para moverla. Tócala para abrir el chat.</p>
  <label class="check-label"><input type="checkbox" id="pet-visible" ${hiddenPet?'':'checked'}> Mostrar a Lumi mientras trabajo</label>
  <label class="check-label"><input type="checkbox" id="pet-float" ${read(pk('float'))==='0'?'':'checked'}> Animar la mascota</label>
  <label class="check-label" id="more-lumi" hidden><input type="checkbox" id="local-model" ${extra.enabled?'checked':''}> Usar el modelo local del navegador para preguntas abiertas</label>
  <p id="extra-note" class="muted">Lumi clasifica tus consultas y revisa los datos de tu perfil en este equipo.</p>`;
  one('.settings-grid').append(card);
  if(lumen.admin()){
   const entry=document.createElement('div');
   entry.className='panel settings-card dev-entry';
   entry.innerHTML='<h3>Desarrolladores</h3><p class="muted">La gestión de licencias y accesos requiere la contraseña independiente del panel.</p><a rel="noopener noreferrer" target="_blank" href="/desarrolladores">Abrir panel de desarrolladores '+ico('arrow')+'</a>';
   one('.settings-grid').append(entry);
  }
  id('pet-visible').onchange=e=>togglePet(e.target.checked);
  id('pet-float').onchange=e=>{store(pk('float'),e.target.checked?'1':'0');id('pet').classList.toggle('still',!e.target.checked)};
  id('local-model').onchange=e=>{extra.enabled=e.target.checked;store(pk('local'),extra.enabled?'1':'0')};
  extra.ready.then(ok=>{if(ok&&card.isConnected){id('more-lumi').hidden=false;id('extra-note').textContent='Las preguntas abiertas se procesan en tu equipo. El modelo del navegador solo recibe tu pregunta y no puede ejecutar acciones.'}})
 }
 function localAssistant(){
  const lm=window.LanguageModel;
  const config={expectedInputs:[{type:'text',languages:['es']}],expectedOutputs:[{type:'text',languages:['es']}]};
  const extra=window.LumenLumiExtra={enabled:false,
   async answer(text){
    if(!extra.enabled||!lm||!await extra.ready)return '';
    let agent;
    try{
     const signal=AbortSignal.timeout(24000);
     agent=await lm.create({...config,signal,initialPrompts:[{role:'system',content:'Eres Lumi. Ayuda en español a organizar pequeños negocios. Propón ideas claras, planes de trabajo o borradores breves. No tienes acceso a datos, precios, documentos ni transacciones. Nunca inventes datos ni afirmes haber ejecutado acciones. No des instrucciones de pago ni asesoría legal o financiera. Contesta en español en texto plano, sin enlaces y en menos de 160 palabras.'}]});
     const result=await agent.prompt(text,{signal});return result.trim().slice(0,3800)
    }catch{return ''}finally{agent?.destroy()}
   }
  };
  extra.ready=(async()=>{try{if(lm&&await lm.availability(config)==='available'){extra.enabled=read(pk('local'))==='1';return true}}catch{}return false})();
 }
 function init(){
  id('drawer').innerHTML=ico('menu');one('[data-collapse]').innerHTML=ico('collapse');
  one('.company-symbol').innerHTML=ico('building');id('change-company').innerHTML=ico('exit');
  id('find').innerHTML=ico('search')+'<span>Buscar en Lumen</span><kbd>Ctrl K</kbd>';
  id('notifs').innerHTML=ico('bell');id('create').innerHTML=ico('plus')+'<span>Crear</span>'+ico('down');
  id('create').setAttribute('aria-label','Crear');
  id('create').onclick=()=>popup('create');id('notifs').onclick=()=>popup('notifs');
  id('drawer').onclick=()=>drawer(!drawerOpen);id('veil').onclick=close;
  one('[data-collapse]').onclick=()=>mobile()?close():setRail(!id('app').classList.contains('mini'));
  id('find').onclick=openSearch;
  setRail(read('mini')==='1');drawer(false);localAssistant();
  hiddenPet=read(pk('pet'))==='0';
  id('pet').classList.toggle('still',read(pk('float'))==='0');
  matchMedia('(max-width:880px)').onchange=()=>{drawer(false);id('app').querySelector('main').inert=false};
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!one('dialog[open]'))close();
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!one('dialog[open]')&&!lumen.busy){e.preventDefault();openSearch()}
  });
  document.addEventListener('click',e=>{
   if(!e.target.closest('#create,#notifs,#dropdown'))hidePop();
   const btn=e.target.closest('[data-to],[data-group]');if(!btn||!btn.closest('#app'))return;
   if(btn.dataset.to){go(btn.dataset.to);return}
   if(!mobile()&&id('app').classList.contains('mini')){setRail(false);if(expanded.has(btn.dataset.group))return}
   toggleModule(btn.dataset.group)
  });
  id('palette').addEventListener('click',e=>{if(e.target===id('palette'))close()});
  window.addEventListener('hashchange',()=>{
    const target=location.hash==='#lumi'?'Lumi':location.hash==='#calendario'?'Calendario':null;
    if(target&&target!==page&&!one('dialog[open]'))go(target)
  });
  pet()
 }
 return {nav,enter,home,init,close,preferences}
})();

