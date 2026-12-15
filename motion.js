/* GymApp motion. The DOM and saved records are always the source of truth. */
(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.22, 1, .36, 1)';
  const spring = 'cubic-bezier(.34, 1.56, .64, 1)';
  const accent = '237, 139, 32';
  let lastKey = null;
  let lastScreen = null;
  const daySelector = '.day-tabs button.active, .cal-list .current';
  const bars = '.progressbar > div, .macro .bar > div';
  const settle = 'cubic-bezier(.2,.92,.28,1.14)';
  const trail = { duration: 360, fill: 'backwards' };

  function allowed() {
    return !preference.matches && typeof Element.prototype.animate === 'function';
  }

  function play(element, frames, options = {}) {
    if (!element || !allowed()) return null;
    let effect;
    try { effect = element.animate(frames, { duration: 320, easing, ...options }); }
    catch { return null; } // An unsupported keyframe must not interrupt a save.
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
    const state = {
      key: nextKey,
      entering: lastKey !== nextKey,
      pageChanged: lastScreen !== ui.screen,
      firstPaint: lastScreen === null,
      screen: ui.screen,
      nav: [], bars: [], direction: 0
    };
    if (!allowed() || state.firstPaint) return state;
    if (state.pageChanged) {
      state.nav = navRects();
      const tabs = Array.from(document.querySelectorAll('.side-nav [data-nav]'), el => el.dataset.nav);
      state.direction = Math.sign(tabs.indexOf(ui.screen) - tabs.indexOf(lastScreen));
      if (ui.screen === 'plan' || lastScreen === 'plan') state.direction = ui.screen === 'plan' ? 1 : -1;
    } else if (state.entering) {
      state.direction = nextKey > lastKey ? 1 : -1;
      state.day = dayPosition(document.querySelector(daySelector));
    } else {
      const content = document.querySelector('.screen-content');
      if (!content) return state;
      state.bars = Array.from(content.querySelectorAll(bars), bar => bar.style.width || '0%');
      if (ui.screen === 'workouts') {
        state.workout = content.querySelector('.workout-hero')?.dataset.workoutId;
        state.picker = !!content.querySelector('.makeup-picker');
        state.card = content.querySelector('.makeup-card.selected')?.dataset.makeupCard;
        if (state.card && !ui.makeupChoice) {
          state.emblem = content.querySelector('.makeup-card.selected .card-emblem')?.getBoundingClientRect();
        }
      }
    }
    return state;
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
          const t = allowed() ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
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

  // The date marker travels in the rail's own coordinate space, even if the
  // new workout is shorter and the browser corrects the page scroll position.
  function dayPosition(button) {
    if (!button) return null;
    const rail = button.parentElement.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    return { x: rect.left - rail.left + rect.width / 2, width: rect.width };
  }

  function slideDay(content, previous) {
    const active = content.querySelector(daySelector);
    const to = dayPosition(active);
    if (!to || !previous) return;
    const distance = previous.x - to.x;
    play(active, [
      { transform: 'scale(.91)' }, { transform: 'scale(1.04)', offset: .58 }, { transform: 'scale(1)' }
    ], { duration: 310 });
    if (Math.abs(distance) < 1) return;
    const marker = document.createElement('i');
    marker.className = 'day-trail';
    marker.setAttribute('aria-hidden', 'true');
    marker.style.left = to.x + 'px';
    active.parentElement.append(marker);
    const effect = play(marker, [
      { transform: `translateX(${distance}px) scaleX(.75)`, opacity: 0 },
      { transform: `translateX(${distance * .46}px) scaleX(${Math.min(4, 1 + Math.abs(distance) / 75)})`, opacity: 1, offset: .38 },
      { transform: 'translateX(0) scaleX(1)', opacity: 1, offset: .76 },
      { transform: 'translateX(0) scaleX(.4)', opacity: 0 }
    ], { duration: 480, easing: 'cubic-bezier(.4,0,.18,1)' });
    if (effect) effect.finished.then(() => marker.remove(), () => marker.remove());
    else marker.remove();
  }

  function enterList(elements, direction = 0, delay = 0) {
    Array.from(elements).slice(0, 12).forEach((el, index) => {
      const from = direction ? `translateX(${direction * 18}px)` : 'translateY(14px)';
      play(el, [
        { opacity: 0, transform: from + ' scale(.985)' },
        { opacity: 1, transform: 'none' }
      ], { ...trail, delay: delay + Math.min(index * 34, 210) });
    });
  }

  function dealCards(content) {
    const cards = Array.from(content.querySelectorAll('.makeup-card'));
    if (!cards.length) return;
    const center = cards.reduce((sum, el) => sum + el.offsetLeft, 0) / cards.length;
    cards.forEach((card, i) => {
      const shift = Math.max(-56, Math.min(56, (center - card.offsetLeft) * .33));
      const tilt = shift ? shift / 8 : i % 2 ? 4 : -4;
      play(card, [
        { opacity: 0, transform: `translate(${shift}px, 24px) rotate(${tilt}deg) scale(.9)` },
        { opacity: 1, transform: 'translate(0, -3px) rotate(0) scale(1.01)', offset: .78 },
        { opacity: 1, transform: card.classList.contains('selected') ? 'translateY(-4px)' : 'none' }
      ], { ...trail, duration: 430, delay: 45 * i, easing: 'cubic-bezier(.18,.8,.3,1)' });
    });
  }

  function selectCard(content, previous) {
    const choice = content.querySelector('.makeup-card.selected');
    if (!choice || choice.dataset.makeupCard === previous) return;
    const old = Array.from(content.querySelectorAll('.makeup-card')).find(el => el.dataset.makeupCard === previous);
    play(old, [{ translate: '0 -5px' }, { translate: '0 0' }], { duration: 230 });
    play(choice, [
      { translate: '0 5px', scale: '.97', rotate: '-1.8deg' },
      { translate: '0 -4px', scale: '1.018', rotate: '.6deg', offset: .6 },
      { translate: '0 0', scale: '1', rotate: '0deg' }
    ], { duration: 390 });
    play(choice.querySelector('.card-check'), [
      { transform: 'scale(.5) rotate(-60deg)' }, { transform: 'scale(1) rotate(0)' }
    ], { ...trail, delay: 50, easing: spring });
    play(choice.querySelector('.card-emblem'), [
      { transform: 'rotate(-25deg)' }, { transform: 'rotate(8deg) scale(1.13)', offset: .48 },
      { transform: 'rotate(-25deg)' }
    ], { duration: 490 });
    enterList(content.querySelectorAll('.makeup-confirm [role="status"]'));
    play(content.querySelector('[data-confirm-makeup]'), [
      { transform: 'scale(.96)' }, { transform: 'scale(1)' }
    ], { duration: 310, easing: settle });
  }

  // Land the chosen card's emblem on the workout, without duplicating controls.
  function arriveAtWorkout(hero, from) {
    const badge = hero.querySelector('.workout-emblem');
    const box = hero.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) {
      hero.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (!badge || !from || from.bottom < 0 || from.top > innerHeight) return;
    const to = badge.getBoundingClientRect();
    const dx = (from.left + from.right - to.left - to.right) / 2;
    const dy = (from.top + from.bottom - to.top - to.bottom) / 2;
    play(badge, [
      { transform: `translate(${dx}px,${dy}px) rotate(-25deg) scale(1.8)` },
      { transform: 'translate(0,0) rotate(6deg) scale(1.07)', offset: .8 },
      { transform: 'none' }
    ], { duration: 480, easing: 'cubic-bezier(.24,.78,.22,1)' });
  }

  function rendered(state) {
    lastKey = state.key;
    lastScreen = state.screen;
    if (!allowed()) return;
    if (state.pageChanged && !state.firstPaint) glideNav(state.nav);
    const content = document.querySelector('.screen-content');
    if (!content) return;
    const hero = content.querySelector('.workout-hero');
    const replaced = !state.entering && hero && (state.picker || hero.dataset.workoutId !== state.workout);
    const returningToDeck = !state.entering && !state.picker && content.querySelector('.makeup-picker');
    if (state.pageChanged) {
      const from = state.firstPaint ? 'translateY(10px)' : `translateX(${state.direction * 16}px)`;
      play(content, [{ opacity: .25, transform: from }, { opacity: 1, transform: 'none' }], { duration: 300 });
      enterList(content.querySelectorAll(
        '.routine-card, .exercise, .meal-card, .stat-card, .achievement, .mini-section, .daily-checks, .food-summary, .plan-row'
      ));
      const banner = content.querySelector('.training-banner');
      if (banner) {
        play(banner.querySelector('img'), [{ transform: 'scale(1.09)' }, { transform: 'scale(1)' }],
          { duration: 1250, easing: 'cubic-bezier(.16,1,.3,1)' });
        enterList(banner.querySelectorAll('.banner-copy > *, .banner-badge'), 0, 45);
      }
      countUp(content);
      drawChart(content);
    } else if (state.entering) {
      slideDay(content, state.day);
      const targets = {
        home: '.routine-label, .routine-list .routine-card',
        workouts: '.workout-hero, .exercise, .weekend-rest',
        food: '.weekbar > div, .food-summary, .meal-card',
        plan: '.plan-meta, .plan-row'
      };
      if (targets[state.screen]) enterList(content.querySelectorAll(targets[state.screen]), state.direction);
    } else if (replaced) {
      // Keep the calendar anchored when the routine changes in place.
      if (state.picker) arriveAtWorkout(hero, state.emblem);
      const direction = content.querySelector('.upper-replacement') || state.picker ? 1 : -1;
      enterList(content.querySelectorAll('.workout-hero h2, .workout-hero .small-muted, .makeup-notice, .leg-day-actions'), direction);
      enterList(content.querySelectorAll('.exercise:not([hidden])'), direction, 65);
      play(hero, [
        { backgroundColor: 'var(--accent-soft)' }, { backgroundColor: getComputedStyle(hero).backgroundColor }
      ], { duration: 610 });
    }
    if (state.entering || returningToDeck) dealCards(content);
    else if (state.picker) selectCard(content, state.card);

    content.querySelectorAll(bars).forEach((bar, index) => {
      const from = replaced ? '0%' : state.bars[index] || '0%';
      const to = bar.style.width || '0%';
      if (from === to) return;
      // Both frames use the same layout width; only the fill scales each frame.
      const frame = width => ({ width: '100%', transformOrigin: 'left center', transform: `scaleX(${parseFloat(width) / 100})` });
      play(bar, [frame(from), frame(to)], {
        duration: state.entering ? 610 : 380, delay: state.entering ? 100 : 0, fill: 'backwards'
      });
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

  function collapse(element, delay = 0) {
    if (element.dataset.motionClosing) return;
    if (!allowed() || element.hidden) { element.open = false; return; }
    const summary = element.querySelector('summary');
    const body = element.querySelector('.ex-body');
    element.dataset.motionClosing = 'true';
    const borders = element.offsetHeight - element.clientHeight;
    const fade = play(body, [{ opacity: 1 }, { opacity: 0 }], { duration: 145, delay, fill: 'forwards' });
    const effect = play(element, [
      { height: `${element.offsetHeight}px` },
      { height: `${summary.offsetHeight - 1 + borders}px` }
    ], { duration: 260, delay, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    const done = () => {
      delete element.dataset.motionClosing;
      element.open = false;
      fade?.cancel();
    };
    if (effect) effect.finished.catch(() => {}).then(done); else done();
  }

  function collapseAll(fromEnd) {
    const cards = Array.from(document.querySelectorAll('details.exercise[open]'));
    if (fromEnd) cards.reverse();
    cards.forEach((card, i) => collapse(card, Math.min(i * 22, 88)));
    if (fromEnd) document.querySelector('.exercise-heading')?.scrollIntoView({
      behavior: allowed() ? 'smooth' : 'auto', block: 'start'
    });
  }

  function setFeedback(box) {
    if (!box || !allowed()) return;
    const row = box.closest('.set-table');
    const card = box.closest('.exercise');
    const done = card?.querySelector('.exercise-complete');
    const tint = `rgba(${accent}, ${done ? .23 : .15})`;
    play(row, [
      { backgroundColor: tint, transform: 'scale(.988)' },
      { backgroundColor: 'transparent', transform: 'scale(1)' }
    ], { duration: 480 });
    play(document.querySelector('.workout-hero > .pill:last-child'), [
      { transform: 'scale(.92)' }, { transform: 'scale(1)' }
    ], { duration: 360, easing: spring });
    if (!done) return;
    play(done, [
      { transform: 'scale(.45)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }
    ], { ...trail, easing: spring, delay: 60 });
    play(done.querySelector('path'), [
      { strokeDashoffset: 24 }, { strokeDashoffset: 0 }
    ], { ...trail, delay: 145, duration: 320 });
    play(card, [
      { borderColor: 'var(--accent)', boxShadow: `0 0 0 3px ${tint}` },
      { borderColor: 'var(--stroke)', boxShadow: '0 0 0 0 transparent' }
    ], { duration: 760 });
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
    document.getAnimations?.().forEach(effect => {
      // The rest timer's infinite pulse cannot be finished.
      try { effect.finish(); } catch { effect.cancel(); }
    });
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

  window.GymMotion = { allowed, capture, rendered, details, collapseAll, setFeedback, success, celebrate, dismiss, themeSwap, drawChart, flip, highlight };
})();
