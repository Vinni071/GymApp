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

test('historyByExercise matches exerciseHistory and the per-exercise record count', () => {
  const workouts = {
    '2026-12-08': { sets: { supino: [set(45, 8)], remada: [set('', '')] } },
    '2026-12-01': { sets: { supino: [set(40, 10)], remada: [set(30, 12)] } },
    '2026-12-03': { sets: { remada: [set(32.5, 10, false)] }, legDayRecords: { sets: { 'leg-press': [set(100, 12)], supino: [set(50, 5)] } } },
    '2026-12-05': { sets: { 'leg-press': [] }, upperDayRecords: { sets: { 'leg-press': [set(110, 10)] } }, finished: true },
    '2026-12-06': { sets: {}, skipped: true }
  };
  const ids = ['supino', 'remada', 'leg-press', 'prancha'];
  const history = L.historyByExercise(workouts, ids);
  for (const id of ids) assert.deepEqual(history.get(id) || [], L.exerciseHistory(workouts, id), id);
  assert.deepEqual([...L.historyByExercise(workouts, ['remada']).keys()], ['remada']);
  const naive = ids.reduce((count, id) => count + L.exerciseHistory(workouts, id).filter((session, index, all) =>
    index > 0 && Math.max(...session.sets.map(L.setScore)) > Math.max(...all.slice(0, index).flatMap(s => s.sets.map(L.setScore))) + 1e-9).length, 0);
  assert.equal(L.countPersonalRecords(workouts, ids), naive);
  assert.equal(L.formatKg(42.5), '42,5');
  assert.equal(L.formatKg('1250'), '1.250');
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

// ---- Editable plan ----
const DEFAULTS = [
  { id: 'upperA', short: 'Upper A', name: 'Upper A', focus: 'Peito', exercises: [['supino-reto', 'Supino reto', 3, '6–10'], ['remada', 'Remada', 3, '8–12'], ['puxada', 'Puxada', 3, '8–12'], ['rosca', 'Rosca', 2, '10–15']] },
  { id: 'lowerA', short: 'Lower A', name: 'Lower A', focus: 'Pernas', exercises: [['leg-press', 'Leg press', 3, '8–12']] }
];

test('normalizeReps accepts common formats and rejects nonsense', () => {
  assert.equal(L.normalizeReps('8-12'), '8–12');
  assert.equal(L.normalizeReps(' 8 – 12 '), '8–12');
  assert.equal(L.normalizeReps('8 a 12'), '8–12');
  assert.equal(L.normalizeReps('10'), '10');
  assert.equal(L.normalizeReps('10-10'), '10');
  assert.equal(L.normalizeReps('12-8'), null);
  assert.equal(L.normalizeReps('0'), null);
  assert.equal(L.normalizeReps('muitas'), null);
});

test('normalizePlan returns defaults with explicit rest when nothing is saved', () => {
  const plan = L.normalizePlan(null, DEFAULTS);
  assert.equal(plan.length, 2);
  assert.deepEqual(plan[0].exercises.map(e => e[4]), [150, 150, 150, 90]);
  assert.notEqual(plan[0].exercises, DEFAULTS[0].exercises, 'returns a copy');
  assert.equal(L.isCustomPlan(null, DEFAULTS), false);
});

test('normalizePlan keeps valid edits and repairs invalid parts', () => {
  const saved = { workouts: [
    { id: 'hacked', name: '  Peito   forte ', focus: '', exercises: [
      ['custom-crucifixo', 'Crucifixo', 4, '10-12', 60],
      ['custom-crucifixo', 'Duplicado', 3, '8–12', 90],
      ['BAD ID', 'x', 3, '8–12', 90],
      ['remada', 'Remada', 0, '8–12', 90],
      ['puxada', 'Puxada', 3, '8–12', 5]
    ] },
    { name: 'Pernas', exercises: [] }
  ] };
  const plan = L.normalizePlan(saved, DEFAULTS);
  assert.equal(plan[0].id, 'upperA', 'slot ids stay fixed');
  assert.equal(plan[0].name, 'Peito forte');
  assert.equal(plan[0].focus, 'Peito', 'empty focus falls back');
  assert.deepEqual(plan[0].exercises, [['custom-crucifixo', 'Crucifixo', 4, '10–12', 60], ['puxada', 'Puxada', 3, '8–12', 90]]);
  assert.deepEqual(plan[1].exercises.map(e => e[0]), ['leg-press'], 'empty workout falls back to defaults');
  assert.equal(L.isCustomPlan(saved, DEFAULTS), true);
});

test('normalizePlan caps the number of exercises', () => {
  const many = Array.from({ length: 30 }, (_, i) => [`ex-${i}`, `Ex ${i}`, 3, '8–12', 90]);
  const plan = L.normalizePlan({ workouts: [{ exercises: many }] }, DEFAULTS);
  assert.equal(plan[0].exercises.length, L.PLAN_LIMITS.maxExercises);
});

test('moveItem swaps neighbours and ignores moves past the edges', () => {
  assert.deepEqual(L.moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(L.moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(L.moveItem(['a', 'b'], 0, -1), ['a', 'b']);
});

test('customExerciseId slugs the name and avoids collisions', () => {
  assert.equal(L.customExerciseId('Remada Cavalinho', new Set()), 'custom-remada-cavalinho');
  assert.equal(L.customExerciseId('Remada cavalinho', new Set(['custom-remada-cavalinho'])), 'custom-remada-cavalinho-2');
  assert.equal(L.customExerciseId('!!!', new Set()), 'custom-exercicio');
});

// ---- Exercise library ----
const LIB = require('../lib/exercises.js');

test('exercise library ids are unique and every entry is a valid plan exercise', () => {
  const ids = LIB.LIST.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');
  assert.ok(LIB.LIST.length >= 150, `only ${LIB.LIST.length} exercises`);
  LIB.LIST.forEach((e, i) => {
    assert.ok(L.normalizeExercise([e.id, e.name, 3, e.reps, 90], i), `invalid: ${e.id}`);
    assert.ok(LIB.GROUPS.includes(e.group));
    assert.ok(e.equipment);
  });
});

test('exercise library flags timed exercises', () => {
  assert.equal(LIB.isTimed('prancha'), true);
  assert.equal(LIB.isTimed('supino-reto'), false);
  assert.equal(LIB.isTimed('nao-existe'), false);
  assert.equal(LIB.get('leg-press').group, 'Quadríceps');
});

test('every library GIF is mapped to a known exercise and shipped in assets', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const [id, [datasetId]] of Object.entries(LIB.MEDIA)) {
    assert.ok(LIB.get(id), `media for unknown exercise ${id}`);
    const file = path.join(__dirname, '..', 'assets', 'animations', `${datasetId}.gif`);
    assert.ok(fs.existsSync(file), `missing ${file}`);
  }
});

test('applySwaps substitutes for one day and keeps sets and rest of the slot', () => {
  const plan = [['hack', 'Hack', 3, '8–10', 150], ['stiff', 'Stiff', 3, '8–10', 150], ['leg-press', 'Leg press', 3, '8–12', 150]];
  const lookup = id => ({ 'agachamento-livre': { name: 'Agachamento livre', reps: '5–8' }, 'leg-press': { name: 'Leg press', reps: '8–12' } })[id] || null;
  const out = L.applySwaps(plan, { hack: 'agachamento-livre' }, lookup);
  assert.deepEqual(out[0], ['agachamento-livre', 'Agachamento livre', 3, '5–8', 150, 'hack']);
  assert.deepEqual(out[1], ['stiff', 'Stiff', 3, '8–10', 150, 'stiff']);
  assert.deepEqual(L.applySwaps(plan, null, lookup).map(e => e[0]), ['hack', 'stiff', 'leg-press']);
  // Unknown exercises and duplicates of another slot are ignored.
  assert.equal(L.applySwaps(plan, { hack: 'nao-existe' }, lookup)[0][0], 'hack');
  assert.equal(L.applySwaps(plan, { hack: 'leg-press' }, lookup)[0][0], 'hack');
});

test('dayExercises keeps past days frozen and never hides recorded work', () => {
  const live = { id: 'upperA', name: 'Upper A', exercises: [['supino', 'Supino', 3, '8–10', 150]] };
  const snap = L.snapshotWorkout({ id: 'upperA', name: 'Upper antigo', exercises: [['remada', 'Remada', 4, '8–12', 120, 'x']] });
  assert.deepEqual(snap.exercises[0], ['remada', 'Remada', 4, '8–12', 120]);
  const lookup = id => ({ crucifixo: { name: 'Crucifixo', reps: '12–15', rest: 90 } })[id] || null;
  const entry = { plan: snap, sets: { remada: [{ done: true }], crucifixo: [{ done: true }, { done: true }], antigo: [{ kg: '10' }] } };
  const past = L.dayExercises(live, entry, { past: true, lookup });
  assert.equal(past.name, 'Upper antigo');
  assert.deepEqual(past.exercises.map(e => e[0]), ['remada', 'crucifixo']);
  assert.deepEqual(past.exercises[1], ['crucifixo', 'Crucifixo', 2, '12–15', 90, 'crucifixo']);
  // Today uses the live plan; recorded exercises missing from it are still listed.
  assert.deepEqual(L.dayExercises(live, entry, { lookup }).exercises.map(e => e[0]), ['supino', 'remada', 'crucifixo']);
  // A snapshot from another slot (leg day swapped for upper) is ignored.
  assert.equal(L.dayExercises(live, { plan: { ...snap, id: 'lowerA' } }, { past: true, lookup }).exercises[0][0], 'supino');
});

test('workoutMinutes measures first set to finish and rejects implausible values', () => {
  assert.equal(L.workoutMinutes({ startedAt: '2026-12-14T18:00:00Z', completedAt: '2026-12-14T18:52:20Z' }), 52);
  assert.equal(L.workoutMinutes({ completedAt: '2026-12-14T18:52:00Z' }), null);
  assert.equal(L.workoutMinutes({ startedAt: '2026-12-14T08:00:00Z', completedAt: '2026-12-14T20:00:00Z' }), null);
  assert.equal(L.formatDuration(52), '52 min');
  assert.equal(L.formatDuration(65), '1 h 05 min');
  assert.equal(L.formatDuration(120), '2 h');
});

const MENU = [
  { id: 'almoco', name: 'Almoço', time: '12h', icon: 'utensils', kcal: 710, p: 65, c: 75, f: 18, foods: 'Arroz e feijão' },
  { id: 'ceia', name: 'Ceia', time: '22h', icon: 'moon', kcal: 475, p: 25, c: 73, f: 9, foods: 'Leite e aveia' }
];

test('normalizeMenu falls back to the defaults and cleans saved meals', () => {
  assert.deepEqual(L.normalizeMenu(null, MENU), MENU);
  assert.deepEqual(L.normalizeMenu([], MENU), MENU);
  assert.deepEqual(L.normalizeMenu([{ id: 'x', name: '  ' }, 'junk'], MENU), MENU);
  const menu = L.normalizeMenu([
    { id: 'cafe', name: '  Café   da manhã ', time: '7h', icon: 'rocket', kcal: '320.4', p: -3, c: 'abc', f: 99999, foods: 'Pão' },
    { id: 'cafe', name: 'Duplicada' },
    { id: 'Bad Id', name: 'Inválida' }
  ], MENU);
  assert.deepEqual(menu, [{ id: 'cafe', name: 'Café da manhã', time: '7h', icon: 'utensils', kcal: 320, p: 0, c: 0, f: 300, foods: 'Pão' }]);
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, name: `R${i}` }));
  assert.equal(L.normalizeMenu(many, MENU).length, L.MENU_LIMITS.maxMeals);
  assert.equal(L.isCustomMenu(null, MENU), false);
  assert.equal(L.isCustomMenu(MENU, MENU), false);
  assert.equal(L.isCustomMenu([{ ...MENU[0], kcal: 700 }, MENU[1]], MENU), true);
});

