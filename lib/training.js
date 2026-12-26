/* Pure training logic shared by the app and the Node tests. No DOM, no storage. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymLogic = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const CURRENT_VERSION = 2;
  const BACKUP_INTERVAL_DAYS = 7;
  const DAY_MS = 864e5;

  function toNumber(value) {
    if (value === null || value === undefined || value === '') return NaN;
    return Number(String(value).replace(',', '.'));
  }

  // "8–12", "8-12" or "12" → { min, max }.
  function parseRange(text) {
    const parts = String(text || '').split(/[–-]/).map(part => parseInt(part, 10)).filter(Number.isFinite);
    if (!parts.length) return null;
    return { min: parts[0], max: parts[parts.length - 1] };
  }

  // A set counts as performed when it has repetitions (or seconds) recorded.
  function cleanSet(set) {
    if (!set) return null;
    const reps = toNumber(set.reps);
    if (!Number.isFinite(reps) || reps <= 0) return null;
    const kg = toNumber(set.kg);
    return { kg: Number.isFinite(kg) && kg >= 0 ? kg : 0, reps, done: !!set.done };
  }

  // All the set lists stored for a day, including records parked by a leg-day swap.
  function sessionSetLists(entry) {
    if (!entry) return [];
    return [entry.sets, entry.legDayRecords?.sets, entry.upperDayRecords?.sets].filter(Boolean);
  }

  function setsOn(entry, exerciseId) {
    for (const lists of sessionSetLists(entry)) {
      const sets = (lists[exerciseId] || []).map(cleanSet).filter(Boolean);
      if (sets.length) return sets;
    }
    return [];
  }

  // Sessions for one exercise in date order: [{ date, sets }].
  function exerciseHistory(workouts, exerciseId, { before } = {}) {
    return Object.keys(workouts || {}).sort()
      .filter(date => !before || date < before)
      .map(date => ({ date, sets: setsOn(workouts[date], exerciseId) }))
      .filter(session => session.sets.length);
  }

  // The same sessions as exerciseHistory(workouts, id) for many exercises, read in a single
  // pass over the log instead of one pass per exercise: Map(id → [{ date, sets }]).
  // With exerciseIds, only those exercises are collected.
  function historyByExercise(workouts, exerciseIds) {
    const wanted = exerciseIds ? new Set(exerciseIds) : null;
    const history = new Map();
    for (const date of Object.keys(workouts || {}).sort()) {
      const entry = workouts[date], ids = new Set();
      for (const lists of sessionSetLists(entry)) if (typeof lists === 'object') Object.keys(lists).forEach(id => ids.add(id));
      for (const id of ids) {
        if (wanted && !wanted.has(id)) continue;
        const sets = setsOn(entry, id);
        if (!sets.length) continue;
        if (!history.has(id)) history.set(id, []);
        history.get(id).push({ date, sets });
      }
    }
    return history;
  }

  function previousSession(workouts, exerciseId, date) {
    return exerciseHistory(workouts, exerciseId, { before: date }).at(-1) || null;
  }

  // Epley estimate for loaded sets; plain reps/seconds for body-weight or timed work.
  function setScore(set) {
    return set.kg > 0 ? set.kg * (1 + set.reps / 30) : set.reps;
  }

  function bestSet(sets) {
    return sets.reduce((best, set) => !best || setScore(set) > setScore(best) ? set : best, null);
  }

  function loadStep(kg) {
    return kg >= 20 ? 2.5 : 1;
  }

  // Double progression: once every set reaches the top of the range, add load.
  function suggestion(previous, repRange, { timed = false } = {}) {
    const range = parseRange(repRange);
    if (!previous || !previous.sets.length || !range) return null;
    const sets = previous.sets;
    const heaviest = Math.max(...sets.map(set => set.kg));
    const allTop = sets.every(set => set.reps >= range.max);
    if (timed) {
      return allTop
        ? { type: 'increase', reps: range.max + 5, text: `Aumente o tempo: tente ${range.max + 5} s` }
        : { type: 'keep', reps: range.max, text: `Busque ${range.max} s em todas as séries` };
    }
    if (allTop && heaviest > 0) {
      const kg = heaviest + loadStep(heaviest);
      return { type: 'increase', kg, reps: range.min, text: `Suba a carga: tente ${formatKg(kg)} kg × ${range.min}` };
    }
    if (allTop) return { type: 'increase', reps: range.max + 2, text: `Ótimo! Tente ${range.max + 2} repetições` };
    const lowest = Math.min(...sets.map(set => set.reps));
    if (lowest < range.min && heaviest > 0) {
      const kg = Math.max(0, heaviest - loadStep(heaviest));
      return { type: 'decrease', kg, reps: range.min, text: `Reduza para ${formatKg(kg)} kg e mire ${range.min}+ reps` };
    }
    return heaviest > 0
      ? { type: 'keep', kg: heaviest, reps: range.max, text: `Mantenha ${formatKg(heaviest)} kg e busque ${range.max} reps` }
      : { type: 'keep', reps: range.max, text: `Busque ${range.max} repetições em todas as séries` };
  }

  // A set is a personal record when it beats every earlier session for that exercise.
  // The very first session never counts, so the first workout does not flood the screen.
  function isPersonalRecord(workouts, exerciseId, date, set) {
    const clean = cleanSet(set);
    if (!clean) return false;
    const earlier = exerciseHistory(workouts, exerciseId, { before: date });
    if (!earlier.length) return false;
    const record = Math.max(...earlier.flatMap(session => session.sets.map(setScore)));
    return setScore(clean) > record + 1e-9;
  }

  function countPersonalRecords(workouts, exerciseIds) {
    const history = historyByExercise(workouts, exerciseIds);
    let count = 0;
    for (const id of exerciseIds) {
      let record = -Infinity;
      (history.get(id) || []).forEach((session, index) => {
        const best = Math.max(...session.sets.map(setScore));
        if (index > 0 && best > record + 1e-9) count++;
        record = Math.max(record, best);
      });
    }
    return count;
  }

  // Points for the strength chart: heaviest load (or most reps/seconds) per session.
  function strengthSeries(workouts, exerciseId) {
    return exerciseHistory(workouts, exerciseId).map(({ date, sets }) => {
      const best = bestSet(sets);
      const loaded = sets.some(set => set.kg > 0);
      const top = loaded
        ? sets.reduce((a, b) => b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a)
        : sets.reduce((a, b) => b.reps > a.reps ? b : a);
      return { date, value: loaded ? top.kg : top.reps, kg: top.kg, reps: top.reps, loaded, score: setScore(best) };
    });
  }

  // toLocaleString with options builds a new formatter on every call; this one is reused.
  let kgFormat = null;
  function formatKg(kg) {
    kgFormat ??= new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
    return kgFormat.format(Number(kg));
  }

  function formatSets(sets) {
    return sets.map(set => set.kg > 0 ? `${formatKg(set.kg)}×${set.reps}` : `${set.reps}`).join(' · ');
  }

  function daysBetween(fromIso, toKey) {
    const from = new Date(fromIso);
    const [y, m, d] = toKey.split('-').map(Number);
    const to = new Date(y, m - 1, d);
    return Math.floor((to - new Date(from.getFullYear(), from.getMonth(), from.getDate())) / DAY_MS);
  }

  // Remind once there is something worth protecting and the last backup is old.
  function backupStatus(data, todayKey) {
    const finished = Object.values(data.workouts || {}).filter(w => w?.finished).length;
    const meaningful = finished > 0 || (data.weights || []).length > 1;
    if (!meaningful) return { due: false };
    if (data.backupSnoozeUntil && data.backupSnoozeUntil > todayKey) return { due: false };
    if (!data.lastBackupAt) return { due: true, days: null };
    const days = daysBetween(data.lastBackupAt, todayKey);
    return { due: days >= BACKUP_INTERVAL_DAYS, days };
  }

  // Bring stored or imported data up to the current schema. Throws on unusable input.
  function migrate(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Formato não reconhecido');
    const version = Number(input.version);
    if (!Number.isInteger(version) || version < 1) throw Error('Formato não reconhecido');
    if (version > CURRENT_VERSION) throw Error('Backup criado por uma versão mais nova do app');
    if (!input.profile || typeof input.profile !== 'object') throw Error('Perfil ausente');
    const data = { ...input };
    for (const key of ['workouts', 'meals', 'extras', 'habits', 'runs']) {
      if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key])) data[key] = {};
    }
    if (!Array.isArray(data.weights)) data.weights = [];
    // v1 → v2: backup bookkeeping fields.
    if (version < 2) {
      data.lastBackupAt = data.lastBackupAt ?? null;
      data.backupSnoozeUntil = data.backupSnoozeUntil ?? null;
    }
    data.version = CURRENT_VERSION;
    return data;
  }

  // ---- Editable training plan ----
  const PLAN_LIMITS = { maxExercises: 15, maxSets: 10, minRest: 15, maxRest: 600, name: 60, workoutName: 30, focus: 60 };
  const EXERCISE_ID = /^[a-z0-9-]{1,40}$/;

  // "8-12", "8 – 12", "12" → "8–12" / "12"; anything else (or min > max) → null.
  function normalizeReps(text) {
    const match = String(text ?? '').trim().match(/^(\d{1,3})(?:\s*[–\-a]\s*(\d{1,3}))?$/);
    if (!match) return null;
    const min = Number(match[1]), max = match[2] === undefined ? min : Number(match[2]);
    if (min < 1 || max < min) return null;
    return min === max ? String(min) : `${min}–${max}`;
  }

  function cleanText(value, limit) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
  }

  function defaultRest(position) {
    return position < 3 ? 150 : 90;
  }

  // Exercise tuple: [id, name, sets, reps, restSeconds]. Returns null when unusable.
  function normalizeExercise(raw, position) {
    if (!Array.isArray(raw)) return null;
    const [id, name, sets, reps, rest] = raw;
    const cleanName = cleanText(name, PLAN_LIMITS.name);
    const cleanReps = normalizeReps(reps);
    const setCount = Number(sets);
    if (!EXERCISE_ID.test(String(id)) || !cleanName || !cleanReps) return null;
    if (!Number.isInteger(setCount) || setCount < 1 || setCount > PLAN_LIMITS.maxSets) return null;
    const restSeconds = Number(rest);
    const validRest = Number.isInteger(restSeconds) && restSeconds >= PLAN_LIMITS.minRest && restSeconds <= PLAN_LIMITS.maxRest;
    return [id, cleanName, setCount, cleanReps, validRest ? restSeconds : defaultRest(position)];
  }

  // The plan keeps the default five weekday slots and their ids (the leg-day swap
  // and makeup sessions rely on them); names, focus and exercises are editable.
  // Invalid parts fall back to the defaults so a bad save can never break the app.
  function normalizePlan(plan, defaults) {
    const saved = plan && Array.isArray(plan.workouts) ? plan.workouts : [];
    return defaults.map((base, slot) => {
      const source = saved[slot] && typeof saved[slot] === 'object' ? saved[slot] : base;
      const seen = new Set();
      let exercises = (Array.isArray(source.exercises) ? source.exercises : [])
        .map((exercise, position) => normalizeExercise(exercise, position))
        .filter(exercise => exercise && !seen.has(exercise[0]) && seen.add(exercise[0]))
        .slice(0, PLAN_LIMITS.maxExercises);
      if (!exercises.length) exercises = base.exercises.map((exercise, position) => normalizeExercise(exercise, position));
      return {
        id: base.id,
        short: base.short,
        name: cleanText(source.name, PLAN_LIMITS.workoutName) || base.name,
        focus: cleanText(source.focus, PLAN_LIMITS.focus) || base.focus,
        exercises,
        // Set by the program (lib/programs.js), not editable.
        ...(base.warmup ? { warmup: base.warmup } : {}),
        ...(base.blocks ? { blocks: base.blocks } : {})
      };
    });
  }

  function isCustomPlan(plan, defaults) {
    return JSON.stringify(normalizePlan(plan, defaults)) !== JSON.stringify(normalizePlan(null, defaults));
  }

  function moveItem(list, index, delta) {
    const target = index + delta;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list.slice();
    const copy = list.slice();
    [copy[index], copy[target]] = [copy[target], copy[index]];
    return copy;
  }

  function customExerciseId(name, taken) {
    const base = 'custom-' + (String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 25) || 'exercicio');
    let id = base, n = 2;
    while (taken.has(id)) id = `${base}-${n++}`;
    return id;
  }

  // One-day substitutions: { originalId: replacementId }. The replacement keeps the
  // slot's sets and rest, takes its own rep range, and records under its own id so
  // history, suggestions and records follow the exercise actually done.
  // Result tuples: [id, name, sets, reps, rest, originalId].
  function applySwaps(exercises, swaps, lookup) {
    const taken = new Set(exercises.map(e => e[0]));
    return exercises.map(([id, name, sets, reps, rest]) => {
      const to = swaps && typeof swaps === 'object' ? swaps[id] : null;
      const info = to && to !== id && EXERCISE_ID.test(String(to)) && !taken.has(to) ? lookup(to) : null;
      if (!info) return [id, name, sets, reps, rest, id];
      taken.add(to);
      return [to, cleanText(info.name, PLAN_LIMITS.name) || to, sets, normalizeReps(info.reps) || reps, rest, id];
    });
  }

  // Copy of a plan workout stored in a day's entry once that day is trained,
  // so later plan edits do not rewrite history.
  function snapshotWorkout(workout) {
    return {
      id: workout.id, name: workout.name, focus: workout.focus, exercises: workout.exercises.map(e => e.slice(0, 5)),
      ...(workout.warmup ? { warmup: workout.warmup } : {}),
      ...(workout.blocks ? { blocks: workout.blocks } : {})
    };
  }

  const BLOCK_TYPES = ['biset', 'dropset', 'circuit'];

  // Bi-sets, drop sets and circuits of a day: the block's exercises (or their swaps) that are
  // still listed next to each other. A block split up by plan edits stops being one.
  // Returns [{ type, every, seconds, start, ids }], ids being the exercises done that day.
  function exerciseBlocks(exercises, blocks) {
    const out = [];
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (!block || !BLOCK_TYPES.includes(block.type) || !Array.isArray(block.ids)) continue;
      const at = exercises.map((e, i) => block.ids.includes(e[5] ?? e[0]) ? i : -1).filter(i => i >= 0);
      if (at.length < 2 || at.at(-1) - at[0] !== at.length - 1) continue;
      out.push({
        type: block.type,
        every: Number.isInteger(block.every) && block.every > 0 ? block.every : 1,
        seconds: Number(block.seconds) > 0 ? Number(block.seconds) : null,
        start: at[0], ids: at.map(i => exercises[i][0])
      });
    }
    return out;
  }

  // After a set inside a block: the exercise to go to and whether to rest first. The lap ends
  // when every exercise has that set done; the rest then comes from the block's last exercise.
  function nextInBlock(block, exercises, sets, id, index) {
    const members = block.ids.map(member => exercises.find(e => e[0] === member)).filter(Boolean);
    const open = (member, lap) => lap < member[2] && !sets?.[member[0]]?.[lap]?.done;
    const from = members.findIndex(member => member[0] === id);
    const order = [...members.slice(from + 1), ...members.slice(0, Math.max(0, from))];
    const same = order.find(member => open(member, index));
    if (same) return { rest: 0, next: same };
    const next = members.find(member => open(member, index + 1)) || null;
    return { rest: (index + 1) % block.every === 0 || !next ? members.at(-1)[4] : 0, next };
  }

  // What a date shows: past days use their frozen copy (when it belongs to the same
  // workout slot), today and older untracked days use the current plan. Swaps are
  // applied, and exercises with completed sets that are no longer listed are
  // appended, so recorded work never disappears from its day.
  function dayExercises(workout, entry, { past = false, lookup = () => null } = {}) {
    const snap = entry?.plan;
    let name = workout.name, base = workout.exercises, { focus, warmup, blocks } = workout;
    if (past && snap && snap.id === workout.id && Array.isArray(snap.exercises)) {
      const list = snap.exercises.map((e, i) => normalizeExercise(e, i)).filter(Boolean);
      if (list.length) {
        base = list; name = cleanText(snap.name, PLAN_LIMITS.workoutName) || name;
        focus = cleanText(snap.focus, PLAN_LIMITS.focus) || focus;
        warmup = cleanText(snap.warmup, 120) || undefined;
        blocks = Array.isArray(snap.blocks) ? snap.blocks : undefined;
      }
    }
    const exercises = applySwaps(base, entry?.swaps, lookup);
    const shown = new Set(exercises.map(e => e[0]));
    for (const [id, sets] of Object.entries(entry?.sets || {})) {
      if (shown.has(id) || !EXERCISE_ID.test(id) || !Array.isArray(sets) || !sets.some(s => s?.done)) continue;
      const info = lookup(id), rest = Number(info?.rest);
      exercises.push([id, cleanText(info?.name, PLAN_LIMITS.name) || id,
        Math.min(PLAN_LIMITS.maxSets, Math.max(1, sets.length)), normalizeReps(info?.reps) || '8–12',
        Number.isInteger(rest) && rest >= PLAN_LIMITS.minRest && rest <= PLAN_LIMITS.maxRest ? rest : defaultRest(exercises.length), id]);
      shown.add(id);
    }
    return { name, focus, warmup, blocks, exercises };
  }

  // Minutes between the first logged set and finishing; null when unknown or implausible
  // (logged after the fact, or left open for hours).
  const MAX_WORKOUT_MINUTES = 300;
  function workoutMinutes(entry) {
    const start = Date.parse(entry?.startedAt), end = Date.parse(entry?.completedAt);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const minutes = Math.round((end - start) / 60000);
    return minutes >= 1 && minutes <= MAX_WORKOUT_MINUTES ? minutes : null;
  }
  function formatDuration(minutes) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')} min` : ''}` : `${m} min`;
  }

  // ---- Editable menu (diet tab) ----
  const MENU_LIMITS = { maxMeals: 8, name: 30, time: 12, foods: 280, kcal: 3000, p: 300, c: 500, f: 300 };
  const MEAL_ICONS = ['utensils', 'sun', 'bolt', 'moon'];
  const MEAL_ID = /^[a-z0-9-]{1,40}$/;

  function mealNumber(value, max, decimals) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    const factor = 10 ** decimals;
    return Math.min(max, Math.round(n * factor) / factor);
  }

  // Meal: { id, name, time, icon, kcal, p, c, f, foods }. Returns null without a usable id or name.
  function normalizeMeal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id ?? '');
    const name = cleanText(raw.name, MENU_LIMITS.name);
    if (!MEAL_ID.test(id) || !name) return null;
    return {
      id, name,
      time: cleanText(raw.time, MENU_LIMITS.time),
      icon: MEAL_ICONS.includes(raw.icon) ? raw.icon : 'utensils',
      kcal: mealNumber(raw.kcal, MENU_LIMITS.kcal, 0),
      p: mealNumber(raw.p, MENU_LIMITS.p, 1),
      c: mealNumber(raw.c, MENU_LIMITS.c, 1),
      f: mealNumber(raw.f, MENU_LIMITS.f, 1),
      foods: cleanText(raw.foods, MENU_LIMITS.foods)
    };
  }

  // The saved menu, or the default one when nothing usable was saved.
  function normalizeMenu(menu, defaults) {
    const seen = new Set();
    const meals = (Array.isArray(menu) ? menu : [])
      .map(normalizeMeal)
      .filter(meal => meal && !seen.has(meal.id) && seen.add(meal.id))
      .slice(0, MENU_LIMITS.maxMeals);
    return meals.length ? meals : defaults.map(normalizeMeal).filter(Boolean);
  }

  function isCustomMenu(menu, defaults) {
    return JSON.stringify(normalizeMenu(menu, defaults)) !== JSON.stringify(normalizeMenu(null, defaults));
  }

  // What a day keeps when a meal is marked: its name and values at that moment,
  // so later menu edits do not rewrite past totals.
  function mealSnapshot(meal) {
    return { name: meal.name, kcal: meal.kcal, p: meal.p, c: meal.c, f: meal.f };
  }

  // Meals marked on a day as [{ id, name, kcal, p, c, f }]. Older data stored `true`:
  // those take the values of the current menu, then of the default menu.
  function checkedMeals(day, menu, defaults) {
    const out = [];
    for (const [id, value] of Object.entries(day && typeof day === 'object' ? day : {})) {
      if (!value) continue;
      if (typeof value === 'object') {
        const meal = normalizeMeal({ id, name: value.name || id, kcal: value.kcal, p: value.p, c: value.c, f: value.f });
        if (meal) out.push({ id, name: meal.name, kcal: meal.kcal, p: meal.p, c: meal.c, f: meal.f });
        continue;
      }
      const meal = menu.find(m => m.id === id) || defaults.find(m => m.id === id);
      if (meal) out.push({ id, ...mealSnapshot(meal) });
    }
    return out;
  }

  // Before the menu changes: days that still store `true` get the values they show now.
  function freezeMeals(mealsByDay, menu, defaults) {
    const out = {};
    for (const [date, day] of Object.entries(mealsByDay && typeof mealsByDay === 'object' ? mealsByDay : {})) {
      if (!day || typeof day !== 'object') { out[date] = day; continue; }
      const frozen = { ...day };
      for (const meal of checkedMeals(day, menu, defaults)) if (frozen[meal.id] === true) frozen[meal.id] = mealSnapshot(meal);
      out[date] = frozen;
    }
    return out;
  }

  function customMealId(taken) {
    let n = 1;
    while (taken.has(`refeicao-${n}`)) n++;
    return `refeicao-${n}`;
  }

  return {
    snapshotWorkout, exerciseBlocks, nextInBlock,
    dayExercises,
    workoutMinutes,
    formatDuration,
    MAX_WORKOUT_MINUTES,
    applySwaps,
    MENU_LIMITS, MEAL_ICONS, normalizeMeal, normalizeMenu, isCustomMenu, mealSnapshot, checkedMeals, freezeMeals, customMealId,
    PLAN_LIMITS, normalizeReps, normalizeExercise, normalizePlan, isCustomPlan, moveItem, customExerciseId, defaultRest,
    CURRENT_VERSION, BACKUP_INTERVAL_DAYS,
    parseRange, cleanSet, exerciseHistory, historyByExercise, previousSession, setScore, bestSet,
    suggestion, isPersonalRecord, countPersonalRecords, strengthSeries,
    formatKg, formatSets, backupStatus, migrate
  };
});
