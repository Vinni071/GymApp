/* Hydration routine and level titles. No DOM, no storage. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymHabits = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const WATER = { goal: 2000, minGoal: 500, maxGoal: 6000, maxDay: 10000 };
  const INTERVALS = [60, 90, 120, 180, 240];          // minutes between reminders of the routine
  const DEFAULT_ROUTINE = { start: '07:00', end: '22:00', every: 120 };

  // "07:30" → 450; null when it is not a time of day.
  function minutes(time) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time ?? ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }
  const clock = total => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

  function waterGoal(value) {
    const goal = Math.round(Number(value));
    return goal >= WATER.minGoal && goal <= WATER.maxGoal ? goal : WATER.goal;
  }

  // The routine must fit in one day and have at least two times, since water is counted per day.
  function validRoutine(routine) {
    const start = minutes(routine?.start), end = minutes(routine?.end), every = Number(routine?.every);
    return start !== null && end !== null && INTERVALS.includes(every) && end - start >= every;
  }
  function normalizeRoutine(routine) {
    return validRoutine(routine) ? { start: routine.start, end: routine.end, every: Number(routine.every) } : { ...DEFAULT_ROUTINE };
  }

  // The day's goal spread over the routine: [{ time, at, target }], target being the total
  // to have drunk by then. The last one is exactly the goal.
  function waterSlots(goal, routine) {
    const { start, end, every } = normalizeRoutine(routine), first = minutes(start);
    const count = Math.floor((minutes(end) - first) / every) + 1;
    const step = goal / count >= 100 ? 50 : 10;
    return Array.from({ length: count }, (_, i) => ({
      time: clock(first + i * every), at: first + i * every,
      target: i === count - 1 ? goal : Math.round(goal * (i + 1) / count / step) * step
    }));
  }

  // now: minutes since midnight for today, Infinity for past days, -1 for future ones.
  // late: how much is missing for the times already gone by.
  function waterStatus(slots, water, now) {
    const list = slots.map(slot => ({ ...slot, state: water >= slot.target ? 'done' : slot.at <= now ? 'late' : 'next' }));
    const due = slots.filter(slot => slot.at <= now).at(-1);
    return { slots: list, late: Math.max(0, (due?.target || 0) - water), next: list.find(slot => slot.state === 'next') || null };
  }

  // ---- Levels ----
  const XP_PER_LEVEL = 250;
  // One title for the start and a new one every 5 levels; the last one stays.
  const TITLES = [
    [1, 'Frango de Primeira Viagem'], [5, 'Caçador de Halteres Perdidos'], [10, 'Fiscal do Rack'],
    [15, 'Sommelier de Whey'], [20, 'Terror do Leg Day'], [25, 'CEO do Supino'],
    [30, 'Monge da Marmita'], [35, 'Trator de Regata'], [40, 'Lenda do Vestiário'],
    [45, 'Dono da Anilha de 20'], [50, 'Monstro Sagrado da Jaula'], [55, 'Patrimônio da Academia'],
    [60, 'Exterminador de Desculpas'], [65, 'Barão da Batata-Doce'], [70, 'Dobrador de Barras'],
    [75, 'Gerente da Gravidade'], [80, 'Mago do Agachamento'], [85, 'Titã do Treino das Cinco'],
    [90, 'Colecionador de Recordes'], [95, 'Quase uma Divindade'], [100, 'Divindade do Pré-Treino']
  ].map(([level, name]) => ({ level, name }));

  const levelOf = xp => Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1;
  const titleFor = level => TITLES.filter(title => title.level <= level).at(-1) || TITLES[0];
  const nextTitle = level => TITLES.find(title => title.level > level) || null;

  return { WATER, INTERVALS, DEFAULT_ROUTINE, minutes, waterGoal, validRoutine, normalizeRoutine, waterSlots, waterStatus, XP_PER_LEVEL, TITLES, levelOf, titleFor, nextTitle };
});
