const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/training.js');
const LIB = require('../lib/exercises.js');
const P = require('../lib/programs.js');

const hybrid = P.get('hibrido');
const day = n => L.normalizePlan(null, hybrid.workouts)[n];

test('programs are valid plans built on the five fixed slots and known exercises', () => {
  assert.equal(P.get('nao-existe'), null);
  assert.equal(P.get('toString'), null);
  assert.deepEqual(hybrid.workouts.map(w => w.id), ['upperA', 'lowerA', 'push', 'pull', 'lowerB']);
  for (const w of hybrid.workouts) {
    w.exercises.forEach((e, i) => {
      assert.deepEqual(L.normalizeExercise(e, i), e);
      assert.ok(LIB.get(e[0]), `unknown exercise ${e[0]}`);
    });
    const blocks = L.exerciseBlocks(w.exercises, w.blocks);
    assert.equal(blocks.length, (w.blocks || []).length, `broken block in ${w.name}`);
  }
  // Guided circuits only use timed exercises.
  day(3).exercises.forEach(e => assert.ok(LIB.isTimed(e[0])));
});

test('the hybrid program matches the requested volumes', () => {
  assert.deepEqual([0, 1, 2].map(n => day(n).exercises.every(e => e[2] === 3)), [true, true, true]);
  assert.deepEqual(day(2).exercises.slice(0, 2).map(e => e[3]), ['6', '12']);
  assert.ok(day(4).exercises.every(e => e[2] === 5 && e[3] === '15'));
  assert.deepEqual([2, 4, 6].map(d => P.totalSeconds(P.runSteps(P.runFor('hibrido', d)))), [1440, 1545, 1440]);
  assert.deepEqual([0, 1, 3, 5].map(d => P.runFor('hibrido', d)), [null, null, null, null]);
  assert.equal(P.runFor(undefined, 2), null);
  const steps = P.runSteps(P.runFor('hibrido', 4));
  assert.equal(steps.length, 16);
  assert.deepEqual(steps.slice(0, 3).map(s => [s.seconds, s.zone]), [[300, 1], [45, 3], [90, 1]]);
});

test('timed circuit: 2 rounds of the sequence done twice, 20 s each, resting once', () => {
  const w = day(3), [block] = L.exerciseBlocks(w.exercises, w.blocks);
  const steps = P.circuitSteps(w.exercises, block), work = steps.filter(s => s.mark);
  assert.equal(work.length, 16);
  assert.ok(work.every(s => s.seconds === 20));
  assert.equal(steps.filter(s => s.label === 'Descanso').length, 1);
  assert.equal(steps[9].label, 'Descanso');
  assert.deepEqual(work.at(-1).mark, { id: 'prancha', index: 3 });
});

test('locate finds the step for any elapsed time, including after the end', () => {
  const steps = [{ seconds: 10 }, { seconds: 5 }];
  assert.deepEqual(P.locate(steps, 0), { index: 0, start: 0, left: 10 });
  assert.deepEqual(P.locate(steps, 10), { index: 1, start: 10, left: 5 });
  assert.equal(P.locate(steps, 15).index, 2);
  assert.equal(P.locate(steps, 999).left, 0);
});

test('heart-rate zones use the typed maximum or the age estimate', () => {
  assert.equal(P.maxHeartRate({ age: 30 }), 190);
  assert.equal(P.maxHeartRate({ age: 30, hrMax: 200 }), 200);
  assert.equal(P.maxHeartRate({ age: 30, hrMax: 20 }), 190);
  assert.equal(P.maxHeartRate({}), 190);
  assert.deepEqual(P.zoneBpm(3, 200), { min: 140, max: 158 });
});

test('bi-set: no rest until both exercises are done, then back to the first', () => {
  const w = day(0), [block] = L.exerciseBlocks(w.exercises, w.blocks), done = { done: true };
  let step = L.nextInBlock(block, w.exercises, { flexao: [done] }, 'flexao', 0);
  assert.deepEqual([step.rest, step.next[0]], [0, 'elevacao-lateral']);
  step = L.nextInBlock(block, w.exercises, { flexao: [done], 'elevacao-lateral': [done] }, 'elevacao-lateral', 0);
  assert.deepEqual([step.rest, step.next[0]], [60, 'flexao']);
  // Done in the opposite order.
  step = L.nextInBlock(block, w.exercises, { 'elevacao-lateral': [done] }, 'elevacao-lateral', 0);
  assert.deepEqual([step.rest, step.next[0]], [0, 'flexao']);
  const all = [done, done, done];
  step = L.nextInBlock(block, w.exercises, { flexao: all, 'elevacao-lateral': all }, 'elevacao-lateral', 2);
  assert.deepEqual([step.rest, step.next], [60, null]);
});

test('blocks follow swaps and disappear when edits split them', () => {
  const w = day(0);
  const swapped = L.dayExercises(w, { swaps: { flexao: 'flexao-diamante' } }, { lookup: id => LIB.get(id) });
  assert.deepEqual(L.exerciseBlocks(swapped.exercises, swapped.blocks)[0].ids, ['flexao-diamante', 'elevacao-lateral']);
  const moved = L.moveItem(w.exercises, 1, 1);
  assert.equal(L.exerciseBlocks(moved, w.blocks).some(b => b.ids.includes('flexao')), false);
  assert.deepEqual(L.exerciseBlocks(w.exercises, undefined), []);
  assert.deepEqual(L.exerciseBlocks(w.exercises, [null, { type: 'x', ids: ['flexao', 'elevacao-lateral'] }]), []);
});

test('past days keep the blocks they were trained with after a plan switch', () => {
  const plain = { id: 'upperA', name: 'Upper A', focus: 'Peito', exercises: [['supino-reto', 'Supino', 3, '8–10', 150]] };
  const past = L.dayExercises(plain, { plan: L.snapshotWorkout(day(0)), sets: {} }, { past: true });
  assert.equal(past.name, 'Treino A');
  assert.equal(past.blocks.length, 4);
  const old = L.dayExercises(day(0), { plan: L.snapshotWorkout(plain), sets: {} }, { past: true });
  assert.deepEqual([old.focus, old.blocks, old.warmup], ['Peito', undefined, undefined]);
});

test('migrate adds the run log to data saved before it existed', () => {
  assert.deepEqual(L.migrate({ version: 2, profile: {} }).runs, {});
  assert.deepEqual(L.migrate({ version: 2, profile: {}, runs: { '2027-01-05': { minutes: 24 } } }).runs, { '2027-01-05': { minutes: 24 } });
});
