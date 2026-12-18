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

  // Refraction, as in the hiredigital liquid-glass generator: an SVG displacement filter
  // bends what is behind the bar near its rim, with a slight per-channel colour fringe.
  // Only Chromium renders url() filters inside backdrop-filter; elsewhere the bar keeps
  // its frosted glass. The map must match the bar's size, so it is rebuilt when that changes.
  const canRefract = !!navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand)) && CSS.supports('backdrop-filter', 'url(#a)');
  let mapKey = '';

  // The map goes to feImage as a 1x PNG drawn once on a canvas. Chromium sends feImage's
  // picture again with every frame in which the backdrop changes (scrolling, GIFs behind
  // the bar): an SVG map was re-rasterized, blurs and blend included, on each of those
  // frames, while a bitmap is only copied. The canvas draws the same shapes as svgMap(),
  // and Chromium rasterizes the SVG at 1x too, so the bar looks the same.
  function displacementMap(w, h, r, bezel) {
    try {
      const layer = () => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        // A CPU canvas, like the SVG raster; it also spares a GPU context for a tiny bitmap.
        return [canvas, canvas.getContext('2d', { willReadFrequently: true })];
      };
      const [map, ctx] = layer(), [rim, rx] = layer();
      if (typeof ctx?.roundRect !== 'function' || !('filter' in ctx)) return svgMap(w, h, r, bezel);
      const gradient = (x2, y2, color) => {
        const fill = rx.createLinearGradient(0, 0, x2, y2);
        fill.addColorStop(0, color);
        fill.addColorStop(1, '#000');
        return fill;
      };
      rx.fillStyle = '#000080';
      rx.fillRect(0, 0, w, h);
      rx.globalCompositeOperation = 'screen';
      rx.fillStyle = gradient(w, 0, '#f00');
      rx.fillRect(0, 0, w, h);
      rx.fillStyle = gradient(0, h, '#0f0');
      rx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      ctx.filter = 'blur(2px)';
      ctx.drawImage(rim, 0, 0);
      ctx.filter = `blur(${Math.round(bezel * .6)}px)`;
      ctx.beginPath();
      ctx.roundRect(bezel, bezel, w - 2 * bezel, h - 2 * bezel, Math.max(0, r - bezel));
      ctx.fill();
      return map.toDataURL('image/png');
    } catch (_) {
      return svgMap(w, h, r, bezel);
    }
  }

  function svgMap(w, h, r, bezel) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
      + '<defs><linearGradient id="x" x1="0" x2="1"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>'
      + '<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient></defs>'
      + `<rect width="${w}" height="${h}" fill="#808080"/>`
      + `<g filter="blur(2px)"><rect width="${w}" height="${h}" fill="#000080"/>`
      + `<rect width="${w}" height="${h}" fill="url(#x)" style="mix-blend-mode:screen"/>`
      + `<rect width="${w}" height="${h}" fill="url(#y)" style="mix-blend-mode:screen"/></g>`
      + `<rect x="${bezel}" y="${bezel}" width="${w - 2 * bezel}" height="${h - 2 * bezel}" rx="${Math.max(0, r - bezel)}" fill="#808080" filter="blur(${Math.round(bezel * .6)}px)"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  function refraction(nav) {
    if (!canRefract) return;
    nav.classList.add('refract');
    const w = nav.offsetWidth, h = nav.offsetHeight;
    if (!w || !h) return;
    const key = `${w}x${h}`;
    if (key === mapKey) return;
    mapKey = key;
    const r = Math.min(h / 2, parseFloat(getComputedStyle(nav).borderTopLeftRadius) || 0);
    // A narrow bezel keeps the labels undistorted; only the rim bends the background.
    const bezel = Math.round(Math.min(12, h * .17)), scale = Math.round(h * .6);
    const channel = (c, k) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale - 2 * k}" xChannelSelector="R" yChannelSelector="G"/>`
      + `<feColorMatrix values="${[0, 1, 2].map(row => [0, 1, 2, 3, 4].map(col => +(row === c && col === c)).join(' ')).join('  ')}  0 0 0 1 0" result="c${c}"/>`;
    let host = document.getElementById('nav-glass-filter');
    if (!host) {
      host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = 'nav-glass-filter';
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
      document.body.append(host);
    }
    host.innerHTML = `<filter id="nav-refract" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`
      + `<feImage href="${displacementMap(w, h, r, bezel)}" x="0" y="0" width="${w}" height="${h}" result="map"/>`
      + channel(0, 0) + channel(1, 1) + channel(2, 2)
      + '<feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen"/></filter>';
  }

  function mount() {
    const nav = navEl();
    if (!nav) return;
    refraction(nav);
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
    if (nav) refraction(nav);
    if (!lens || !active) return;
    last = slot(active);
    lens.hidden = !active.offsetWidth;
    place(lens, last);
  });

  window.LiquidNav = { mount };
})();
