/* Guided interval session (runs and timed circuits): full-screen countdown that moves through
   the steps on its own. It lives outside #app, so re-renders never reset it, and works from the
   clock: a paused tab or a reload catches up instead of losing time.
   Events on window: 'interval-step' (a step was completed) and 'interval-done' (all of them were). */
(() => {
  'use strict';
  const RING = 2 * Math.PI * 108;
  const STORE = 'projeto85_interval';
  const KEEP_AFTER_END = 10 * 60000;   // a session that ended longer ago than this is dropped on reload
  const LEAD = 3;                      // short beeps in the last seconds of a step
  const CONFIRM_MS = 3500;
  const { totalSeconds, locate } = window.GymPrograms;
  let session = null;    // { kind, date, title, steps, startedAt, pausedAt, index, skipped }
  let host = null, tick = 0, lastBeep = null, confirmUntil = 0, returnFocus = null;

  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fmt = seconds => {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const elapsed = () => ((session.pausedAt ?? Date.now()) - session.startedAt) / 1000;

  function save() {
    try {
      if (session) localStorage.setItem(STORE, JSON.stringify(session));
      else localStorage.removeItem(STORE);
    } catch (_) {}
  }

  function ensureHost() {
    if (host) return host;
    host = document.createElement('section');
    host.id = 'interval-screen';
    host.className = 'interval-screen';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-labelledby', 'interval-title');
    host.hidden = true;
    host.innerHTML = `
      <div class="interval-box">
        <header><span class="interval-title" id="interval-title"></span><span class="interval-count num"></span></header>
        <div class="interval-dial">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="108" class="rest-ring-track"/>
            <circle cx="120" cy="120" r="108" class="rest-ring-fill" stroke-dasharray="${RING}" stroke-dashoffset="0"/>
          </svg>
          <div class="interval-now"><b class="interval-time num" role="timer">0:00</b><span class="interval-zone"></span></div>
        </div>
        <h2 class="interval-label" aria-live="assertive"></h2>
        <p class="interval-detail"></p>
        <img class="interval-image" alt="" width="120" height="120" hidden/>
        <p class="interval-next"></p>
        <div class="interval-total"><div class="progressbar"><div></div></div><span class="num"></span></div>
        <div class="interval-actions">
          <button type="button" class="btn" data-interval="pause">Pausar</button>
          <button type="button" class="btn btn-ghost" data-interval="skip">Pular etapa</button>
          <button type="button" class="btn btn-ghost" data-interval="end">Encerrar</button>
        </div>
        <button type="button" class="text-btn interval-notify" data-interval="notify" hidden>Avisar com notificação ao trocar de etapa</button>
        <p class="interval-hint">Deixe a tela ligada: com o celular bloqueado, os avisos podem atrasar ou não tocar.</p>
      </div>`;
    document.body.append(host);
    host.addEventListener('click', event => {
      const action = event.target.closest('button')?.dataset.interval;
      if (!action || !session) return;
      if (action === 'pause') togglePause();
      else if (action === 'skip') skip();
      else if (action === 'notify') Notification.requestPermission().finally(paint);
      else if (action === 'end') {
        if (Date.now() < confirmUntil) close();
        else { confirmUntil = Date.now() + CONFIRM_MS; paint(); }
      }
    });
    return host;
  }

  function paintStep() {
    const { steps, index } = session, step = steps[index], next = steps[index + 1];
    const set = (selector, text) => { host.querySelector(selector).textContent = text; };
    set('.interval-title', session.title);
    set('.interval-count', `${index + 1}/${steps.length}`);
    set('.interval-label', step.label);
    set('.interval-detail', step.detail || '');
    set('.interval-zone', step.zone ? `Zona ${step.zone}` : '');
    host.querySelector('.interval-next').innerHTML = next ? `A seguir: <b>${escape(next.label)}</b> · ${fmt(next.seconds)}` : 'Última etapa';
    host.dataset.zone = step.zone || (step.rest ? 'rest' : 'work');
    const image = host.querySelector('.interval-image');
    // During a rest, show what comes next.
    const src = step.image || (step.rest ? next?.image : '');
    image.hidden = !src;
    host.classList.toggle('has-image', session.steps.some(item => item.image));
    if (src && image.getAttribute('src') !== src) image.src = src;
    image.onerror = () => { image.hidden = true; };
  }

  function paint() {
    if (!session || !host) return;
    const now = elapsed(), step = session.steps[session.index], { left } = locate(session.steps, now), total = totalSeconds(session.steps);
    host.querySelector('.interval-time').textContent = fmt(left);
    host.querySelector('.rest-ring-fill').setAttribute('stroke-dashoffset', String(RING * (1 - left / step.seconds)));
    host.querySelector('.interval-total .progressbar div').style.width = `${Math.min(100, now / total * 100)}%`;
    host.querySelector('.interval-total > span').textContent = `Faltam ${fmt(total - now)}`;
    host.querySelector('[data-interval="pause"]').textContent = session.pausedAt ? 'Continuar' : 'Pausar';
    host.querySelector('[data-interval="end"]').textContent = Date.now() < confirmUntil ? 'Toque de novo para sair' : 'Encerrar';
    host.querySelector('.interval-notify').hidden = !WorkoutTools.canNotify || Notification.permission !== 'default';
    host.classList.toggle('paused', !!session.pausedAt);
  }

  // Move to where the clock says we are, reporting every step completed on the way.
  function advance() {
    if (!session) return;
    const { index, left } = locate(session.steps, elapsed());
    if (index > session.index) {
      const from = session.index;
      session.index = index;
      const done = index >= session.steps.length;
      save();
      for (let i = from; i < index; i++) emit('interval-step', { step: session.steps[i] });
      if (!session) return;
      if (done) { finish(); return; }
      announce();
    } else if (!session.pausedAt && left <= LEAD && Math.ceil(left) !== lastBeep) {
      lastBeep = Math.ceil(left);
      WorkoutTools.beep([[0, 660, 0.09]]);
    }
    paint();
  }

  function announce() {
    const step = session.steps[session.index];
    lastBeep = null;
    paintStep();
    navigator.vibrate?.(step.rest || step.zone === 1 ? [350] : [200, 100, 200]);
    WorkoutTools.beep(step.rest || step.zone === 1 ? [[0, 520, 0.4]] : [[0, 880, 0.18], [0.22, 880, 0.18]]);
    WorkoutTools.notify(step.label, `${step.detail ? step.detail + ' · ' : ''}${fmt(step.seconds)}`, 'interval');
  }

  function emit(name, detail) {
    const { kind, date, title } = session;
    window.dispatchEvent(new CustomEvent(name, { detail: { kind, date, title, ...detail } }));
  }

  function finish() {
    const seconds = Math.max(0, totalSeconds(session.steps) - session.skipped);
    navigator.vibrate?.([220, 120, 220, 120, 400]);
    WorkoutTools.beep([[0, 660, 0.18], [0.2, 880, 0.18], [0.4, 1100, 0.3]]);
    WorkoutTools.notify('Sessão concluída', session.title, 'interval');
    emit('interval-done', { seconds: Math.round(seconds) });
    close();
  }

  function togglePause() {
    if (session.pausedAt) { session.startedAt += Date.now() - session.pausedAt; session.pausedAt = null; WorkoutTools.unlockAudio(); }
    else session.pausedAt = Date.now();
    confirmUntil = 0;
    save();
    paint();
  }

  // Jump to the next step without reporting the current one as completed.
  function skip() {
    const { left } = locate(session.steps, elapsed());
    session.startedAt -= left * 1000;
    session.skipped += left;
    session.index++;
    confirmUntil = 0;
    WorkoutTools.unlockAudio();
    if (session.index >= session.steps.length) { finish(); return; }
    save();
    announce();
    paint();
  }

  function open() {
    ensureHost();
    returnFocus = document.activeElement;
    host.hidden = false;
    document.body.classList.add('has-interval');
    document.getElementById('app').inert = true;
    WorkoutTools.keepAwake(true, 'interval');
    clearInterval(tick);
    tick = setInterval(advance, 250);
    paintStep();
    paint();
    host.querySelector('[data-interval="pause"]').focus({ preventScroll: true });
  }

  function close() {
    clearInterval(tick);
    session = null;
    confirmUntil = 0;
    save();
    WorkoutTools.keepAwake(false, 'interval');
    document.getElementById('app').inert = false;
    document.body.classList.remove('has-interval');
    if (host) host.hidden = true;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  function start({ kind, date, title, steps }) {
    WorkoutTools.stopRest();
    WorkoutTools.unlockAudio();
    session = { kind, date, title, steps, startedAt: Date.now(), pausedAt: null, index: 0, skipped: 0 };
    lastBeep = null;
    save();
    open();
  }

  function validStep(step) {
    return step && typeof step.label === 'string' && Number(step.seconds) > 0;
  }

  // Continue a session saved before the app was closed or reloaded.
  function resume() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (_) {}
    if (!saved) return;
    const valid = Array.isArray(saved.steps) && saved.steps.length && saved.steps.every(validStep) &&
      Number.isInteger(saved.index) && saved.index >= 0 && saved.index < saved.steps.length &&
      Number(saved.startedAt) > 0 && saved.startedAt <= Date.now() && typeof saved.date === 'string';
    const late = valid && !saved.pausedAt && Date.now() - saved.startedAt - totalSeconds(saved.steps) * 1000 > KEEP_AFTER_END;
    if (!valid || late) { save(); return; }
    session = { ...saved, title: String(saved.title || ''), pausedAt: Number(saved.pausedAt) || null, skipped: Number(saved.skipped) || 0 };
    open();
    advance();
  }
  // Runs after app.js, which listens to the events above.
  document.addEventListener('DOMContentLoaded', resume);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') advance(); });

  window.GymInterval = { start, get active() { return !!session; } };
})();