test('checkedMeals reads stored values and older `true` entries', () => {
  const edited = [{ ...MENU[0], kcal: 900 }];
  const day = { almoco: { name: 'Almoço', kcal: 710, p: 65, c: 75, f: 18 }, ceia: true, sumiu: true, jantar: false };
  assert.deepEqual(L.checkedMeals(day, edited, MENU), [
    { id: 'almoco', name: 'Almoço', kcal: 710, p: 65, c: 75, f: 18 },
    { id: 'ceia', name: 'Ceia', kcal: 475, p: 25, c: 73, f: 9 }
  ]);
  assert.deepEqual(L.checkedMeals({ almoco: true }, edited, MENU)[0].kcal, 900);
  assert.deepEqual(L.checkedMeals(null, MENU, MENU), []);
});

test('freezeMeals keeps past totals when the menu changes', () => {
  const days = { '2026-12-01': { almoco: true, ceia: false }, '2026-12-02': { ceia: { name: 'Ceia', kcal: 400, p: 20, c: 60, f: 8 } } };
  const frozen = L.freezeMeals(days, MENU, MENU);
  assert.deepEqual(frozen['2026-12-01'], { almoco: { name: 'Almoço', kcal: 710, p: 65, c: 75, f: 18 }, ceia: false });
  assert.deepEqual(frozen['2026-12-02'], days['2026-12-02']);
  assert.equal(days['2026-12-01'].almoco, true, 'the input is not changed');
  const later = L.checkedMeals(frozen['2026-12-01'], [{ ...MENU[0], kcal: 1000 }], MENU);
  assert.equal(later[0].kcal, 710);
});

test('customMealId picks the first free id', () => {
  assert.equal(L.customMealId(new Set()), 'refeicao-1');
  assert.equal(L.customMealId(new Set(['refeicao-1', 'refeicao-2'])), 'refeicao-3');
});
