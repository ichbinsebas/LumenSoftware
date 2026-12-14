const commercialCheckout = (() => {
  async function api(path, input) {
    const options = input === undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input)
    };
    let response;
    try { response = await fetch(`/api/comercial/${path}`,options); }
    catch { throw Error('Se perdió la conexión con LUMEN. Vuelve a abrir la dirección que aparece en la consola.'); }
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }

  async function mountSelection(select, getItem, serviceSelected) {
    const form = select.form;
    const submit = form.querySelector('button[type=submit]');
    const notice = form.parentElement.querySelector('.notice');
    const status = form.querySelector('[role=status]');
    const initialNotice = notice.textContent;
    let config = null;
    let configError = '';
    let submitting = false;
    function refresh() {
      const service = getItem(select.value).service;
      const enabled = service || config?.demo;
      notice.textContent = service ? initialNotice : enabled
        ? 'Modo demostración. Simula el pago de una licencia antes de activar tu empresa.'
        : configError || (config ? 'Abre INICIAR-LUMEN-COMPRAS-DEMO.cmd para probar una licencia.' : 'Comprobando el modo de compra…');
      submit.textContent = service ? 'Confirmar servicio de prueba →' : 'Continuar al pago de prueba →';
      submit.disabled = submitting || !enabled;
    }
    select.addEventListener('change', () => { status.textContent=''; refresh(); });
    form.onsubmit = async event => {
      event.preventDefault();
      if (submitting) return;
      const plan = select.value;
      if (getItem(plan).service) return serviceSelected(plan);
      if (!config?.demo) return;
      submitting = true;
      status.textContent = '';
      refresh();
      try {
        const order = await api('pedidos',{plan});
        if (form.isConnected) location.hash = `descarga?orden=${encodeURIComponent(order.id)}`;
      } catch (error) { status.textContent = error.message; }
      finally { submitting = false; refresh(); }
    };
    refresh();
    try { config = await api('config'); }
    catch (error) { configError = error.message; }
    if (form.isConnected) refresh();
  }

  async function mountOrder(id) {
    const panel = document.getElementById('license-panel');
    const plan = panel.querySelector('[data-plan]');
    const amount = panel.querySelector('[data-amount]');
    const status = panel.querySelector('[role=status]');
    const decisions = panel.querySelector('[data-decisions]');
    const activation = panel.querySelector('[data-activation]');
    let busy = false;
    function render(order) {
      const messages = {
        pending:'Simula un resultado para comprobar el flujo de compra.',
        paid:'Pago de prueba aprobado. Ya puedes crear tu empresa y tu cuenta Admin.',
        rejected:'Pago de prueba rechazado. Puedes regresar a los planes para iniciar otra compra.',
        activated:'La licencia de prueba ya está activa. Ingresa con la cuenta Admin que creaste.'
      };
      plan.textContent = order.planName;
      amount.textContent = `Monto de prueba: ${new Intl.NumberFormat('es-HN',{style:'currency',currency:order.currency}).format(order.amount/100)}`;
      status.textContent = messages[order.status];
      decisions.hidden = order.status !== 'pending';
      activation.hidden = !['paid','activated'].includes(order.status);
      activation.textContent = order.status === 'activated' ? 'Ingresar a LUMEN' : 'Crear mi empresa';
      activation.href = order.status === 'activated' ? '/' : `/?compra=${encodeURIComponent(order.id)}`;
    }
    if (!id) {
      status.textContent = 'Selecciona un plan para iniciar una compra de prueba.';
      return;
    }
    const path = `pedidos/${encodeURIComponent(id)}`;
    for (const button of decisions.querySelectorAll('button')) {
      button.onclick = async () => {
        if (busy) return;
        busy = true;
        decisions.querySelectorAll('button').forEach(item => { item.disabled = true; });
        try { render(await api(`${path}/resultado`,{outcome:button.dataset.outcome})); }
        catch (error) { status.textContent = error.message; }
        finally {
          busy = false;
          decisions.querySelectorAll('button').forEach(item => { item.disabled = false; });
        }
      };
    }
    try { render(await api(path)); }
    catch (error) { status.textContent = error.message; }
  }

  return {mountSelection,mountOrder};
})();
