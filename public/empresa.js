const lumen = {
  session: null,
  workspace: null,
  registrationProtected: false,
  busy: false,
  admin() { return this.session?.user.role === 'admin'; },
  async api(path, input) {
    const headers = this.session ? {'X-Lumen-Context': this.session.context} : {};
    const options = {headers, cache: 'no-store'};
    if (input !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(input);
    }
    let response, result;
    try {
      response = await fetch(`/api/${path}`, options);
      if (!response.headers.get('content-type')?.includes('application/json')) throw Error();
      result = await response.json();
      if (!result || typeof result !== 'object' || Array.isArray(result) ||
          (path === 'session' && response.ok && !Object.hasOwn(result,'session'))) throw Error();
    } catch {
      throw Error(response?.status === 404
        ? 'El servidor de Lumen no está configurado en esta dirección. Contacta al administrador.'
        : 'No se pudo conectar con Lumen. Comprueba tu conexión y vuelve a intentarlo.');
    }
    if (!response.ok) {
      const error = Object.assign(new Error(result.error), {status: response.status});
      if (error.status === 401 && this.session) {
        this.session = null;
        document.getElementById('app').hidden = true;
        const modal = document.getElementById('modal');
        if (modal.open) modal.close();
        sessionStorage.setItem('lumen-login-message', result.error);
        location.reload();
      }
      throw error;
    }
    return result;
  },
  lock(value) {
    this.busy = value;
    document.getElementById('app').inert = value;
    document.getElementById('modal').inert = value;
  },
  async change(path, input) {
    if (this.busy) return null;
    this.lock(true);
    try {
      const result = await this.api(path, {...input, revision: this.workspace.revision});
      this.workspace = result;
      this.useWorkspace(result.data);
      return result;
    } catch (error) {
      if (error.status === 409 || !error.status) {
        try {
          this.workspace = await this.api('workspace');
          if (error.status === 409) document.getElementById('modal').close();
        } catch { /* Reponer la última versión recibida. */ }
      }
      this.useWorkspace(this.workspace.data);
      if (error.status === 409) render();
      this.notice(error.message || 'Comprueba la conexión e intenta de nuevo.', true);
      if (document.getElementById('modal').open) {
        let status = document.querySelector('#modal [role="status"]');
        if (!status) {
          status = document.createElement('p');
          status.className = 'invoice-error';
          status.setAttribute('role', 'status');
          document.getElementById('modal').append(status);
        }
        status.textContent = error.message;
      }
      return null;
    } finally {
      this.lock(false);
    }
  },
  notice(message, error = false) {
    const notice = document.getElementById('app-notice');
    notice.textContent = message;
    notice.dataset.error = error ? 'true' : 'false';
    notice.hidden = !message;
  }
};

const textInput = (label, name, extra = '') => `<label>${label}<input name="${name}" ${extra}></label>`;
const accountCode = 'required minlength="3" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}" autocapitalize="off" spellcheck="false"';

function showInstallation(installation) {
  let identity = document.getElementById('access-installation');
  if (!identity) {
    identity = document.createElement('p');
    identity.id = 'access-installation';
    identity.className = 'access-installation';
    identity.append(document.createElement('strong'), document.createElement('span'));
    document.getElementById('access-intro').after(identity);
  }
  const mode = installation?.mode;
  const type = mode === 'cloud' ? 'Cloudflare' : mode === 'demo' ? 'Demo de compras' : mode === 'habitual' ? 'Instalación habitual' : 'Servidor LUMEN';
  const label = typeof installation?.label === 'string' ? installation.label.trim() : '';
  const origin = installation?.origin === location.origin ? installation.origin : location.origin;
  identity.dataset.mode = mode || '';
  identity.firstElementChild.textContent = label && label !== type ? `${type} · ${label}` : type;
  identity.lastElementChild.textContent = origin;
}

