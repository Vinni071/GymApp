const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../lib/hydration.js');

test('the default routine spreads the goal and ends exactly on it', () => {
  const slots = H.waterSlots(2000, null);
  assert.deepEqual(slots.map(s => s.time), ['07:00', '09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00']);
  assert.deepEqual(slots.map(s => s.target), [250, 500, 750, 1000, 1250, 1500, 1750, 2000]);
});

test('every valid routine has growing targets that end on the goal', () => {
  for (const goal of [500, 1234, 2000, 3850, 6000]) for (const every of H.INTERVALS) for (const [start, end] of [['00:00', '23:59'], ['06:30', '22:00'], ['08:00', '12:00']]) {
    const targets = H.waterSlots(goal, { start, end, every }).map(s => s.target);
    assert.ok(targets.length >= 2);
    assert.equal(targets.at(-1), goal);
    targets.forEach((t, i) => assert.ok(t > (targets[i - 1] || 0), `${goal}/${every}: ${targets}`));
  }
});

test('invalid routines and goals fall back to the defaults', () => {
  for (const bad of [null, {}, { start: '22:00', end: '07:00', every: 120 }, { start: '07:00', end: '08:00', every: 120 }, { start: '7:00', end: '22:00', every: 120 }, { start: '07:00', end: '22:00', every: 7 }]) {
    assert.equal(H.validRoutine(bad), false);
    assert.deepEqual(H.normalizeRoutine(bad), H.DEFAULT_ROUTINE);
  }
  assert.deepEqual([undefined, 'x', 10, 99999, 3000, '2500'].map(H.waterGoal), [2000, 2000, 2000, 2000, 3000, 2500]);
});

test('status: done, late and upcoming times', () => {
  const slots = H.waterSlots(2000, null);
  const status = H.waterStatus(slots, 500, H.minutes('13:30'));
  assert.deepEqual(status.slots.map(s => s.state), ['done', 'done', 'late', 'late', 'next', 'next', 'next', 'next']);
  assert.equal(status.late, 500);
  assert.equal(status.next.time, '15:00');
  assert.equal(H.waterStatus(slots, 0, H.minutes('06:00')).late, 0);
  assert.equal(H.waterStatus(slots, 2000, Infinity).late, 0);
  assert.equal(H.waterStatus(slots, 2000, 600).next, null);
});

test('a new title every 5 levels, and the last one stays', () => {
  assert.deepEqual(H.TITLES.map(t => t.level), [1, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)]);
  assert.equal(new Set(H.TITLES.map(t => t.name)).size, H.TITLES.length);
  assert.equal(H.levelOf(0), 1);
  assert.equal(H.levelOf(999), 4);
  assert.equal(H.levelOf(1000), 5);
  assert.equal(H.titleFor(4).level, 1);
  assert.equal(H.titleFor(5).level, 5);
  assert.equal(H.titleFor(9).level, 5);
  assert.equal(H.nextTitle(5).level, 10);
  assert.equal(H.titleFor(250).level, 100);
  assert.equal(H.nextTitle(100), null);
});
