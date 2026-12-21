const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../lib/foods.js');
const T = require('../lib/taco.js');

const byName = name => T.FOODS.find(food => food[1] === name);

test('the TACO table has its 597 foods with sane per-100 g values', () => {
  assert.equal(T.FOODS.length, 597);
  assert.equal(new Set(T.FOODS.map(food => food[0])).size, 597);
  for (const [id, name, cat, ...values] of T.FOODS) {
    assert.ok(name && T.CATEGORIES[cat], `food ${id}`);
    for (const value of values) assert.ok(value === null || (value >= 0 && value <= 900), `food ${id}`);
  }
  assert.deepEqual(byName('Arroz, tipo 1, cozido').slice(3), [128, 2.5, 28.1, 0.2]);
});

test('searchTaco ignores accents, case and word order', () => {
  const names = query => F.searchTaco(T.FOODS, query).map(food => food[1]);
  assert.ok(names('FEIJAO carioca').includes('Feijão, carioca, cozido'));
  assert.ok(names('grelhado frango').some(name => name.startsWith('Frango, peito, sem pele, grelhado')));
  assert.ok(names('pao frances').includes('Pão, trigo, francês'));
  assert.deepEqual(names('   '), []);
  assert.deepEqual(names('xyzzy'), []);
  assert.equal(F.searchTaco(T.FOODS, 'a', 5).length, 5);
});

test('searchTaco ranks names that start with the first word first', () => {
  const found = F.searchTaco(T.FOODS, 'banana');
  assert.ok(found.length > 1);
  const first = found.findIndex(food => !F.words(food[1])[0].startsWith('banana'));
  if (first !== -1) assert.ok(found.slice(first).every(food => !F.words(food[1])[0].startsWith('banana')));
});

test('scale keeps missing values null and rounds portions', () => {
  assert.deepEqual(F.scale({ kcal: 128, p: 2.5, c: 28.1, f: 0.2 }, 150), { kcal: 192, p: 3.8, c: 42.2, f: 0.3 });
  assert.deepEqual(F.scale({ kcal: 884, p: null, c: null, f: 100 }, 10), { kcal: 88, p: null, c: null, f: 10 });
  assert.deepEqual(F.scale({ kcal: 100, p: 1, c: 1, f: 1 }, 'x'), { kcal: null, p: null, c: null, f: null });
});

test('barcode accepts 8 to 14 digits only', () => {
  assert.equal(F.barcode('7891000100103'), '7891000100103');
  assert.equal(F.barcode(' 7891 0001 0010 3 '), '7891000100103');
  assert.equal(F.barcode('1234567'), null);
  assert.equal(F.barcode('leite 7891000100103'), null);
});

test('fromOpenFoodFacts reads names, brands and per-100 g values', () => {
  const product = F.fromOpenFoodFacts({
    code: '7891000100103', product_name: 'Milk', product_name_pt: 'Leite em pó', brands: 'Ninho, Nestlé',
    quantity: '400 g', serving_quantity: '26',
    nutriments: { 'energy-kcal_100g': 496.4, proteins_100g: 25.44, carbohydrates_100g: '38', fat_100g: 26 }
  });
  assert.deepEqual(product, {
    code: '7891000100103', name: 'Leite em pó', brand: 'Ninho', quantity: '400 g', serving: 26,
    per100: { kcal: 496, p: 25.4, c: 38, f: 26 }
  });
});

test('fromOpenFoodFacts converts kJ and leaves unknown values null', () => {
  const product = F.fromOpenFoodFacts({ code: '1', product_name: 'Bolacha', nutriments: { 'energy-kj_100g': 2092, proteins_100g: '' } });
  assert.deepEqual(product.per100, { kcal: 500, p: null, c: null, f: null });
  assert.equal(product.serving, null);
  assert.equal(F.fromOpenFoodFacts({ code: '2', product_name: '  ' }), null);
  assert.equal(F.fromOpenFoodFacts(null), null);
});

test('addRecent keeps one entry per food, newest first, up to the limit', () => {
  let list = [];
  list = F.addRecent(list, { src: 'taco', id: 3, grams: 100 });
  list = F.addRecent(list, { src: 'off', code: '789', grams: 30 });
  list = F.addRecent(list, { src: 'taco', id: 3, grams: 150 });
  assert.deepEqual(list, [{ src: 'taco', id: 3, grams: 150 }, { src: 'off', code: '789', grams: 30 }]);
  for (let id = 10; id < 30; id++) list = F.addRecent(list, { src: 'taco', id, grams: 100 });
  assert.equal(list.length, F.MAX_RECENTS);
  assert.equal(list[0].id, 29);
  assert.deepEqual(F.addRecent('broken', { src: 'taco', id: 1 }), [{ src: 'taco', id: 1 }]);
});
