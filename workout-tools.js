/* Rest timer and screen wake lock. They live outside #app, so re-renders never reset them. */
(() => {
  'use strict';
  const RING = 2 * Math.PI * 20;
  let timer = null;      // { end, total, label, tick }
  let host = null;
  let wakeLock = null;
  let wantWake = false;
  let audio = null;
  // The running timer is saved, so closing or reloading the app resumes the countdown.
  const STORE = 'projeto85_rest';
  const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;

  function save() {
    try {
      if (timer) localStorage.setItem(STORE, JSON.stringify({ end: timer.end, total: timer.total, label: timer.label }));
      else localStorage.removeItem(STORE);
    } catch (_) {}
  }

  function fmt(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function ensureHost() {
    if (host) return host;
    host = document.createElement('div');
    host.id = 'rest-timer';
    host.className = 'rest-timer';
    host.setAttribute('role', 'timer');
    host.setAttribute('aria-live', 'off');
    host.hidden = true;
    host.innerHTML = `
      <svg class="rest-ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="20" class="rest-ring-track"/>
        <circle cx="24" cy="24" r="20" class="rest-ring-fill" stroke-dasharray="${RING}" stroke-dashoffset="0"/>
      </svg>
      <div class="rest-copy"><span class="rest-label">Descanso</span><b class="rest-time num">0:00</b></div>
      <div class="rest-actions">
        <button type="button" class="rest-btn" data-rest-add="-15" aria-label="Menos 15 segundos">−15</button>
        <button type="button" class="rest-btn" data-rest-add="15" aria-label="Mais 15 segundos">+15</button>
        <button type="button" class="rest-btn rest-notify" data-rest-notify="1" aria-label="Avisar com notificação quando o descanso acabar" title="Avisar com notificação" hidden>🔔</button>
        <button type="button" class="rest-btn rest-skip" data-rest-skip="1" aria-label="Encerrar descanso">Pular</button>
      </div>`;
    document.body.append(host);
    host.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || !timer) return;
      if (button.dataset.restAdd) {
        const delta = Number(button.dataset.restAdd) * 1000;
        timer.end = Math.max(Date.now() + 1000, timer.end + delta);
        timer.total = Math.max(timer.total + delta, timer.end - Date.now());
        paint();
        save();
      } else if (button.dataset.restNotify) {
        Notification.requestPermission().finally(paint);
      } else if (button.dataset.restSkip) stop();
    });
    return host;
  }

  function paint() {
    if (!timer || !host) return;
    const left = (timer.end - Date.now()) / 1000;
    host.querySelector('.rest-time').textContent = fmt(left);
    host.querySelector('.rest-label').textContent = timer.label;
    host.querySelector('.rest-ring-fill').setAttribute('stroke-dashoffset',
      String(RING * (1 - Math.max(0, left) / (timer.total / 1000))));
    host.classList.toggle('ending', left <= 10);
    host.querySelector('.rest-notify').hidden = !canNotify() || Notification.permission !== 'default';
  }

  // Short double beep through Web Audio; silently skipped when audio is unavailable.
  function beep() {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22].forEach(offset => {
        const osc = audio.createOscillator(), gain = audio.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, audio.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + offset + 0.18);
        osc.connect(gain).connect(audio.destination);
        osc.start(audio.currentTime + offset);
        osc.stop(audio.currentTime + offset + 0.2);
      });
    } catch (_) {}
  }

  // With the app in the background the beep is not heard: show a system notification instead.
  function notify(label) {
    if (!canNotify() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    navigator.serviceWorker.ready.then(reg => reg.showNotification('Descanso encerrado', {
      body: `${label.replace(/^Descanso · /, '')}: hora da próxima série.`,
      tag: 'rest-timer', renotify: true, icon: 'icon-192-v2.png', badge: 'icon-192-v2.png', vibrate: [220, 120, 220]
    })).catch(() => {});
  }

  function finish() {
    const label = timer?.label || 'Descanso';
    notify(label);
    stop();
    navigator.vibrate?.([220, 120, 220]);
    beep();
    window.dispatchEvent(new CustomEvent('rest-timer-done'));
  }

  function start(seconds, label = 'Descanso', end = Date.now() + seconds * 1000) {
    ensureHost();
    // Unlock audio during the user's tap, so the end beep can play later.
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch (_) {}
    clearInterval(timer?.tick);
    timer = { end, total: seconds * 1000, label };
    save();
    timer.tick = setInterval(() => {
      if (!timer) return;
      if (Date.now() >= timer.end) finish(); else paint();
    }, 250);
    const wasHidden = host.hidden;
    host.hidden = false;
    document.body.classList.add('has-rest-timer');
    paint();
    if (wasHidden) window.GymMotion?.allowed() && host.animate([
      { opacity: 0, transform: 'translate(-50%, 16px) scale(.96)' },
      { opacity: 1, transform: 'translate(-50%, 0) scale(1)' }
    ], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer.tick);
    timer = null;
    save();
    if (!host) return;
    const hide = () => { if (!timer) { host.hidden = true; document.body.classList.remove('has-rest-timer'); } };
    const effect = window.GymMotion?.allowed() && host.animate([
      { opacity: 1, transform: 'translate(-50%, 0)' },
      { opacity: 0, transform: 'translate(-50%, 12px)' }
    ], { duration: 200, easing: 'ease-in' });
    if (effect) effect.finished.then(hide, hide); else hide();
  }

  // Keep the screen on while a workout is open; the browser drops the lock when hidden.
  async function acquire() {
    if (!wantWake || wakeLock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
      if (!wantWake) release();
    } catch (_) { wakeLock = null; }
  }

  function release() {
    const lock = wakeLock;
    wakeLock = null;
    lock?.release().catch(() => {});
  }

  function keepAwake(active) {
    wantWake = !!active;
    if (wantWake) acquire(); else release();
  }

  // Resume a countdown saved before the app was closed; one that ended meanwhile is dropped.
  function resume() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (_) {}
    const total = Number(saved?.total), end = Number(saved?.end);
    if (!(total > 0) || !(end > Date.now()) || end - Date.now() > total + 60000) { try { localStorage.removeItem(STORE); } catch (_) {} return; }
    start(total / 1000, String(saved.label || 'Descanso').slice(0, 80), end);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resume); else resume();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { acquire(); paint(); }
  });

  window.WorkoutTools = {
    startRest: start, stopRest: stop, keepAwake,
    get resting() { return !!timer; },
    get awake() { return !!wakeLock; }
  };
})();
