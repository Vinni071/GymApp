const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/training.js');

const set = (kg, reps, done = true) => ({ kg: String(kg), reps: String(reps), done });

test('parseRange handles en dash, hyphen and single values', () => {
  assert.deepEqual(L.parseRange('8–12'), { min: 8, max: 12 });
  assert.deepEqual(L.parseRange('6-10'), { min: 6, max: 10 });
  assert.deepEqual(L.parseRange('12'), { min: 12, max: 12 });
  assert.equal(L.parseRange(''), null);
});

test('cleanSet ignores empty sets and parses comma decimals', () => {
  assert.equal(L.cleanSet({ kg: '40', reps: '' }), null);
  assert.equal(L.cleanSet(null), null);
  assert.deepEqual(L.cleanSet({ kg: '37,5', reps: '10', done: true }), { kg: 37.5, reps: 10, done: true });
  assert.deepEqual(L.cleanSet({ kg: '', reps: '30' }), { kg: 0, reps: 30, done: false });
});

test('previousSession returns the latest earlier session only', () => {
  const workouts = {
    '2026-12-01': { sets: { supino: [set(40, 10), set(40, 9)] } },
    '2026-12-03': { sets: { supino: [set(42.5, 8)] } },
    '2026-12-05': { sets: { supino: [set(45, 6)] } }
  };
  const prev = L.previousSession(workouts, 'supino', '2026-12-05');
  assert.equal(prev.date, '2026-12-03');
  assert.equal(prev.sets[0].kg, 42.5);
  assert.equal(L.previousSession(workouts, 'supino', '2026-12-01'), null);
});

test('history includes sets parked by a leg-day swap', () => {
  const workouts = { '2026-12-02': { sets: { supino: [set(40, 10)] }, legDayRecords: { sets: { 'leg-press': [set(100, 12)] } } } };
  assert.equal(L.exerciseHistory(workouts, 'leg-press').length, 1);
});

test('suggestion follows double progression', () => {
  const top = { date: 'x', sets: [{ kg: 40, reps: 12 }, { kg: 40, reps: 12 }] };
  assert.deepEqual(
    (({ type, kg, reps }) => ({ type, kg, reps }))(L.suggestion(top, '8–12')),
    { type: 'increase', kg: 42.5, reps: 8 }
  );
  const light = { date: 'x', sets: [{ kg: 8, reps: 20 }] };
  assert.equal(L.suggestion(light, '12–20').kg, 9);
  const mid = { date: 'x', sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 9 }] };
  assert.equal(L.suggestion(mid, '8–12').type, 'keep');
  const tooHeavy = { date: 'x', sets: [{ kg: 50, reps: 5 }] };
  const down = L.suggestion(tooHeavy, '8–12');
  assert.equal(down.type, 'decrease');
  assert.equal(down.kg, 47.5);
  const plank = { date: 'x', sets: [{ kg: 0, reps: 45 }, { kg: 0, reps: 45 }] };
  assert.equal(L.suggestion(plank, '30–45', { timed: true }).reps, 50);
  assert.equal(L.suggestion(null, '8–12'), null);
});

test('personal records need an earlier session and a better set', () => {
  const workouts = {
    '2026-12-01': { sets: { supino: [set(40, 10)] } },
    '2026-12-04': { sets: { supino: [set(40, 11)] } }
  };
  assert.equal(L.isPersonalRecord(workouts, 'supino', '2026-12-01', set(40, 10)), false, 'first session never counts');
  assert.equal(L.isPersonalRecord(workouts, 'supino', '2026-12-04', set(40, 11)), true);
  assert.equal(L.isPersonalRecord(workouts, 'supino', '2026-12-04', set(40, 10)), false);
  assert.equal(L.isPersonalRecord(workouts, 'supino', '2026-12-04', { kg: '', reps: '' }), false);
  assert.equal(L.countPersonalRecords(workouts, ['supino']), 1);
});

test('strengthSeries reports heaviest load per session', () => {
  const workouts = {
    '2026-12-01': { sets: { remada: [set(30, 12), set(32.5, 8)] } },
    '2026-12-08': { sets: { remada: [set(35, 8)] } }
  };
  const series = L.strengthSeries(workouts, 'remada');
  assert.deepEqual(series.map(p => p.value), [32.5, 35]);
  assert.ok(series.every(p => p.loaded));
});

test('backupStatus waits for data, then reminds weekly and respects snooze', () => {
  const empty = { workouts: {}, weights: [{}] };
  assert.equal(L.backupStatus(empty, '2026-12-09').due, false);
  const data = { workouts: { a: { finished: true } }, weights: [] };
  assert.deepEqual(L.backupStatus(data, '2026-12-09'), { due: true, days: null });
  assert.equal(L.backupStatus({ ...data, lastBackupAt: '2026-12-05T10:00:00' }, '2026-12-09').due, false);
  assert.deepEqual(L.backupStatus({ ...data, lastBackupAt: '2026-12-01T10:00:00' }, '2026-12-09'), { due: true, days: 8 });
  assert.equal(L.backupStatus({ ...data, backupSnoozeUntil: '2026-12-10' }, '2026-12-09').due, false);
});

test('migrate upgrades v1 data and rejects unusable input', () => {
  const v1 = { version: 1, profile: { name: 'A' }, workouts: {}, weights: [] };
  const out = L.migrate(v1);
  assert.equal(out.version, L.CURRENT_VERSION);
  assert.deepEqual(out.meals, {});
  assert.equal(out.lastBackupAt, null);
  assert.equal(v1.version, 1, 'input is not mutated');
  assert.throws(() => L.migrate({ version: 99, profile: {} }), /mais nova/);
  assert.throws(() => L.migrate({ version: 1 }), /Perfil/);
  assert.throws(() => L.migrate('x'), /Formato/);
});
