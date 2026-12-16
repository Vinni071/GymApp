/* "Uso offline" panel: shows how many exercise GIFs are saved on this device and downloads the rest.
   The service worker already precaches the app itself; GIFs go to the media cache it reads from. */
(() => {
  'use strict';
  const MEDIA_CACHE = 'projeto85-media';   // same name as in sw.js
  const PARALLEL = 6;
  const supported = 'caches' in window && 'serviceWorker' in navigator;
  let urls = [];
  let saved = null;      // null until counted
  let running = false;
  let message = '';

  async function count() {
    const hits = await Promise.all(urls.map(url => caches.match(url)));
    saved = hits.filter(Boolean).length;
  }

  function paint() {
    const host = document.getElementById('offline-panel');
    if (!host) return;
    const total = urls.length, done = saved === total, percent = total ? Math.round((saved || 0) / total * 100) : 0;
    host.querySelector('.offline-status').textContent = !supported
      ? 'Este navegador não permite salvar o app neste endereço.'
      : message || (saved === null ? 'Verificando…'
        : done ? 'Tudo salvo. Todas as animações funcionam sem internet.'
          : `${saved} de ${total} animações salvas neste aparelho.`);
    host.querySelector('.offline-bar').style.width = `${percent}%`;
    const button = host.querySelector('[data-offline-download]');
    button.hidden = !supported || (done && !running);
    button.disabled = running || saved === null;
    button.querySelector('span').textContent = running ? `Baixando… ${percent}%` : 'Baixar tudo para offline';
  }

  async function download() {
    if (running || !supported) return;
    running = true; message = ''; paint();
    let failed = 0;
    try {
      // Ask the browser not to evict this site's data when storage runs low.
      navigator.storage?.persist?.().catch(() => {});
      const cache = await caches.open(MEDIA_CACHE);
      const queue = [];
      for (const url of urls) if (!await caches.match(url)) queue.push(url);
      saved = urls.length - queue.length;
      await Promise.all(Array.from({ length: PARALLEL }, async () => {
        while (queue.length) {
          const url = queue.shift();
          try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(String(response.status));
            await cache.put(url, response);
            saved++;
          } catch (_) { failed++; }
          paint();
        }
      }));
      await count();
    } catch (_) { failed = failed || 1; }
    running = false;
    message = failed ? `${saved} de ${urls.length} salvas. Algumas falharam: confira a internet e o espaço livre e tente de novo.` : '';
    paint();
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-offline-download]')) download();
  });

  window.GymOffline = {
    // Called after each render; does nothing unless the panel is on screen.
    mount(list) {
      if (!document.getElementById('offline-panel')) return;
      urls = [...new Set(list)];
      paint();
      if (supported && !running) count().then(paint).catch(() => { saved = 0; paint(); });
    }
  };
})();
