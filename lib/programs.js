/* Ready-made training programs, plus the interval plans (runs and timed circuits) they use.
   A program fills the app's five weekday slots; slot ids are the default plan's, because
   history, makeup sessions and the leg-day swap rely on them. No DOM, no storage. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymPrograms = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  // Heart-rate zones in % of the maximum heart rate.
  const ZONES = {
    1: { min: 50, max: 59, name: 'Muito leve' },
    2: { min: 60, max: 69, name: 'Leve' },
    3: { min: 70, max: 79, name: 'Moderado' },
    4: { min: 80, max: 89, name: 'Forte' },
    5: { min: 90, max: 95, name: 'Máximo' }
  };
  const HR_LIMITS = { min: 120, max: 230 };

  // Exercise tuple: [id, name, sets, reps, rest]. In a block, the exercises are done back to
  // back and only the last one's rest counts, after each lap (or every `every` laps).
  const HYBRID = {
    id: 'hibrido',
    name: 'Atleta Híbrido',
    eyebrow: 'ATLETA HÍBRIDO · FORÇA + CORRIDA',
    summary: '5 treinos de força e circuito, de segunda a sexta, e 3 corridas intervaladas: terça, quinta e sábado.',
    workouts: [
      { id: 'upperA', short: 'Treino A', name: 'Treino A', focus: 'Peito, ombros e tríceps', warmup: 'Aquecimento de superiores antes da primeira série.',
        blocks: [
          { type: 'biset', ids: ['flexao', 'elevacao-lateral'] },
          { type: 'biset', ids: ['supino-reto', 'elevacao-frontal'] },
          { type: 'biset', ids: ['supino-inclinado', 'flexao-militar'] },
          { type: 'biset', ids: ['crossover-alto', 'triceps-coice'] }
        ],
        exercises: [
          ['flexao', 'Flexão no solo', 3, '15', 60], ['elevacao-lateral', 'Elevação lateral', 3, '15', 60],
          ['supino-reto', 'Supino reto', 3, '15', 60], ['elevacao-frontal', 'Elevação frontal', 3, '15', 60],
          ['supino-inclinado', 'Supino inclinado com halteres', 3, '15', 60], ['flexao-militar', 'Flexão militar', 3, '15', 60],
          ['crossover-alto', 'Voador na polia alta', 3, '15', 60], ['triceps-coice', 'Tríceps coice com halteres', 3, '15', 60]
        ] },
      { id: 'lowerA', short: 'Treino B', name: 'Treino B', focus: 'Inferiores', warmup: 'Mobilidade e, em seguida, o agachamento com peso do corpo.',
        blocks: [{ type: 'biset', ids: ['abducao-maquina', 'panturrilha-pe'] }],
        exercises: [
          ['agachamento-peso-corporal', 'Agachamento com peso do corpo', 3, '15', 60], ['extensora', 'Cadeira extensora', 3, '15', 60],
          ['leg-press', 'Leg press 45°', 3, '15', 60], ['mesa-flexora', 'Mesa flexora', 3, '15', 60], ['hack', 'Agachamento hack', 3, '15', 60],
          ['abducao-maquina', 'Cadeira abdutora', 3, '15', 60], ['panturrilha-pe', 'Panturrilha em pé', 3, '15', 60]
        ] },
      { id: 'push', short: 'Treino C', name: 'Treino C', focus: 'Costas e bíceps', warmup: 'Aquecimento de superiores antes da primeira série.',
        blocks: [
          // One set = 6 heavy reps followed by 12 light ones, logged separately because the loads differ.
          { type: 'dropset', ids: ['remada-cavalinho', 'remada-cavalinho-leve'] },
          { type: 'biset', ids: ['puxada-frontal', 'remada-halteres'] },
          { type: 'biset', ids: ['crucifixo-inverso-halteres', 'remada-baixa'] }
        ],
        exercises: [
          ['remada-cavalinho', 'Remada cavalinho pesada', 3, '6', 60], ['remada-cavalinho-leve', 'Remada cavalinho leve', 3, '12', 60],
          ['puxada-frontal', 'Puxada alta', 3, '15', 60], ['remada-halteres', 'Remada com halteres', 3, '15', 60],
          ['crucifixo-inverso-halteres', 'Crucifixo invertido com halteres', 3, '15', 60], ['remada-baixa', 'Remada baixa', 3, '15', 60],
          ['rosca-martelo', 'Bíceps martelo', 3, '15', 60]
        ] },
      { id: 'pull', short: 'Treino D', name: 'Treino D', focus: 'HIIT abdominal',
        // Two rounds, each with the sequence done twice: four laps, resting after laps 2 and 4.
        blocks: [{ type: 'circuit', ids: ['hiit-crunch', 'hiit-elevacao-pernas', 'hiit-remador', 'prancha'], every: 2, seconds: 20 }],
        exercises: [
          ['hiit-crunch', 'Crunch', 4, '20', 60], ['hiit-elevacao-pernas', 'Elevação de pernas, joelhos flexionados', 4, '20', 60],
          ['hiit-remador', 'Abdominal remador', 4, '20', 60], ['prancha', 'Prancha', 4, '20', 60]
        ] },
      { id: 'lowerB', short: 'Treino E', name: 'Treino E', focus: 'Circuito funcional',
        blocks: [{ type: 'circuit', ids: ['agachamento-salto', 'remada-trx', 'recuo-alternado', 'flexao', 'superman'] }],
        exercises: [
          ['agachamento-salto', 'Agachamento com salto', 5, '15', 60], ['remada-trx', 'Remada no TRX', 5, '15', 60],
          ['recuo-alternado', 'Recuo alternado', 5, '15', 60], ['flexao', 'Flexão no solo', 5, '15', 60], ['superman', 'Superman', 5, '15', 60]
        ] }
    ],
    // Slots offering the app's "pular leg day" swap: only the leg workout, not the circuit.
    legDays: ['lowerA'],
    // Keyed by weekday (0 = Sunday).
    runs: {
      2: { id: 'hibrido-ter', goal: '3 km', level: 'iniciante', warmup: 300, cooldown: 300, repeats: 7, fast: { zone: 3, seconds: 30 }, easy: { zone: 1, seconds: 90 } },
      4: { id: 'hibrido-qui', goal: '3 km', level: 'iniciante', warmup: 300, cooldown: 300, repeats: 7, fast: { zone: 3, seconds: 45 }, easy: { zone: 1, seconds: 90 } },
      6: { id: 'hibrido-sab', goal: '3 km', level: 'iniciante', warmup: 300, cooldown: 300, repeats: 7, fast: { zone: 3, seconds: 60 }, easy: { zone: 1, seconds: 60 } }
    }
  };

  const PROGRAMS = { hibrido: HYBRID };

  function get(id) {
    return typeof id === 'string' && Object.hasOwn(PROGRAMS, id) ? PROGRAMS[id] : null;
  }

  function runFor(programId, weekday) {
    return get(programId)?.runs?.[weekday] || null;
  }

  // Steps of the interval timer: { label, seconds, zone?, rest?, mark? }.
  function runSteps(run) {
    const steps = [{ label: 'Aquecimento', seconds: run.warmup, zone: 1 }];
    for (let i = 1; i <= run.repeats; i++) {
      steps.push({ label: `Forte ${i} de ${run.repeats}`, seconds: run.fast.seconds, zone: run.fast.zone });
      steps.push({ label: `Recuperação ${i} de ${run.repeats}`, seconds: run.easy.seconds, zone: run.easy.zone });
    }
    steps.push({ label: 'Desaquecimento', seconds: run.cooldown, zone: 1 });
    return steps;
  }

  // Timed circuit: members are the day's exercises [id, name, sets, reps, rest], in order.
  // Each work step carries the set it completes in `mark`.
  function circuitSteps(members, { seconds, every = 1, prepare = 10 } = {}) {
    const laps = Math.max(0, ...members.map(member => member[2]));
    const rest = members.at(-1)?.[4] || 0;
    const steps = [{ label: 'Prepare-se', seconds: prepare, rest: true }];
    for (let lap = 0; lap < laps; lap++) {
      for (const [id, name, sets] of members) if (lap < sets) steps.push({ label: name, seconds, mark: { id, index: lap }, lap: lap + 1 });
      if (rest && (lap + 1) % every === 0 && lap + 1 < laps) steps.push({ label: 'Descanso', seconds: rest, rest: true });
    }
    return steps;
  }

  function totalSeconds(steps) {
    return steps.reduce((sum, step) => sum + step.seconds, 0);
  }

  // Where an interval session is after `elapsed` seconds. index === steps.length means it ended.
  function locate(steps, elapsed) {
    let start = 0;
    for (let index = 0; index < steps.length; index++) {
      const end = start + steps[index].seconds;
      if (elapsed < end) return { index, start, left: end - elapsed };
      start = end;
    }
    return { index: steps.length, start, left: 0 };
  }

  // The maximum heart rate typed by the user, or the 220 − age estimate.
  function maxHeartRate(profile) {
    const typed = Number(profile?.hrMax);
    if (Number.isFinite(typed) && typed >= HR_LIMITS.min && typed <= HR_LIMITS.max) return Math.round(typed);
    const age = Number(profile?.age);
    return 220 - (Number.isFinite(age) && age >= 10 && age <= 90 ? Math.round(age) : 30);
  }

  function zoneBpm(zone, hrMax) {
    const { min, max } = ZONES[zone];
    return { min: Math.round(hrMax * min / 100), max: Math.round(hrMax * max / 100) };
  }

  return { ZONES, HR_LIMITS, PROGRAMS, get, runFor, runSteps, circuitSteps, totalSeconds, locate, maxHeartRate, zoneBpm };
});
