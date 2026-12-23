// Mantiene la distribución de escritorio en teléfonos. Se permite ampliar con los dedos.
(() => {
  if (window.self !== window.top) return;
  const agente = navigator.userAgent || '';
  const telefono = navigator.userAgentData?.mobile === true ||
    /iPhone|iPod|Windows Phone|Android.*Mobile/i.test(agente);
  if (!telefono) return;
  const viewport = document.querySelector('meta[name="viewport"]');
  if (viewport) viewport.setAttribute('content', 'width=1200, user-scalable=yes');
})();