function showLogin(message = '', registration = null) {
  const form = document.getElementById('access-form');
  const heading = document.getElementById('access-title');
  const intro = document.getElementById('access-intro');
  const feedback = document.getElementById('access-feedback');
  const link = document.getElementById('access-link');
  feedback.textContent = message;
  form.dataset.step = registration ? 'admin' : 'login';
  heading.textContent = registration ? 'Crea la cuenta Admin' : 'Ingresa a tu empresa';
  intro.textContent = registration ? `Paso 2 de 2 · ${registration.companyName}` : 'Ingresa el código de empresa y el usuario que te asignaron.';
  const section = registration ? 'section-lumen-registro' : 'section-lumen-acceso';
  const newPassword = 'required type="password" minlength="10" maxlength="128" autocomplete="section-lumen-registro new-password"';
  form.innerHTML = `${registration ? textInput('Nombre visible', 'name', 'required maxlength="80" autocomplete="section-lumen-registro name"') : textInput('Código de empresa', 'code', `${accountCode} autocomplete="off"`)}
    ${textInput('Usuario de inicio de sesión', 'username', `${accountCode} autocomplete="${section} username"`)}
    ${registration ? textInput('Contraseña del Admin', 'password', newPassword) + textInput('Confirma la contraseña del Admin', 'confirmation', newPassword) : `<div class="access-password">
      ${textInput('Contraseña', 'password', 'id="access-password-input" required type="password" maxlength="128" autocomplete="section-lumen-acceso current-password"')}
      <button type="button" class="secondary" id="access-password-toggle" aria-controls="access-password-input" aria-label="Mostrar contraseña">Mostrar</button>
    </div>`}
    <button>${registration ? 'Crear empresa e ingresar' : 'Ingresar'}</button>`;
  let hidePassword;
  if (!registration) {
    const password = form.elements.namedItem('password');
    const toggle = document.getElementById('access-password-toggle');
    function showPassword(visible) {
      password.type = visible ? 'text' : 'password';
      toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
      toggle.setAttribute('aria-label', `${toggle.textContent} contraseña`);
    }
    toggle.onclick = () => showPassword(password.type === 'password');
    hidePassword = () => showPassword(false);
    // Clear a filled password when a person types or pastes a different account.
    for (const field of [form.elements.namedItem('code'), form.elements.namedItem('username')]) {
      field.addEventListener('input', event => {
        if (event.isTrusted && /^(insertText|insertFromPaste|deleteContent)/.test(event.inputType ?? '')) {
          password.value = '';
          hidePassword();
        }
      });
    }
  }
  link.textContent = registration ? 'Volver a los datos de empresa' : 'Registrar empresa';
  link.onclick = () => showCompany(registration);
  form.onsubmit = async event => {
    event.preventDefault();
    hidePassword?.();
    const input = Object.fromEntries(new FormData(form));
    if (registration && input.password !== input.confirmation) {
      feedback.textContent = 'Las contraseñas no coinciden.';
      return;
    }
    delete input.confirmation;
    feedback.textContent = '';
    form.inert = true;
    link.disabled = true;
    try {
      const result = await lumen.api(registration ? 'register' : 'login', {...registration, ...input});
      if (!registration && result.passwordChangeRequired) {
        form.inert=false;
        link.disabled=false;
        showRenew(input.code,input.username,input.password);
        return;
      }
      if (registration?.purchaseId) location.replace('/');
      else location.reload();
    } catch (error) {
      feedback.textContent = error.message;
      form.inert = false;
      link.disabled = false;
    }
  };
}

function showRenew(code,username,temporary) {
  const form=document.getElementById('access-form');
  const link=document.getElementById('access-link');
  const feedback=document.getElementById('access-feedback');
  document.getElementById('access-title').textContent='Crea tu nueva contraseña';
  document.getElementById('access-intro').textContent='La clave temporal solo permite cambiar tu contraseña. Elige una de al menos 10 caracteres para '+username+' en '+code+'.';
  form.dataset.step='renew';
  const attrs='required type="password" autocomplete="new-password" minlength="10" maxlength="128"';
  form.innerHTML=textInput('Nueva contraseña','password',attrs)+textInput('Confirma tu contraseña','confirmation',attrs)+'<button>Guardar contraseña</button>';
  const back=msg=>{
    temporary='';
    form.inert=false;link.disabled=false;
    showLogin(msg);
    form.elements.namedItem('code').value=code;
    form.elements.namedItem('username').value=username;
    form.elements.namedItem('password').focus();
  };
  link.textContent='Volver al inicio de sesión';
  link.onclick=()=>back('');
  form.onsubmit=async event=>{
    event.preventDefault();
    const {password,confirmation}=Object.fromEntries(new FormData(form));
    if(password!==confirmation){feedback.textContent='Las contraseñas no coinciden.';return}
    if(password===temporary){feedback.textContent='Usa una contraseña diferente de la clave temporal.';return}
    form.inert=true;link.disabled=true;
    try{
      await lumen.api('renovar',{code,username,temporary,password});
      back('');
      document.getElementById('access-intro').textContent='Contraseña actualizada. Ingresa con tu nueva contraseña.';
    }catch(error){
      form.inert=false;link.disabled=false;feedback.textContent=error.message;
    }
  };
  form.elements.namedItem('password').focus();
}

