/* Liquid-glass tab bar for the mobile navigation:
   - a glass lens sits behind the active tab and stretches like a droplet when it moves;
   - press and drag along the bar to slide the lens, release to switch tabs;
   - the bar shrinks while scrolling down and comes back when scrolling up.
   The bar is re-rendered with the app, so the lens is re-mounted after every render. */
(() => {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const spring = 'cubic-bezier(.32, 1.45, .5, 1)';
  let last = null;            // { x, w } of the lens after the previous render
  let suppressClick = false;

  const navEl = () => document.querySelector('.mobile-nav');
  const moving = () => !reduce.matches && typeof Element.prototype.animate === 'function';

  function slot(button) {
    return { x: button.offsetLeft, w: button.offsetWidth };
  }

  function place(lens, { x, w }) {
    lens.style.left = `${x}px`;
    lens.style.width = `${w}px`;
  }

  // Droplet travel: the leading edge runs ahead, the lens thins vertically, then settles with overshoot.
  function morph(lens, from, to) {
    if (!moving() || (from.x === to.x && from.w === to.w)) return;
    const dx = to.x - from.x;
    const lead = dx > 0 ? from.x + dx * 0.18 : from.x + dx * 0.72;
    lens.animate([
      { left: `${from.x}px`, width: `${from.w}px`, transform: 'scale(1, 1)' },
      { left: `${lead}px`, width: `${Math.max(from.w, to.w) + Math.abs(dx) * 0.55}px`, transform: 'scale(1, .82)', offset: 0.42 },
      { left: `${to.x}px`, width: `${to.w}px`, transform: 'scale(1, 1)' }
    ], { duration: 560, easing: spring });
  }

  function mount() {
    const nav = navEl();
    if (!nav) return;
    const active = nav.querySelector('[aria-current="page"]');
    const lens = document.createElement('span');
    lens.className = 'nav-lens';
    lens.setAttribute('aria-hidden', 'true');
    nav.prepend(lens);
    nav.classList.add('has-lens');
    if (!active || !active.offsetWidth) { lens.hidden = true; last = null; return; }
    const to = slot(active);
    place(lens, to);
    if (last) morph(lens, last, to);
    last = to;
    bindDrag(nav, lens);
  }

  function nearest(nav, centerX) {
    let best = null, distance = Infinity;
    nav.querySelectorAll('button[data-nav]').forEach(button => {
      const d = Math.abs(button.offsetLeft + button.offsetWidth / 2 - centerX);
      if (d < distance) { distance = d; best = button; }
    });
    return best;
  }

  function bindDrag(nav, lens) {
    let start = null, dragging = false, hovered = null;

    nav.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      start = { x: event.clientX, id: event.pointerId, left: lens.offsetLeft, w: lens.offsetWidth };
      dragging = false;
    });

    nav.addEventListener('pointermove', event => {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      if (!dragging) {
        if (Math.abs(dx) < 10) return;
        dragging = true;
        nav.setPointerCapture(event.pointerId);
        nav.classList.add('is-dragging');
        lens.getAnimations().forEach(effect => effect.cancel());
      }
      const max = nav.clientWidth - start.w;
      const x = Math.max(0, Math.min(max, start.left + dx));
      lens.style.left = `${x}px`;
      const over = nearest(nav, x + start.w / 2);
      if (over !== hovered) {
        hovered?.classList.remove('is-hovered');
        over?.classList.add('is-hovered');
        if (hovered) navigator.vibrate?.(6);
        hovered = over;
      }
    });

    const end = event => {
      if (!start || event.pointerId !== start.id) return;
      const wasDragging = dragging;
      start = null;
      dragging = false;
      if (!wasDragging) return;
      nav.classList.remove('is-dragging');
      hovered?.classList.remove('is-hovered');
      const target = hovered;
      hovered = null;
      const from = { x: lens.offsetLeft, w: lens.offsetWidth };
      if (target && target.getAttribute('aria-current') !== 'page') {
        last = from;            // the next render morphs from where the finger let go
        target.click();
      } else if (target) {
        const to = slot(target);
        place(lens, to);
        morph(lens, from, to);
        last = to;
      }
      // Swallow the native click the browser sends after this pointerup.
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    };
    nav.addEventListener('pointerup', end);
    nav.addEventListener('pointercancel', end);
  }

  // A drag that ends over a button must not also fire that button's click.
  document.addEventListener('click', event => {
    if (suppressClick && event.target.closest?.('.mobile-nav')) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);

  // Shrink while reading down the page; grow back when scrolling up or near the top.
  let lastY = window.scrollY, ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY, delta = y - lastY;
      if (y < 60 || delta < -6) document.body.classList.remove('nav-compact');
      else if (delta > 6) document.body.classList.add('nav-compact');
      if (Math.abs(delta) > 6) lastY = y;
      ticking = false;
    });
  }, { passive: true });

  // Keep the lens aligned when the viewport changes size.
  window.addEventListener('resize', () => {
    const nav = navEl(), lens = nav?.querySelector('.nav-lens'), active = nav?.querySelector('[aria-current="page"]');
    if (!lens || !active) return;
    last = slot(active);
    lens.hidden = !active.offsetWidth;
    place(lens, last);
  });

  window.LiquidNav = { mount };
})();
