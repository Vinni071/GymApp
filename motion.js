/* Small, optional UI effects. Workout records never depend on animation timing. */
(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.22, 1, .36, 1)';
  const spring = 'cubic-bezier(.34, 1.56, .64, 1)';
  const accent = '237, 139, 32';
  let lastKey = null;
  let lastScreen = null;

  function allowed() {
    return !preference.matches && typeof Element.prototype.animate === 'function';
  }

  function play(element, frames, options = {}) {
    if (!element || !allowed()) return null;
    const effect = element.animate(frames, { duration: 320, easing, ...options });
    // Detached nodes and rapid navigation can cancel an effect; that is harmless.
    effect.finished.catch(() => {});
    return effect;
  }

  function key(ui) {
    return [ui.screen, ui.screen === 'workouts' ? ui.workoutDate :
      ui.screen === 'food' ? ui.foodDate : ui.screen === 'home' ? ui.homeDay : ui.screen === 'plan' ? ui.planDay : ''].join(':');
  }

  // Remember where the active navigation item was, so the highlight can glide to the new one.
  function navRects() {
    return Array.from(document.querySelectorAll('.side-nav'), nav => {
      const active = nav.querySelector('[aria-current="page"]');
      return active ? active.getBoundingClientRect() : null;
    });
  }

  function capture(ui) {
    const nextKey = key(ui);
    return {
      key: nextKey,
      entering: lastKey !== nextKey,
      pageChanged: lastScreen !== ui.screen,
      firstPaint: lastScreen === null,
      screen: ui.screen,
      nav: lastScreen !== ui.screen ? navRects() : [],
      bars: lastKey === nextKey ? Array.from(document.querySelectorAll(
        '.screen-content .progressbar > div, .screen-content .macro .bar > div'
      ), bar => bar.style.width || '0%') : []
    };
  }

  function glideNav(previous) {
    // The mobile bar has its own liquid lens (liquid-nav.js).
    document.querySelectorAll('.side-nav').forEach((nav, index) => {
      const from = previous[index];
      const active = nav.querySelector('[aria-current="page"]');
      if (!from || !active || !from.width) return;
      const navBox = nav.getBoundingClientRect();
      const to = active.getBoundingClientRect();
      const glide = document.createElement('span');
      glide.className = 'nav-glide';
      glide.setAttribute('aria-hidden', 'true');
      Object.assign(glide.style, {
        left: `${to.left - navBox.left - nav.clientLeft}px`,
        top: `${to.top - navBox.top - nav.clientTop}px`,
        width: `${to.width}px`,
        height: `${to.height}px`
      });
      nav.classList.add('is-gliding');
      nav.append(glide);
      const effect = play(glide, [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transform: 'translate(0, 0) scale(1, 1)' }
      ], { duration: 420, easing: spring });
      const done = () => { glide.remove(); nav.classList.remove('is-gliding'); };
      if (effect) effect.finished.catch(() => {}).then(done); else done();
    });
  }

  // Count numbers up from zero when a screen opens. Only the leading number of the
  // element's first text node changes, so units and nested markup stay intact.
  const numberPattern = /^(\s*[−+-]?\s*)(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/;
  function countUp(root) {
    root.querySelectorAll('.stat-value, .food-total, .nutrition-number, .journey-row strong, .daily-checks b')
      .forEach(element => {
        const node = Array.from(element.childNodes).find(child => child.nodeType === 3 && child.textContent.trim());
        const match = node && node.textContent.match(numberPattern);
        if (!match) return;
        const target = Number(match[2].replace(/\./g, '') + (match[3] ? '.' + match[3].slice(1) : ''));
        if (!Number.isFinite(target) || target === 0) return;
        const decimals = match[3] ? match[3].length - 1 : 0;
        const grouped = match[2].includes('.');
        const rest = node.textContent.slice(match[0].length);
        const format = value => match[1] + value.toLocaleString('pt-BR', {
          minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped
        }) + rest;
        const final = node.textContent;
        const duration = 760, start = performance.now();
        const step = now => {
          if (!node.isConnected) return;
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          node.textContent = t < 1 ? format(target * eased) : final;
          if (t < 1) requestAnimationFrame(step);
        };
        node.textContent = format(0);
        requestAnimationFrame(step);
      });
  }

  function drawChart(root) {
    if (!root || !allowed()) return;
    const charts = root.matches?.('.chart') ? [root] : root.querySelectorAll('.chart');
    charts.forEach(chart => {
      const line = chart.querySelector('polyline');
      if (line && typeof line.getTotalLength === 'function') {
        const length = line.getTotalLength();
        if (length > 0) play(line, [
          { strokeDasharray: `${length}`, strokeDashoffset: `${length}` },
          { strokeDasharray: `${length}`, strokeDashoffset: '0' }
        ], { duration: 1100, easing: 'cubic-bezier(.65, 0, .35, 1)' });
      }
      play(chart.querySelector('polygon'), [{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 300, fill: 'backwards' });
      chart.querySelectorAll('circle').forEach((dot, index, all) => {
        play(dot, [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1)' }], {
          duration: 360, delay: 250 + index / Math.max(1, all.length) * 800, easing: spring, fill: 'backwards'
        });
      });
    });
  }

  function rendered(state) {
    lastKey = state.key;
    lastScreen = state.screen;
    if (!allowed()) return;
    if (state.pageChanged && !state.firstPaint) glideNav(state.nav);
    const content = document.querySelector('.screen-content');
    if (state.entering && content) {
      if (state.pageChanged) play(content, [
          { opacity: 0, transform: 'translateY(14px)', filter: 'blur(3px)' },
          { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' }
        ], { duration: 420 });
      const cards = content.querySelectorAll(
        '.training-banner, .routine-card, .exercise, .meal-card, .stat-card, .achievement, .makeup-card, .mini-section, .daily-checks, .food-summary, .plan-row'
      );
      Array.from(cards).slice(0, 12).forEach((card, index) => {
        play(card, [
          { opacity: 0, transform: 'translateY(16px) scale(.985)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' }
        ], { duration: 460, delay: Math.min(index * 40, 280), fill: 'backwards' });
      });
      if (state.pageChanged) {
        play(content.querySelector('.training-banner > img'), [
          { transform: 'scale(1.12)' }, { transform: 'scale(1)' }
        ], { duration: 1600, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        countUp(content);
        drawChart(content);
      }
    }
    document.querySelectorAll('.screen-content .progressbar > div, .screen-content .macro .bar > div')
      .forEach((bar, index) => {
        const from = state.bars[index] || '0%', to = bar.style.width || '0%';
        if (from !== to) play(bar, [{ width: from }, { width: to }], { duration: 720, delay: state.entering ? 160 : 0, fill: 'backwards' });
      });
  }

  // Exercise cards grow open and fold shut instead of jumping.
  function details(element) {
    const userToggle = element.hasAttribute('data-motion-user-toggle');
    element.removeAttribute('data-motion-user-toggle');
    if (!element.open || !userToggle) return;
    const summary = element.querySelector('summary');
    const borders = element.offsetHeight - element.clientHeight;
    play(element, [
      { height: `${summary.offsetHeight + borders}px` },
      { height: `${element.offsetHeight}px` }
    ], { duration: 360 });
    play(element.querySelector('.ex-body'), [
      { opacity: 0, transform: 'translateY(-8px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 340, delay: 60, fill: 'backwards' });
  }

  function collapse(element) {
    const summary = element.querySelector('summary');
    const body = element.querySelector('.ex-body');
    element.dataset.motionClosing = 'true';
    const borders = element.offsetHeight - element.clientHeight;
    play(body, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
    const effect = play(element, [
      { height: `${element.offsetHeight}px` },
      { height: `${summary.offsetHeight - 1 + borders}px` }
    ], { duration: 280, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    const done = () => {
      delete element.dataset.motionClosing;
      element.open = false;
      body?.getAnimations().forEach(effect => effect.cancel());
    };
    if (effect) effect.finished.catch(() => {}).then(done); else done();
  }

  function success(element) {
    play(element, [
      { transform: 'scale(.8)', offset: 0 },
      { transform: 'scale(1.18)', offset: .55 },
      { transform: 'scale(1)', offset: 1 }
    ], { duration: 360 });
    play(element, [
      { boxShadow: `0 0 0 0 rgba(${accent}, .5)` },
      { boxShadow: `0 0 0 11px rgba(${accent}, 0)` }
    ], { duration: 560, easing: 'ease-out' });
  }

  function celebrate(button) {
    if (!button || !allowed()) return;
    success(button);
    const rect = button.getBoundingClientRect();
    // Keep the celebration next to the action, even if it is off screen.
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const burst = document.createElement('div');
    burst.className = 'workout-celebration';
    burst.setAttribute('aria-hidden', 'true');
    burst.style.left = `${rect.left + rect.width / 2}px`;
    burst.style.top = `${rect.top + rect.height / 2}px`;
    document.body.append(burst);
    const count = 22;
    const particles = Array.from({ length: count }, (_, index) => {
      const particle = document.createElement('i');
      particle.style.background = ['#ed8b20', '#a6c2ae', '#d5b98c', '#b5bacb'][index % 4];
      if (index % 3 === 0) particle.style.borderRadius = '50%';
      burst.append(particle);
      const angle = index / count * Math.PI * 2, distance = 55 + index % 5 * 14;
      const effect = play(particle, [
        { opacity: 1, transform: 'translate(0, 0) rotate(0deg) scale(1)' },
        { opacity: 1, offset: .6 },
        { opacity: 0, transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance + 18}px) rotate(${index * 57}deg) scale(.4)` }
      ], { duration: 760 + index % 3 * 80, easing: 'cubic-bezier(.16, .7, .3, 1)' });
      return effect ? effect.finished.catch(() => {}) : Promise.resolve();
    });
    Promise.all(particles).then(() => burst.remove());
  }

  function dismiss(element, remove) {
    if (!element || element.dataset.motionClosing) return;
    if (!allowed()) { remove(); return; }
    element.dataset.motionClosing = 'true';
    element.style.pointerEvents = 'none';
    let frames = [{ opacity: 1 }, { opacity: 0 }], duration = 160;
    if (element.classList.contains('toast')) {
      frames = [{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(10px) scale(.96)' }];
      duration = 220;
    }
    if (element.classList.contains('modal-cover')) play(element.querySelector('.modal'), [
      { opacity: 1, transform: 'translateY(0) scale(1)' },
      { opacity: 0, transform: 'translateY(12px) scale(.97)' }
    ], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    const effect = play(element, frames, { duration, easing: 'ease-out', fill: 'forwards' });
    if (effect) effect.finished.catch(() => {}).then(remove);
    else remove();
  }

  // Theme changes reveal as a circle growing from the toggle button.
  function themeSwap(apply, event) {
    if (!allowed() || typeof document.startViewTransition !== 'function') { apply(); return; }
    const button = event?.target?.closest?.('[data-toggle-theme]');
    const box = button?.getBoundingClientRect();
    const x = event?.clientX || (box ? box.left + box.width / 2 : innerWidth - 40);
    const y = event?.clientY || (box ? box.top + box.height / 2 : 40);
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const root = document.documentElement;
    root.classList.add('theme-swapping');
    let transition;
    try { transition = document.startViewTransition(apply); }
    catch (_) { root.classList.remove('theme-swapping'); apply(); return; }
    transition.ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 560, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    transition.finished.catch(() => {}).then(() => root.classList.remove('theme-swapping'));
  }

  // Stop in-flight effects immediately if the user changes the OS preference.
  preference.addEventListener?.('change', event => {
    if (!event.matches) return;
    document.getAnimations?.().forEach(effect => effect.finish());
  });

  document.addEventListener('click', event => {
    const summary = event.target.closest('summary');
    const element = summary?.parentElement;
    if (!element?.matches('details.exercise')) return;
    if (element.dataset.motionClosing) { event.preventDefault(); return; }
    if (element.open && allowed()) {
      event.preventDefault();
      collapse(element);
      return;
    }
    element.setAttribute('data-motion-user-toggle', 'true');
  });

  // FLIP: slide re-rendered elements from the positions captured before the change.
  function flip(before, selector, datasetKey) {
    if (!allowed() || !before?.size) return;
    document.querySelectorAll(selector).forEach(element => {
      const old = before.get(element.dataset[datasetKey]);
      const now = element.getBoundingClientRect();
      if (!old) return;
      const dx = old.left - now.left, dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      play(element, [
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'translate(0, 0)' }
      ], { duration: 380, easing: spring });
    });
  }

  // Briefly draw attention to something that just appeared.
  function highlight(element) {
    play(element, [
      { boxShadow: `0 0 0 0 rgba(${accent}, .55)`, transform: 'scale(.97)' },
      { boxShadow: `0 0 0 6px rgba(${accent}, .25)`, transform: 'scale(1.01)', offset: .4 },
      { boxShadow: `0 0 0 0 rgba(${accent}, 0)`, transform: 'scale(1)' }
    ], { duration: 900, delay: 150 });
  }

  window.GymMotion = { allowed, capture, rendered, details, success, celebrate, dismiss, themeSwap, drawChart, flip, highlight };
})();
