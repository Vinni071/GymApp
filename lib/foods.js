/* Food lookup for the diet tab: search in the TACO table, product data from Open Food Facts,
   portions scaled from per-100 g values and the list of recently used foods. No DOM, no storage. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymFoods = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const MAX_RECENTS = 10;

  // Lowercase words without accents or punctuation: "Pão, trigo, francês" → ["pao", "trigo", "frances"].
  function words(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .split(/[^a-z0-9]+/).filter(Boolean);
  }

  // Every word typed must start a word of the name, in any order: "frango grelhado" finds
  // "Frango, peito, sem pele, grelhado". Names that start with the first word typed come
  // first, then shorter (more generic) names.
  function searchTaco(foods, query, limit = 30) {
    const terms = words(query);
    if (!terms.length) return [];
    const found = [];
    for (const food of foods) {
      const name = words(food[1]);
      if (!terms.every(term => name.some(word => word.startsWith(term)))) continue;
      found.push({ food, starts: name[0].startsWith(terms[0]) ? 0 : 1, size: name.length });
    }
    found.sort((a, b) => a.starts - b.starts || a.size - b.size || a.food[0] - b.food[0]);
    return found.slice(0, limit).map(hit => hit.food);
  }

  // A TACO row as the per-100 g values the form uses.
  function tacoPer100(food) {
    return { kcal: food[3], p: food[4], c: food[5], f: food[6] };
  }

  // Values for a portion. A value the source does not publish stays null, never 0.
  function scale(per100, grams) {
    const g = Number(grams);
    const out = {};
    for (const key of ['kcal', 'p', 'c', 'f']) {
      const value = per100?.[key];
      out[key] = value === null || value === undefined || !Number.isFinite(g) || g < 0 ? null
        : key === 'kcal' ? Math.round(value * g / 100) : Math.round(value * g / 10) / 10;
    }
    return out;
  }

  // 8 to 14 digits (EAN-8, UPC, EAN-13, GTIN-14), spaces allowed: the query is a barcode.
  function barcode(query) {
    const digits = String(query || '').replace(/\s+/g, '');
    return /^\d{8,14}$/.test(digits) ? digits : null;
  }

  function number(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  // An Open Food Facts product as { code, name, brand, quantity, serving, per100 }, or null
  // when it has no name. Energy in kJ only is converted to kcal; missing values stay null.
  function fromOpenFoodFacts(product) {
    if (!product || typeof product !== 'object') return null;
    const name = String(product.product_name_pt || product.product_name || '').trim();
    if (!name) return null;
    const n = product.nutriments || {};
    const kj = number(n['energy-kj_100g'] ?? n.energy_100g);
    let kcal = number(n['energy-kcal_100g']);
    if (kcal === null && kj !== null) kcal = Math.round(kj / 4.184);
    const round = value => value === null ? null : Math.round(value * 10) / 10;
    const serving = number(product.serving_quantity);
    return {
      code: String(product.code || ''),
      name: name.slice(0, 60),
      brand: String(product.brands || '').split(',')[0].trim().slice(0, 30),
      quantity: String(product.quantity || '').trim().slice(0, 20),
      serving: serving && serving <= 2000 ? serving : null,
      per100: {
        kcal: kcal === null ? null : Math.round(kcal),
        p: round(number(n.proteins_100g)),
        c: round(number(n.carbohydrates_100g)),
        f: round(number(n.fat_100g))
      }
    };
  }

  function recentKey(item) {
    return item.src === 'taco' ? `taco:${item.id}` : `off:${item.code}`;
  }

  // Most recent first, one entry per food, the portion last used kept.
  function addRecent(list, item, max = MAX_RECENTS) {
    const key = recentKey(item);
    return [item, ...(Array.isArray(list) ? list : []).filter(old => old && recentKey(old) !== key)].slice(0, max);
  }

  return { words, searchTaco, tacoPer100, scale, barcode, fromOpenFoodFacts, addRecent, recentKey, MAX_RECENTS };
});
