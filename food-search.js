/* Food search in the "Registrar alimento avulso" modal.
   - Tabela TACO: offline, filtered as you type (lib/taco.js).
   - Produtos embalados: Open Food Facts, online, by name or barcode; the camera reads barcodes
     where the browser has BarcodeDetector (Chrome on Android). Product data is crowd-sourced,
     so the values fill the form for the user to check against the label before saving.
   Picking a food fills the form with the values for the grams typed; every field stays editable. */
(() => {
  'use strict';
  const OFF_FIELDS = 'code,product_name,product_name_pt,brands,quantity,serving_quantity,nutriments';
  const OFF_PRODUCT = code => `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`;
  const OFF_SEARCH = query => `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}`
    + `&search_simple=1&action=process&json=1&page_size=24&fields=${OFF_FIELDS}`;
  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  const LIMITS = { kcal: 6000, p: 300, c: 500, f: 300 };
  const LABELS = { kcal: 'calorias', p: 'proteína', c: 'carboidratos', f: 'gorduras' };

  let source = 'taco';
  let selected = null;      // { src, id | code, name, brand, per100 }
  let recents = [];
  let products = new Map(); // code → product from the last Open Food Facts answer
  let request = 0;          // only the latest Open Food Facts answer is shown
  let stream = null;
  let draw = () => '';

  const $ = selector => document.querySelector(`.food-lookup ${selector}`);
  const form = () => document.getElementById('form-food');
  const canScan = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dec = value => value === null ? 'sem dado' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

  function tacoItem(id) {
    const food = GymTaco.FOODS.find(row => row[0] === Number(id));
    return food && { src: 'taco', id: food[0], name: food[1], brand: '', per100: GymFoods.tacoPer100(food) };
  }

  function summary(per100) {
    return `${per100.kcal === null ? 'kcal sem dado' : `${dec(per100.kcal)} kcal`} · P ${dec(per100.p)} · C ${dec(per100.c)} · G ${dec(per100.f)}`;
  }

  function row(item, note) {
    const key = item.src === 'taco' ? `taco:${item.id}` : `off:${item.code}`;
    const title = item.brand ? `${item.name} · ${item.brand}` : item.name;
    const on = selected && GymFoods.recentKey(selected) === key;
    return `<button type="button" class="library-item food-item${on ? ' selected' : ''}" role="listitem" data-food-pick="${esc(key)}" aria-pressed="${on}">`
      + `<span><b>${esc(title)}</b><small>${esc(note || `${summary(item.per100)} por 100 g`)}</small></span>${draw(on ? 'check' : 'plus', 16)}</button>`;
  }

  function status(text) {
    const box = $('.food-status');
    if (box) box.textContent = text || '';
  }

  function list(html) {
    const box = $('.food-results');
    if (box) box.innerHTML = html;
  }

  // Recently used foods, from both sources, when nothing is typed.
  function showRecents() {
    const items = recents.map(r => r?.src === 'taco' ? tacoItem(r.id) && { ...tacoItem(r.id), grams: r.grams } : r?.per100 && r.code && r.name && r).filter(Boolean);
    list(items.length ? `<div class="library-heading">Recentes</div>${items.map(i => row(i, `${dec(i.grams)} g da última vez · ${summary(i.per100)} por 100 g`)).join('')}` : '');
    status(items.length ? '' : source === 'taco'
      ? 'Digite para buscar entre os 597 alimentos da TACO. Funciona sem internet.'
      : `Busque pelo nome ou pelos números do código de barras${canScan() ? ', ou leia o código com a câmera' : ''}.`);
  }

  function searchTaco() {
    const query = $('#food-query')?.value || '';
    if (!query.trim()) { showRecents(); return; }
    const found = GymFoods.searchTaco(GymTaco.FOODS, query);
    list(found.map(food => row({ src: 'taco', id: food[0], name: food[1], per100: GymFoods.tacoPer100(food) })).join(''));
    status(found.length ? '' : 'Nenhum alimento encontrado na TACO. Tente outra palavra ou preencha à mão.');
  }

  async function getJson(url) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(url, { signal: abort.signal, headers: { Accept: 'application/json' } });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(String(response.status));
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  function showProducts(found, empty) {
    products = new Map(found.filter(p => p.code).map(p => [p.code, p]));
    list([...products.values()].map(p => row({ src: 'off', ...p }, `${p.quantity ? `${p.quantity} · ` : ''}${summary(p.per100)} por 100 g`)).join(''));
    status(products.size ? 'Dados do Open Food Facts, preenchidos por voluntários: confira com o rótulo.' : empty);
  }

  async function searchProducts() {
    const query = ($('#food-query')?.value || '').trim();
    if (!query) { showRecents(); return; }
    const code = GymFoods.barcode(query);
    if (!code && query.length < 2) return;
    const mine = ++request;
    list('');
    status(code ? `Procurando o código ${code}…` : 'Buscando produtos…');
    try {
      if (code) {
        const answer = await getJson(OFF_PRODUCT(code));
        if (mine !== request) return;
        const product = GymFoods.fromOpenFoodFacts(answer?.status === 0 ? null : answer?.product && { code, ...answer.product });
        showProducts(product ? [product] : [], 'Produto não encontrado no Open Food Facts. Preencha os valores do rótulo à mão.');
        if (product) pick(`off:${product.code}`);
      } else {
        const answer = await getJson(OFF_SEARCH(query));
        if (mine !== request) return;
        showProducts((answer?.products || []).map(GymFoods.fromOpenFoodFacts).filter(Boolean), 'Nenhum produto encontrado. Tente o código de barras ou preencha à mão.');
      }
    } catch (_) {
      if (mine !== request) return;
      status(navigator.onLine === false
        ? 'Sem internet. A busca de produtos precisa de conexão; a TACO e os recentes funcionam offline.'
        : 'Não foi possível consultar o Open Food Facts agora. Tente de novo em instantes ou preencha à mão.');
    }
  }

  // Values for the grams typed. A value the source does not publish is left blank, never 0.
  function fill() {
    const box = form();
    if (!box || !selected) return;
    const grams = Number(box.elements.grams.value);
    const values = GymFoods.scale(selected.per100, grams > 0 ? grams : 0);
    const label = `${selected.name}${selected.brand ? ` (${selected.brand})` : ''}`;
    box.elements.name.value = `${label.slice(0, 75 - 9)}${grams > 0 ? ` · ${dec(grams)} g` : ''}`;
    for (const key of ['kcal', 'p', 'c', 'f']) box.elements[key].value = values[key] ?? '';
    const missing = Object.keys(LABELS).filter(key => selected.per100[key] === null).map(key => LABELS[key]);
    const over = Object.keys(LIMITS).some(key => values[key] > LIMITS[key]);
    const notes = [];
    if (missing.length) notes.push(`${selected.src === 'taco' ? 'A TACO não publica' : 'O produto não informa'} ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} e ${missing[missing.length - 1]}` : missing[0]} para este alimento: preencha pelo rótulo, se souber.`);
    if (selected.src === 'off') notes.push('Confira os valores com o rótulo antes de adicionar.');
    if (over) notes.push('A porção passou do limite de um registro: divida em dois itens.');
    const note = box.querySelector('.food-note');
    note.textContent = notes.join(' ');
    note.hidden = !notes.length;
  }

  function pick(key) {
    const [src, ref] = key.split(':');
    const recent = recents.find(r => GymFoods.recentKey(r) === key);
    const item = src === 'taco' ? tacoItem(ref) : products.get(ref) || (recent && { ...recent });
    if (!item) return;
    selected = { src, ...(src === 'taco' ? { id: item.id } : { code: item.code }), name: item.name, brand: item.brand || '', per100: item.per100 };
    const box = form();
    const field = box.querySelector('[data-food-grams]');
    field.hidden = false;
    box.elements.grams.value = recent?.grams || item.serving || 100;
    fill();
    document.querySelectorAll('.food-item').forEach(button => {
      const on = button.dataset.foodPick === key;
      button.classList.toggle('selected', on);
      button.setAttribute('aria-pressed', on);
      button.lastElementChild.outerHTML = draw(on ? 'check' : 'plus', 16);
    });
    box.elements.grams.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function setSource(next) {
    stopScan();
    request++;
    source = next;
    document.querySelectorAll('[data-food-source]').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.foodSource === next);
      chip.setAttribute('aria-pressed', chip.dataset.foodSource === next);
    });
    const input = $('#food-query');
    input.placeholder = next === 'taco' ? 'Buscar: arroz cozido, frango grelhado, banana...' : 'Nome do produto ou código de barras';
    input.setAttribute('enterkeyhint', next === 'taco' ? 'done' : 'search');
    input.inputMode = 'search';
    $('[data-food-scan]').hidden = next !== 'off' || !canScan();
    $('[data-food-go]').hidden = next !== 'off';
    input.value = '';
    showRecents();
    input.focus({ preventScroll: true });
  }

  function stopScan() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    const box = $('.food-scanner');
    if (box) { box.hidden = true; box.querySelector('video').srcObject = null; }
  }

  async function scan() {
    if (!canScan() || stream) return;
    let formats = [];
    try { formats = (await BarcodeDetector.getSupportedFormats()).filter(f => FORMATS.includes(f)); } catch (_) {}
    if (!formats.length) { status('Este aparelho não lê códigos de barras pela câmera. Digite os números do código.'); return; }
    const box = $('.food-scanner'), video = box.querySelector('video');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (_) {
      status('Sem acesso à câmera. Permita a câmera para este site ou digite os números do código.');
      return;
    }
    box.hidden = false;
    video.srcObject = stream;
    try { await video.play(); } catch (_) {}
    status('Aponte a câmera para o código de barras.');
    const detector = new BarcodeDetector({ formats });
    const mine = stream;
    const look = async () => {
      // Stop when the modal closes, the source changes or a code was read.
      if (stream !== mine || !video.isConnected) { if (stream === mine) stopScan(); return; }
      let codes = [];
      try { codes = video.readyState >= 2 ? await detector.detect(video) : []; } catch (_) {}
      const code = codes.map(c => GymFoods.barcode(c.rawValue)).find(Boolean);
      if (code && stream === mine) {
        stopScan();
        navigator.vibrate?.(30);
        $('#food-query').value = code;
        searchProducts();
        return;
      }
      setTimeout(look, 180);
    };
    look();
  }

  document.addEventListener('input', event => {
    if (event.target.id === 'food-query' && source === 'taco') searchTaco();
    if (event.target.id === 'food-query' && source === 'off' && !event.target.value.trim()) { request++; showRecents(); }
    if (event.target.name === 'grams' && event.target.form?.id === 'form-food') fill();
  });

  document.addEventListener('keydown', event => {
    if (event.target.id !== 'food-query' || event.key !== 'Enter') return;
    event.preventDefault();
    if (source === 'off') searchProducts();
    else { const first = $('.food-item'); if (first) pick(first.dataset.foodPick); }
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !button.closest('.food-lookup, #form-food')) return;
    if (button.dataset.foodSource && button.dataset.foodSource !== source) setSource(button.dataset.foodSource);
    else if (button.dataset.foodPick) pick(button.dataset.foodPick);
    else if (button.dataset.foodGo !== undefined) searchProducts();
    else if (button.dataset.foodScan !== undefined) scan();
    else if (button.dataset.foodScanStop !== undefined) { stopScan(); showRecents(); }
  });

  window.GymFoodSearch = {
    // The search block of the modal. icon is the app's icon(name, size) function.
    panel(icon, recentFoods) {
      draw = icon;
      source = 'taco';
      selected = null;
      products = new Map();
      recents = Array.isArray(recentFoods) ? recentFoods : [];
      request++;
      stopScan();
      return `<div class="food-lookup">`
        + `<div class="library-groups food-sources" role="group" aria-label="Onde buscar">`
        + `<button type="button" class="chip active" data-food-source="taco" aria-pressed="true">Tabela TACO</button>`
        + `<button type="button" class="chip" data-food-source="off" aria-pressed="false">Produtos embalados</button></div>`
        + `<div class="search-form library-search">${icon('search', 17)}<input id="food-query" type="search" placeholder="Buscar: arroz cozido, frango grelhado, banana..." autocomplete="off" enterkeyhint="done" aria-label="Buscar alimento"/>`
        + `<button type="button" class="food-go" data-food-go hidden aria-label="Buscar produtos">${icon('chevron', 15)}</button>`
        + `<button type="button" class="food-scan" data-food-scan hidden aria-label="Ler código de barras com a câmera" title="Ler código de barras">${icon('barcode', 19)}</button></div>`
        + `<div class="food-scanner" hidden><video muted playsinline aria-label="Câmera para ler o código de barras"></video><button type="button" class="btn btn-small btn-ghost" data-food-scan-stop>Cancelar leitura</button></div>`
        + `<p class="food-status small-muted" role="status" aria-live="polite"></p>`
        + `<div class="library-list food-results" role="list"></div></div>`;
    },
    // Fill the recents list once the modal is on screen.
    mounted() { if (document.querySelector('.food-lookup')) showRecents(); },
    // The food behind the form, to keep in the recents when the item is saved.
    used(grams) {
      if (!selected) return null;
      const g = Number(grams);
      return selected.src === 'taco'
        ? { src: 'taco', id: selected.id, grams: g > 0 ? g : 100 }
        : { src: 'off', code: selected.code, name: selected.name, brand: selected.brand, per100: selected.per100, grams: g > 0 ? g : 100 };
    }
  };
})();
