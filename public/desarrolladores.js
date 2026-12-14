'use strict';
(()=>{
const $=id=>document.getElementById(id);
const icons={
 back:'M20 12H4m7-7-7 7 7 7',
 shield:'M12 2 3.8 5v6c0 5 3.8 8.8 8.2 11 4.4-2.2 8.2-6 8.2-11V5L12 2Zm-4 10 2.7 2.7L16 9',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 key:'M21 8a6 6 0 0 1-7.8 5.7L10 17H7v3H3v-4l6.3-6.3A6 6 0 1 1 21 8ZM16 7h.1',
 file:'M14 2H5v20h14V7Zm0 0v6h5m-7 10v-7m-3 3 3-3 3 3',
 server:'M3 4h18v6H3zm0 10h18v6H3zM7 7h.1M7 17h.1',
 building:'M3 21h18M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17m0-12h3a1 1 0 0 1 1 1v11M9 7h3M9 11h3M9 15h3M10 21v-2h1v2',
 users:'M13 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m0-17a3.7 3.7 0 0 1 0 7m2 3a5 5 0 0 1 4 5v2',
 search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-2 5 6 6',
 reload:'M20 4v6h-6M4 20v-6h6M19.5 10a8 8 0 0 0-14-3M4.5 14a8 8 0 0 0 14 3',
 plus:'M12 4v16M4 12h16',time:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3.5 2.5',
 close:'m6 6 12 12M6 18 18 6',ban:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12',
 copy:'M8 8h12v13H8zM4 16V3h12',tick:'m4 12 5 5L20 6',arrow:'m10 6 6 6-6 6'
};
function icon(name,node=document.createElement('i')){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',icons[name]);svg.append(p);
 node.setAttribute('aria-hidden','true');node.replaceChildren(svg);return node
}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el.dataset.icon,el));
function el(tag,cls='',txt=''){
 const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=='')x.textContent=txt;return x
}
function btn(title,cls,symbol,action){
 const b=el('button',cls);b.type='button';if(symbol)b.append(icon(symbol));b.append(title);b.onclick=action;return b
}
const clean=n=>String(n).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const when=ts=>new Date(ts).toLocaleString('es-HN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const ini=name=>name.trim().split(/\s+/).slice(0,2).map(t=>t[0]).join('').toUpperCase();
let configured=false,token='',expiry=0,timer=0,closing=false,instance='',epoch=0,loadId=0,action=null;
let data=null,selected='',activeTab='companies';
const tabs=[...document.querySelectorAll('[data-tab]')];
function tell(text='',error=false){$('notice').hidden=!text;$('notice').textContent=text;$('notice').classList.toggle('error',error)}
async function api(route,body){
 const ticket=token,headers={};
 if(ticket)headers['X-Lumen-Developer']=ticket;
 const options={cache:'no-store',credentials:'omit',headers};
 if(body!==undefined){
  options.method='POST';headers['Content-Type']='application/json';options.body=JSON.stringify(body);
 }
 if(route==='salir')options.keepalive=true;
 let result,response;
 try{response=await fetch('/api/desarrollo/'+route,options);result=await response.json()}
 catch{throw Error('No se pudo contactar con Lumen. Comprueba que el servidor esté abierto.')}
 if(!response.ok){
  if(response.status===401&&ticket&&ticket===token)lock(result.error);
  throw Error(result.error||'No se pudo completar la operación.');
 }
 return result
}
function clearForm(){
 $('auth').reset();$('dev-secret').type='password';$('reveal').textContent='Mostrar';
 $('filename').textContent='Elegir llave de activación';$('manual').open=false
}
function closeEditor(){
 if($('edit').open)$('edit').close();action=null;
 $('action-form').reset();$('keys').replaceChildren();$('description').textContent='';
 $('dialog-error').textContent='';$('copied').textContent='';$('action-form').inert=false;
 $('close-dialog').disabled=false;closing=false
}
function lock(message=''){
 epoch++;loadId++;token='';expiry=0;clearInterval(timer);
 closeEditor();clearForm();data=null;selected='';
 for(const key of ['stats','company-list','company-detail','members','count','code-list','log-list','remaining','notice'])$(key).replaceChildren();
 for(const key of ['filter-company','filter-user','role-filter','license-filter'])$(key).value='';
 $('workspace').hidden=$('password-button').hidden=$('lock-button').hidden=true;
 $('back').hidden=$('gate').hidden=false;$('error-login').textContent=message;
 $('accounts').hidden=true;$('auth').inert=false;
}
function logout(){
 if(token)api('salir',{}).catch(()=>{});
 lock()
}
let recovering=false;
function gateState(recover=false){
 recovering=configured&&recover;
 const login=configured&&!recovering;
 $('forgot').hidden=!configured;
 $('forgot').textContent=recovering?'Volver al ingreso':'Olvidé mi contraseña';
 $('recovery').hidden=!recovering;
 $('recovery-code').required=recovering;
 $('activate').hidden=configured;
 $('repeat-label').hidden=login;
 $('repeat').required=!login;
 $('gate-title').textContent=configured?'Acceso de desarrolladores':'Activa tu panel';
 $('gate-hint').textContent=configured?'Ingresa la contraseña privada de esta instalación.':'Elige tu contraseña de desarrolladores. La llave de activación se usa una sola vez.';
 $('pass-label').textContent=configured?'Contraseña de desarrolladores':'Contraseña nueva · mínimo 14 caracteres';
 $('dev-secret').minLength=configured?1:14;$('dev-secret').autocomplete=configured?'current-password':'new-password';
 $('submit-auth').textContent=configured?'Ingresar al panel':'Activar y entrar';
 if(recovering){
  $('gate-title').textContent='Recupera tu acceso';
  $('gate-hint').textContent='Al guardar la nueva contraseña se cerrarán todas las sesiones de desarrolladores.';
  $('pass-label').textContent='Contraseña nueva · mínimo 14 caracteres';
  $('dev-secret').minLength=14;$('dev-secret').autocomplete='new-password';
  $('submit-auth').textContent='Guardar nueva contraseña';
 }
}
$('forgot').onclick=()=>{
 clearForm();gateState(!recovering);$('error-login').textContent='';
 $('error-login').classList.remove('success');
 $(recovering?'recovery-code':'dev-secret').focus()
};
async function prepare(){
 const at=epoch;
 $('error-login').textContent='';$('retry').hidden=true;
 try{
  const state=await api('estado');
  if(at!==epoch)return;
  instance=(state.mode==='demo'?'Compras de prueba':'Instalación habitual')+' · '+state.label;
  $('instance').textContent=instance;
  $('where').replaceChildren('Selecciona ',el('strong','',state.filename),' en la carpeta ',el('strong','','datos'),' de esta instalación.');
  configured=state.configured;gateState();
  if(state.mode!=='cloud')$('recovery-command').textContent=state.mode==='demo'?'RECUPERAR-PANEL.cmd --demo':'RECUPERAR-PANEL.cmd';
  if(state.mode==='cloud'){
   instance=state.label+' · Cloudflare';
   $('instance').textContent=instance;
   $('where').replaceChildren('Selecciona tu archivo privado ',el('strong','',state.filename),'. La llave de la versión de escritorio no funciona aquí.');
   $('recovery').firstElementChild.textContent='El propietario del Worker debe configurar un nuevo secreto LUMEN_RECOVERY_CODE de 32 caracteres hexadecimales en Cloudflare. Ingresa aquí ese código privado.';
   if(!state.ready)throw Error('Configura la activación del panel en Cloudflare.');
  }
  if(configured&&location.hash==='#recuperar')gateState(true);
  if(!state.ready)throw Error('La llave local no está disponible. Revisa la carpeta de datos en el equipo donde se ejecuta Lumen y reinicia el servidor.');
  $('auth').hidden=false
 }catch(e){$('error-login').textContent=e.message;$('retry').hidden=false}
}
$('reveal').onclick=()=>{
 const f=$('dev-secret');f.type=f.type==='password'?'text':'password';
 $('reveal').textContent=f.type==='password'?'Mostrar':'Ocultar'
};
$('keyfile').onchange=()=>{
 const file=$('keyfile').files[0];$('filename').textContent=file?.name||'Elegir llave de activación';
 if(file){$('activation-key').value='';$('manual').open=false}
};
$('activation-key').oninput=()=>{$('keyfile').value='';$('filename').textContent='Elegir llave de activación'};
function clock(){
 const remain=Math.ceil((expiry-Date.now())/1000);
 if(remain<=0){if(token)api('salir',{}).catch(()=>{});lock('La sesión venció. Ingresa de nuevo.');return}
 $('remaining').textContent='El panel se bloqueará en '+Math.floor(remain/60)+':'+String(remain%60).padStart(2,'0')
}
$('auth').onsubmit=async e=>{
 e.preventDefault();if($('auth').inert)return;
 const at=epoch;
 $('error-login').textContent='';$('auth').inert=true;
 $('error-login').classList.remove('success');
 try{
  const input={secret:$('dev-secret').value};
  if(recovering){
   if(input.secret!==$('repeat').value)throw Error('Las contraseñas no coinciden.');
   const code=$('recovery-code').value.trim();
   if(!/^[a-f0-9]{32}$/i.test(code.replace(/[\s-]/g,'')))throw Error('Escribe los 8 grupos de 4 caracteres del código de recuperación.');
   await api('recuperar',{...input,code});
   if(at!==epoch)return;
   clearForm();gateState();
   if(location.hash==='#recuperar')history.replaceState(null,'',location.pathname);
   $('error-login').classList.add('success');
   $('error-login').textContent='Contraseña guardada. Ingresa con tu nueva contraseña.';
   $('auth').inert=false;$('dev-secret').focus();return
  }
  if(!configured){
   if(input.secret!==$('repeat').value)throw Error('Las contraseñas no coinciden.');
   const file=$('keyfile').files[0];
   if(file&&file.size>100)throw Error('Selecciona la llave de esta instalación.');
   input.key=(file?await file.text():$('activation-key').value).trim();
   if(!/^[A-Za-z0-9_-]{43}$/.test(input.key))throw Error('Elige el archivo de activación o pega su código.');
  }
  const result=await api(configured?'ingresar':'activar',input);
  if(at!==epoch)return;
  token=result.token;expiry=Date.now()+result.ttl;
  configured=true;gateState();clearForm();clock();timer=setInterval(clock,1000);
  $('subtitle').textContent=instance;
  $('gate').hidden=$('back').hidden=true;$('workspace').hidden=$('lock-button').hidden=$('password-button').hidden=false;
  selectTab('companies');await refresh()
 }catch(err){
   if(at===epoch){$('error-login').textContent=err.message;$('dev-secret').value=$('repeat').value='';$('dev-secret').type='password';$('reveal').textContent='Mostrar';$('retry').hidden=configured}
 }finally{$('auth').inert=false}
};
$('retry').onclick=prepare;
$('lock-button').onclick=logout;
addEventListener('pagehide',logout);
addEventListener('pageshow',e=>{if(e.persisted)prepare()});
document.addEventListener('visibilitychange',()=>{if(token)clock()});
function selectTab(key){
 activeTab=key;
 for(const tab of tabs){const on=tab.dataset.tab===key;tab.setAttribute('aria-pressed',String(on));$(tab.dataset.tab).hidden=!on}
}
tabs.forEach(tab=>tab.onclick=()=>{tell();selectTab(tab.dataset.tab)});
function showStats(){
 const cancelled=data.companies.filter(c=>c.blockedAt).length;
 $('stats').replaceChildren(...[
  ['building','Empresas',data.companies.length],['shield','Licencias activas',data.companies.length-cancelled],
  ['users','Usuarios',data.users.length],['key','Códigos pendientes',data.codes.length]
 ].map(([sym,label,value])=>{const item=el('div','metric frame');item.append(icon(sym),el('span','',label),el('b','',value));return item}))
}
function paintCompanies(){
 if(!data)return;
 const q=clean($('filter-company').value),state=$('license-filter').value;
 const allowed=new Set(data.users.filter(u=>q&&clean(u.name+' '+u.username).includes(q)).map(u=>u.company));
 const rows=data.companies.filter(c=>(!state||(state==='blocked')===!!c.blockedAt)&&
   (clean(c.code+' '+c.name).includes(q)||allowed.has(c.id)));
 if(!rows.some(c=>c.id===selected)){selected=rows[0]?.id||'';clearUserFilters()}
 const catalog=$('company-list');
 catalog.replaceChildren(...rows.map(c=>{
  const b=btn('','company','',()=>{
   if(selected!==c.id)clearUserFilters();selected=c.id;paintCompanies();
   if(matchMedia('(max-width:800px)').matches)$('company-detail').scrollIntoView({block:'start'})
  });
  b.setAttribute('aria-pressed',String(c.id===selected));
  const text=el('span','meta');text.append(el('strong','',c.name),el('small','',c.code));
  const dot=el('i',c.blockedAt?'dot blocked':'dot');dot.title=c.blockedAt?'Cancelada':'Activa';dot.setAttribute('aria-label',dot.title);dot.setAttribute('role','img');
  b.append(el('span','avatar',ini(c.name)),text,dot,icon('arrow'));return b
 }));
 if(!rows.length)catalog.append(el('p','empty',data.companies.length?'Sin coincidencias.':'Aún no se han registrado empresas.'));
 const c=rows.find(c=>c.id===selected),target=$('company-detail');
 target.replaceChildren();$('accounts').hidden=!c;
 if(!c){
  const empty=el('div','empty-state');empty.append(icon('building'),el('h2','',data.companies.length?'Prueba con otra búsqueda':'Da de alta tu primera empresa'),
   el('p','',data.companies.length?'Ajusta los filtros para consultar el directorio.':'Genera un código y entrega la clave de registro a quien creará la empresa en Lumen.'));
  if(!data.companies.length)empty.append(btn('Generar código','primary','plus',()=>openAction('codigo')));
  target.append(empty);$('members').replaceChildren();return
 }
 const block=!!c.blockedAt,head=el('div','company-head'),title=el('div','who');
 const line=el('div','details');line.append(el('code','',c.code),el('span','',c.plan==='basico'?'Básico':c.plan==='profesional'?'Profesional':'Licencia local'),el('span','badge '+(block?'bad':'ok'),block?'Cancelada':'Activa'));
 title.append(el('h2','',c.name),line);
 head.append(title,btn(block?'Reactivar licencia':'Cancelar licencia',block?'light':'danger',block?'tick':'ban',()=>openAction('licencia',c)));
 target.append(head);
 if(block)target.append(el('p','blocked-note','Acceso bloqueado desde el '+when(c.blockedAt)+'. Los datos de la empresa se conservan.'));
 paintUsers()
}
function clearUserFilters(){$('filter-user').value='';$('role-filter').value=''}
function paintUsers(){
 if(!data||!selected)return;
 const c=data.companies.find(c=>c.id===selected),q=clean($('filter-user').value),role=$('role-filter').value;
 const rows=data.users.filter(u=>u.company===selected&&(!role||u.role===role)&&clean(u.name+' '+u.username).includes(q));
 $('count').textContent=rows.length;
 const list=$('members');list.replaceChildren(...rows.map(u=>{
  const row=el('div','member'),person=el('div','meta');
  const status=u.resetUntil!==null?(u.resetUntil>Date.now()?'Temporal hasta '+when(u.resetUntil):'Requiere nueva clave'):u.active?'Activa':'Inactiva';
  person.append(el('strong','',u.name),el('small','', '@'+u.username+' · '+status));
  const reset=btn('Restablecer','light','key',()=>openAction('restablecer',c,u));
  reset.disabled=!!c.blockedAt||!u.active;reset.setAttribute('aria-label','Restablecer contraseña de '+u.username);
  if(reset.disabled)reset.title=c.blockedAt?'Reactiva la licencia para continuar':'Esta cuenta está inactiva';
  row.append(el('span','avatar',ini(u.name)),person,el('span','badge',u.role==='admin'?'Admin':'Ventas'),reset);
  return row
 }));
 if(!rows.length)list.append(el('p','empty','No hay usuarios con esos filtros.'))
}
function paintLists(){
 const codes=$('code-list'),events=$('log-list');
 codes.replaceChildren(...data.codes.map(k=>{
  const line=el('div','entry');
  line.append(icon('key'),el('code','',k.code),btn('Revocar','danger','ban',()=>openAction('revocar',k)));
  return line
 }));
 if(!data.codes.length)codes.append(el('p','empty','No tienes invitaciones pendientes.'));
 events.replaceChildren(...data.events.map(r=>{
  const line=el('div','entry log');
  line.append(icon('time'),el('strong','',r.action),el('span','',[r.code,r.username?'@'+r.username:null].filter(Boolean).join(' · ')),el('small','',when(r.at)));
  return line
 }));
 if(!data.events.length)events.append(el('p','empty','El historial está vacío.'))
}
['filter-company','license-filter'].forEach(k=>$(k).oninput=paintCompanies);
['filter-user','role-filter'].forEach(k=>$(k).oninput=paintUsers);
async function refresh(){
 const job=++loadId;
 $('refresh').disabled=true;
 try{
  const state=await api('directorio');
  if(job!==loadId||!token)return;
  data=state;showStats();paintCompanies();paintLists()
 }catch(e){if(job===loadId&&token)tell(e.message,true)}
 finally{if(job===loadId)$('refresh').disabled=false}
}
$('refresh').onclick=()=>{tell();refresh()};

function openAction(route,c={},user={}){
 if(!token||closing)return;
 closeEditor();tell();
 const cancel=route==='licencia'&&!c.blockedAt;
 const specs={
   codigo:['Generar código','Deja el campo vacío para asignar un código único o elige uno de 3 a 40 caracteres. La clave de registro se mostrará una sola vez.','Generar código','plus'],
   revocar:['Revocar invitación','El código «'+c.code+'» y su clave de registro dejarán de funcionar.','Revocar código','ban'],
   restablecer:['Restablecer contraseña','Se cerrarán las sesiones de @'+user.username+' en '+c.name+' ('+c.code+'). Su contraseña actual quedará invalidada. La clave temporal durará 30 minutos.','Generar clave temporal','key'],
   licencia:cancel?['Cancelar licencia','Se cerrarán todas las sesiones de '+c.name+' ('+c.code+'). El acceso quedará bloqueado hasta que reactives la licencia. Se conservan los datos de la empresa.','Cancelar licencia','ban']:
     ['Reactivar licencia','Los usuarios activos de '+c.name+' ('+c.code+') podrán volver a ingresar con sus credenciales.','Reactivar licencia','shield'],
   clave:['Cambiar contraseña del panel','Elige una contraseña nueva de al menos 14 caracteres. Se cerrarán todas las sesiones de desarrolladores.','Cambiar contraseña','key']
 };
 const [title,info,accept,sym]=specs[route];action={route,c,user,cancel};
 $('dialog-title').textContent=title;$('description').textContent=info;icon(sym,$('action-icon'));
 $('code-label').hidden=route!=='codigo';
 $('confirm-label').hidden=!cancel;$('confirm-code').required=cancel;
 for(const k of ['next-label','again-label'])$(k).hidden=route!=='clave';
 for(const k of ['next-secret','next-again'])$(k).required=route==='clave';
 $('receipt').hidden=true;$('action-form').hidden=false;
 $('commit').textContent=accept;$('commit').className=cancel||route==='revocar'?'primary red':'primary';
 $('edit').showModal();$(cancel?'confirm-code':route==='codigo'?'code':'authorize').focus()
}
$('new-code').onclick=()=>openAction('codigo');
$('password-button').onclick=()=>openAction('clave');
$('close-dialog').onclick=$('cancel').onclick=$('done').onclick=()=>{if(!closing)closeEditor()};
$('edit').oncancel=e=>{e.preventDefault();if(!closing)closeEditor()};
function receipt(result){
 const reset=!!result.temporary;
 closeFields();
 $('dialog-title').textContent=reset?'Clave temporal lista':'Invitación lista';
 $('description').textContent=reset?'Se verá una sola vez. El usuario debe ingresar con esta clave antes del '+when(result.expires)+' y crear su propia contraseña.':'Se verá una sola vez. Comparte estos datos por un canal privado con la persona que registrará la empresa.';
 const entries=[['Código de empresa',result.code]];
 if(reset)entries.push(['Usuario',result.username]);
 entries.push([reset?'Clave temporal':'Clave de registro',reset?result.temporary:result.key]);
 $('keys').replaceChildren(...entries.map(([name,value])=>{
  const row=el('div','key-row'),label=el('div','meta');
  label.append(el('small','',name),el('code','',value));
  const copy=btn('','copy','copy',async()=>{
   try{await navigator.clipboard.writeText(value);$('copied').textContent=name+' copiado.'}
   catch{$('copied').textContent='Selecciona el valor y cópialo manualmente.'}
  });
  copy.setAttribute('aria-label','Copiar '+name);copy.title='Copiar '+name;
  row.append(label,copy);return row
 }));
 icon('tick',$('action-icon'));$('receipt').hidden=false;$('done').focus()
}
function closeFields(){
 $('action-form').reset();$('action-form').hidden=true;action=null
}
$('action-form').onsubmit=async e=>{
 e.preventDefault();
 if(!action||closing||!token)return;
 const {route,c,user,cancel}=action,at=epoch,input={secret:$('authorize').value};
 $('dialog-error').textContent='';
 if(cancel&&$('confirm-code').value.trim().toLowerCase()!==c.code){
  $('dialog-error').textContent='El código no coincide con la empresa seleccionada.';return
 }
 if(route==='licencia')Object.assign(input,{company:c.id,code:c.code,previous:c.blockedAt,cancel});
 if(route==='restablecer')Object.assign(input,{company:c.id,code:c.code,user:user.id,revision:user.revision});
 if(route==='revocar')Object.assign(input,{code:c.code,revision:c.revision});
 if(route==='codigo')input.code=$('code').value;
 if(route==='clave'){
  input.next=$('next-secret').value;
  if(input.next!==$('next-again').value){$('dialog-error').textContent='Las contraseñas no coinciden.';return}
 }
 closing=true;$('action-form').inert=true;$('close-dialog').disabled=true;
 try{
  const result=await api(route,input);
  if(at!==epoch||!token)return;
  if(route==='clave'){lock('Contraseña actualizada. Ingresa de nuevo.');return}
  if(route==='codigo'||route==='restablecer'){
   if(route==='codigo')selectTab('codes');
   receipt(result)
  }else{
   closeEditor();
   tell(route==='revocar'?'Invitación revocada.':cancel?'Licencia cancelada. Se cerraron las sesiones.':'Licencia reactivada.')
  }
  await refresh()
 }catch(e){if(at===epoch){$('authorize').value='';$('dialog-error').textContent=e.message}}
 finally{if(at===epoch){closing=false;$('action-form').inert=false;$('close-dialog').disabled=false}}
};
prepare();
})();