function showCompany(draft) {
  const form = document.getElementById('access-form');
  const link = document.getElementById('access-link');
  const feedback = document.getElementById('access-feedback');
  const purchase = draft?.purchaseId ? {purchaseId:draft.purchaseId,planName:draft.planName} : null;
  if (!lumen.registrationProtected) {
    feedback.textContent = 'Reinicia el servidor de LUMEN para activar el registro con contraseña.';
    return;
  }
  document.getElementById('access-title').textContent = 'Registra tu empresa';
  document.getElementById('access-intro').textContent = purchase ? `Paso 1 de 2 · ${purchase.planName} · Licencia de prueba` : 'Paso 1 de 2 · Datos de la empresa';
  feedback.textContent = '';
  form.dataset.step = 'company';
  form.innerHTML = `${textInput('Nombre o razón social', 'companyName', 'required maxlength="100" autocomplete="organization"')}
    ${textInput('Código de empresa', 'code', `${accountCode} aria-describedby="code-help"`)}
    <small id="code-help">Compártelo con tu equipo para que ingrese. Usa letras sin tildes, números o guiones.</small>
    ${textInput('RTN (opcional)', 'rtn', 'maxlength="30"')}
    ${purchase ? '' : `${textInput('Contraseña de registro', 'registrationKey', 'type="password" required minlength="32" maxlength="32" autocomplete="off" aria-describedby="registration-help"')}
    <small id="registration-help">Solicítala al equipo de desarrollo. Es válida para este código de empresa y se usa una vez.</small>`}
    <button>Continuar</button>`;
  if (draft) for (const input of form.querySelectorAll('input[name]')) input.value = draft[input.name] ?? '';
  link.textContent = purchase ? 'Volver a la compra' : 'Ya tengo una empresa';
  link.onclick = purchase ? () => location.assign(`/comercial#descarga?orden=${encodeURIComponent(purchase.purchaseId)}`) : () => showLogin();
  form.onsubmit = event => {
    event.preventDefault();
    showLogin('', {...Object.fromEntries(new FormData(form)),...purchase});
    form.querySelector('input').focus();
  };
  form.querySelector('input').focus();
}

function applyProfile() {
  const {company, user} = lumen.session;
  document.documentElement.dataset.theme = user.theme;
  document.documentElement.dataset.accent = user.accent;
  document.getElementById('header-company').textContent = company.name;
  const role = user.role === 'admin' ? 'Admin' : 'Ventas';
  document.getElementById('header-role').textContent = company.demo ? `${role} · Demostración` : role;
  document.getElementById('session-name').textContent = user.name;
  const sessionCompany = document.getElementById('session-company');
  sessionCompany.textContent = `${company.code} · @${user.username}`;
  sessionCompany.title = `Código de empresa ${company.code}. Usuario de inicio de sesión ${user.username}.`;
  document.title = `LUMEN | ${company.name}`;
}

async function boot() {
  const feedback = document.getElementById('access-feedback');
  try {
    const {session, registrationProtected, installation} = await lumen.api('session');
    lumen.session = session;
    lumen.registrationProtected = registrationProtected === true;
    showInstallation(installation ?? (session?.company?.demo ? {mode:'demo'} : null));
    if (!installation && !session) {
      // Older commerce builds announce the mode in this endpoint.
      void lumen.api('comercial/config').then(config => {
        if (typeof config.demo === 'boolean') showInstallation({mode:config.demo ? 'demo' : 'habitual'});
      }).catch(() => {});
    }
    const purchaseId = new URLSearchParams(location.search).get('compra');
    if (purchaseId) {
      try {
        const order = await lumen.api(`comercial/pedidos/${encodeURIComponent(purchaseId)}`);
        if (order.status === 'paid') showCompany({purchaseId,planName:order.planName});
        else if (order.status === 'activated' && session) location.replace('/');
        else showLogin(order.status === 'activated' ? 'La licencia ya se activó. Ingresa con tu cuenta Admin.' : 'La compra de prueba debe estar aprobada para activar la licencia.');
      } catch (error) { showLogin(error.message); }
      return;
    }
    if (!session) {
      const message = sessionStorage.getItem('lumen-login-message') || '';
      sessionStorage.removeItem('lumen-login-message');
      showLogin(message);
      return;
    }
    lumen.workspace = await lumen.api('workspace');
    applyProfile();
    const script = document.createElement('script');
    script.src = '/lumen.js';
    script.onerror = () => { feedback.textContent = 'No se pudo cargar LUMEN. Recarga esta página.'; };
    document.head.append(script);
  } catch (error) {
    document.getElementById('access-title').textContent = 'Conexión con LUMEN';
    feedback.textContent = error.message;
    const retry = document.getElementById('access-link');
    retry.textContent = 'Volver a intentar';
    retry.onclick = () => location.reload();
  }
}

document.getElementById('change-company').onclick = async () => {
  if (lumen.busy) return;
  try {
    await lumen.api('logout', {});
    history.replaceState(null,'','/');
    location.reload();
  } catch (error) { lumen.notice(error.message, true); }
};
document.getElementById('show-profile').onclick = () => go('Mi perfil');
void boot();
