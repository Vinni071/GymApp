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
    let count = 0;
    for (const id of exerciseIds) {
      let record = -Infinity;
      exerciseHistory(workouts, id).forEach((session, index) => {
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

  function formatKg(kg) {
    return Number(kg).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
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
    for (const key of ['workouts', 'meals', 'extras', 'habits']) {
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

  return {
    CURRENT_VERSION, BACKUP_INTERVAL_DAYS,
    parseRange, cleanSet, exerciseHistory, previousSession, setScore, bestSet,
    suggestion, isPersonalRecord, countPersonalRecords, strengthSeries,
    formatKg, formatSets, backupStatus, migrate
  };
});
