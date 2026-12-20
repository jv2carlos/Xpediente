// El control original conserva la fecha ISO, la validación y los eventos del formulario.
(() => {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const controles = new WeakMap();

  function preparar(campo) {
    if (controles.has(campo)) return;
    const marco = document.createElement('span');
    marco.className = 'fecha-marco';
    campo.before(marco);
    marco.append(campo);
    const capa = document.createElement('span');
    capa.className = 'fecha-capa';
    marco.append(capa);
    const raiz = capa.attachShadow({mode:'open'});
    raiz.innerHTML = `<style>
      :host { display:block; min-width:0; }
      .entrada { height:100%; display:flex; align-items:center; gap:1px; }
      input { box-sizing:border-box; min-width:0; flex:1; width:0; height:100%; padding:0 2px; border:0; outline:0; color:inherit; background:transparent; font:inherit; text-align:inherit; }
      input:disabled { opacity:1; }
      button { display:grid; place-items:center; border:0; padding:0; background:transparent; color:inherit; width:16px; height:100%; cursor:pointer; }
      button[hidden] { display:none; }
      svg { width:12px; height:12px; }
      @media print { button {display:none} }
    </style><div class="entrada"><input type="text" maxlength="10" inputmode="numeric" placeholder="dd-mm-aaaa" autocomplete="off" spellcheck="false"><button type="button" aria-label="Abrir calendario" tabindex="-1"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="12" height="11" rx="1"/><path d="M5 1v4m6-4v4M2 7h12"/></svg></button></div>`;
    const editor = raiz.querySelector('input');
    const calendario = raiz.querySelector('button');
    editor.setAttribute('aria-label', campo.getAttribute('aria-label') || campo.labels?.[0]?.textContent.trim() || 'Fecha');
    const indice = campo.tabIndex;
    campo.tabIndex = -1;
    campo.setAttribute('aria-hidden','true');
    let escribiendo = false;
    let invalida = false;

    function mostrar() {
      if (invalida) campo.setCustomValidity('');
      invalida = false;
      editor.value = fechaCorta(campo.value);
    }
    function estado() {
      editor.disabled = campo.matches(':disabled');
      editor.readOnly = campo.readOnly;
      editor.tabIndex = indice;
      editor.setAttribute('aria-required', String(campo.required));
      calendario.hidden = editor.disabled || editor.readOnly || !campo.showPicker;
    }
    const api = { mostrar, estado };
    controles.set(campo, api);
    Object.defineProperty(campo, 'value', {
      configurable:true,
      get() { return descriptor.get.call(this); },
      set(valor) { descriptor.set.call(this,valor); mostrar(); }
    });
    for (const evento of ['input','change']) {
      campo.addEventListener(evento, () => { if (!escribiendo) mostrar(); });
    }
    editor.addEventListener('input', evento => {
      evento.stopPropagation();
      const valor = editor.value.trim();
      const partes = /^(\d{2})[-/]?(\d{2})[-/]?(\d{4})$/.exec(valor);
      const iso = partes ? partes[3] + '-' + partes[2] + '-' + partes[1] : '';
      descriptor.set.call(campo,iso);
      invalida = !!valor && (!iso || !campo.value);
      campo.setCustomValidity(invalida ? 'Ingrese una fecha válida en formato dd-mm-aaaa.' : '');
      escribiendo = true;
      try { campo.dispatchEvent(new Event('input',{bubbles:true})); }
      finally { escribiendo = false; }
    });
    editor.addEventListener('change', evento => {
      evento.stopPropagation();
      if (!invalida) mostrar();
      escribiendo = true;
      try { campo.dispatchEvent(new Event('change',{bubbles:true})); }
      finally { escribiendo = false; }
    });
    calendario.addEventListener('click', () => { if (!campo.matches(':disabled') && !campo.readOnly) campo.showPicker(); });
    campo.addEventListener('focus', () => editor.focus());
    mostrar();
    estado();
  }

  function recorrer(nodo, selector, accion) {
    if (nodo.nodeType !== 1) return;
    if (nodo.matches(selector)) accion(nodo);
    nodo.querySelectorAll(selector).forEach(accion);
  }
  const selector = 'input[type="date"]';
  document.querySelectorAll(selector).forEach(preparar);
  new MutationObserver(cambios => {
    for (const cambio of cambios) {
      if (cambio.type === 'childList') {
        cambio.addedNodes.forEach(nodo => recorrer(nodo, selector, preparar));
      } else if (cambio.target.matches(selector)) {
        preparar(cambio.target);
        const api = controles.get(cambio.target);
        api.estado();
        if (cambio.attributeName === 'value') api.mostrar();
      } else if (cambio.target.matches('fieldset')) {
        cambio.target.querySelectorAll(selector).forEach(campo => controles.get(campo)?.estado());
      }
    }
  }).observe(document.documentElement, {subtree:true,childList:true,attributes:true,attributeFilter:['type','disabled','readonly','required','value']});
  document.addEventListener('reset', evento => {
    queueMicrotask(() => evento.target.querySelectorAll(selector).forEach(campo => controles.get(campo)?.mostrar()));
  });
})();
