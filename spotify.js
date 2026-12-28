/* Spotify card on Home: a shortcut to Spotify that, once connected, shows what is playing and
   has previous / play-pause / next. It controls the Spotify app through the Web API, which needs
   a Premium account and a Client ID created by the user (public by design; there is no secret).
   Access data stays in its own localStorage key, so it never goes into the JSON backup. */
(() => {
  'use strict';
  const STORE = 'projeto85_spotify';
  const POLL = 10000;        // Spotify does not push changes; its own guide suggests 10 s
  const SLOW_POLL = 60000;   // after an error that will not go away by itself
  const SETTLE = 700;        // time for a command to show up in the player state
  const TIMEOUT = 12000;
  const API = 'https://api.spotify.com/v1/me/player';
  const S = window.GymSpotify;
  // Spotify logo (path from Simple Icons, CC0), in the brand green; used only next to Spotify content.
  const LOGO = size => `<svg class="spotify-logo" width="${size}" height="${size}" viewBox="0 0 24 24" fill="#1ed760" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>`;
  const GLYPHS = {
    previous: '<path d="M6 5h2.4v14H6zM19 5v14L9.2 12z"/>',
    next: '<path d="M15.6 5H18v14h-2.4zM5 5v14l9.8-7z"/>',
    play: '<path d="M7.5 4.5v15l12-7.5z"/>',
    pause: '<path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>'
  };
  const glyph = name => `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${GLYPHS[name]}</svg>`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // Always the app folder, whether it was opened as ./ or ./index.html: it must match the registered address.
  const redirectUri = () => new URL('./', location.href.split(/[?#]/)[0]).href;

  let track = null;          // last known playback, or null
  let problem = '';          // key of S.MESSAGES
  let loaded = false;        // the player was read at least once
  let busy = false;          // a command is on its way
  let nextRead = 0, quietUntil = 0, timer = 0, drawn = '';
  let reading = 0, inFlight = 0;   // number of the latest read, and of the one waiting for an answer

  function read() {
    try { return JSON.parse(localStorage.getItem(STORE) || 'null') || {}; } catch (_) { return {}; }
  }
  function write(changes) {
    try { localStorage.setItem(STORE, JSON.stringify({ ...read(), ...changes })); return true; } catch (_) { return false; }
  }
  const connected = () => !!read().token?.refresh;

  function forget() {
    const { clientId } = read();
    write({ token: null, pending: null, clientId });
    track = null; problem = ''; loaded = false; nextRead = 0;
    clearTimeout(timer);
  }

  // ---- Requests ----
  class SpotifyError extends Error {
    constructor(kind) { super(kind); this.kind = kind; }
  }

  async function send(url, options) {
    try { return await fetch(url, { ...options, signal: AbortSignal.timeout?.(TIMEOUT) }); }
    catch (_) { throw new SpotifyError('offline'); }
  }
  const body = response => response.json().catch(() => null);

  async function requestToken(params) {
    const response = await send('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams(params) });
    const data = await body(response);
    if (response.ok) return data;
    // Expired (after 6 months) or revoked access; anything else may be temporary.
    if (data?.error === 'invalid_grant' || data?.error === 'invalid_client') throw new SpotifyError('login');
    throw new SpotifyError(response.status === 429 ? 'wait' : 'other');
  }

  // One refresh at a time, also between tabs: Spotify may replace the refresh token.
  let refreshing = null;
  function freshToken(rejected) {
    const usable = () => {
      const { token } = read();
      return token && token.access !== rejected && token.expiresAt - 60000 > Date.now() ? token.access : null;
    };
    const refresh = async () => {
      const access = usable();
      if (access) return access;
      const { token, clientId } = read();
      if (!token?.refresh) throw new SpotifyError('login');
      const next = S.readToken(await requestToken({ grant_type: 'refresh_token', refresh_token: token.refresh, client_id: clientId }), token);
      if (!next) throw new SpotifyError('other');
      if (!connected()) throw new SpotifyError('login');   // disconnected meanwhile
      write({ token: next });
      return next.access;
    };
    return refreshing ??= (navigator.locks ? navigator.locks.request(STORE, refresh) : refresh()).finally(() => { refreshing = null; });
  }

  async function api(method, path = '', payload) {
    let rejected;
    for (;;) {
      const access = await freshToken(rejected);
      const response = await send(API + path, {
        method, cache: 'no-store', body: payload && JSON.stringify(payload),
        headers: { Authorization: `Bearer ${access}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) }
      });
      if (response.ok) return response.status === 204 ? null : body(response);
      if (response.status === 401 && !rejected) { rejected = access; continue; }
      const kind = S.failure(response.status, await body(response));
      if (kind === 'wait') quietUntil = Date.now() + Math.max(30, Number(response.headers.get('Retry-After')) || 0) * 1000;
      throw new SpotifyError(kind);
    }
  }

  function failed(error) {
    const kind = error instanceof SpotifyError ? error.kind : 'other';
    if (kind === 'login') forget();
    return kind;
  }

  // ---- Reading what is playing ----
  const card = () => document.getElementById('spotify-card');
  const watching = () => connected() && !!card() && document.visibilityState === 'visible';

  function schedule(delay) {
    clearTimeout(timer);
    if (watching()) timer = setTimeout(refresh, Math.max(delay, quietUntil - Date.now(), 0));
  }

  async function refresh() {
    if (!watching() || busy || (inFlight && inFlight === reading)) return;
    const turn = inFlight = ++reading;
    try {
      const data = await api('GET', '?additional_types=track,episode');
      if (turn !== reading) return;   // a command or a newer read came first
      track = S.readPlayback(data);
      problem = track ? '' : 'idle';
    } catch (error) {
      if (turn !== reading) return;
      problem = failed(error);
      if (problem === 'login') { track = null; toast(S.MESSAGES.login, 'error'); }
    }
    inFlight = 0;
    loaded = true;
    paint();
    // Read again as soon as the song ends, so the next one shows up on time.
    const wait = problem && problem !== 'idle' ? SLOW_POLL : track?.playing && track.left > 0 && track.left < POLL ? track.left + SETTLE : POLL;
    nextRead = Date.now() + wait;
    schedule(wait);
  }

  async function command(action) {
    if (busy || !connected()) return;
    if (Date.now() < quietUntil) { toast(S.MESSAGES.wait, 'error'); return; }
    busy = true; reading++;
    clearTimeout(timer);
    const before = track && { ...track };
    if (track && (action === 'play' || action === 'pause')) track.playing = action === 'play';
    paint();
    try {
      try {
        await api(action === 'play' || action === 'pause' ? 'PUT' : 'POST', `/${action}`);
      } catch (error) {
        const device = action === 'play' && error.kind === 'idle' ? S.onlyDevice(await api('GET', '/devices')) : null;
        if (!device) throw error;
        await api('PUT', '', { device_ids: [device], play: true });
      }
      problem = '';
    } catch (error) {
      track = before;
      problem = failed(error);
      if (problem === 'login') track = null;
      toast(S.MESSAGES[problem], 'error');
    }
    busy = false;
    paint();
    schedule(SETTLE);
  }

  // ---- Signing in ----
  async function connect(clientId) {
    if (!window.crypto?.subtle) { toast('Abra o app em HTTPS para conectar o Spotify.', 'error'); return; }
    const random = () => S.base64url(crypto.getRandomValues(new Uint8Array(48)));
    const verifier = random(), state = random();
    const challenge = S.base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const saved = write({ clientId, pending: { state, verifier, clientId, at: Date.now() } });
    if (!saved) { toast('Não foi possível salvar neste navegador.', 'error'); return; }
    location.assign(S.authorizeUrl({ clientId, redirectUri: redirectUri(), state, challenge }));
  }

  async function finishSignIn() {
    const { pending } = read(), answer = S.readCallback(location.search, pending);
    if (!answer) return;
    // The code works once: take it out of the address bar and the history.
    history.replaceState(null, '', redirectUri());
    if (answer.error === 'state') { toast('Não foi possível confirmar a conexão. Conecte de novo por aqui.', 'error'); return; }
    write({ pending: null });
    if (answer.error) { toast(answer.error === 'denied' ? 'Conexão com o Spotify cancelada.' : S.MESSAGES.other, 'error'); return; }
    try {
      const token = S.readToken(await requestToken({
        grant_type: 'authorization_code', code: answer.code, redirect_uri: redirectUri(),
        client_id: pending.clientId, code_verifier: pending.verifier
      }));
      if (!token) throw new SpotifyError('other');
      write({ token, clientId: pending.clientId });
      toast('Spotify conectado 🎧');
    } catch (error) {
      toast(error.kind === 'offline' ? S.MESSAGES.offline : 'O Spotify não concluiu a conexão. Tente de novo.', 'error');
    }
    paint();
    schedule(0);
  }

  // ---- Interface ----
  function button(action, label, name, disabled) {
    return `<button type="button" class="circle-btn ${action === 'toggle' ? 'spotify-main' : ''}" data-spotify="${action}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${glyph(name)}</button>`;
  }

  function content() {
    const open = (href, label, inner) => `<a class="spotify-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${inner}</a>`;
    if (!connected()) {
      return open('https://open.spotify.com/', 'Música para treinar: abrir o Spotify',
        `${LOGO(36)}<div class="routine-info"><h3>Música para treinar</h3><p>Abrir o Spotify</p></div>`)
        + '<button type="button" class="btn btn-ghost btn-small" data-modal="spotify" aria-label="Controlar a música daqui">Controlar</button>';
    }
    const note = problem ? S.MESSAGES[problem] : track ? track.artist : loaded ? '' : 'Carregando…';
    const picture = track?.cover ? `<img class="spotify-cover" src="${esc(track.cover)}" width="44" height="44" alt=""/>` : LOGO(36);
    return open(track?.url || 'https://open.spotify.com/', track ? `${track.title}, ${track.artist}: abrir no Spotify` : 'Abrir o Spotify',
      `${picture}<div class="routine-info"><h3>${esc(track?.title || 'Música para treinar')}</h3><p class="${track && !problem ? '' : 'spotify-note'}">${track?.cover ? LOGO(13) : ''}<span>${esc(note)}</span></p></div>`)
      + `<div class="spotify-controls" role="group" aria-label="Controle da música">${button('previous', 'Música anterior', 'previous', !track?.canPrevious)}${button('toggle', track?.playing ? 'Pausar' : 'Tocar', track?.playing ? 'pause' : 'play', !loaded)}${button('next', 'Próxima música', 'next', !track?.canNext)}</div>`;
  }

  function html() {
    drawn = content();
    return `<section class="routine-card spotify-card" id="spotify-card" aria-label="Spotify">${drawn}</section>`;
  }

  // Redraws only this card, and only when something changed.
  function paint() {
    const host = card(), next = content();
    if (!host || next === drawn) return;
    const focused = host.contains(document.activeElement) ? document.activeElement.dataset.spotify : '';
    host.innerHTML = drawn = next;
    if (focused) host.querySelector(`[data-spotify="${focused}"]`)?.focus({ preventScroll: true });
  }

  function modal() {
    const { clientId } = read();
    if (connected()) {
      return `<h2>Spotify conectado</h2><p>Os botões do Início controlam o Spotify aberto no seu celular, computador ou caixa de som. O acesso vale por até 6 meses; depois, é só conectar de novo.</p><div class="form-actions"><button type="button" class="btn btn-ghost" data-close="1">Fechar</button><button type="button" class="btn btn-danger" data-spotify="disconnect">Desconectar</button></div>`;
    }
    return `<h2>Controlar o Spotify</h2><p>Precisa de conta <b>Premium</b>. O Spotify pede que você crie um acesso seu, uma vez só:</p>
      <ol class="spotify-steps"><li>Entre em <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">developer.spotify.com/dashboard</a> e crie um app, com qualquer nome.</li>
      <li>Em <b>Redirect URI</b>, cole este endereço, sem mudar nada:<span class="spotify-uri"><code>${esc(redirectUri())}</code><button type="button" class="btn btn-ghost btn-small" data-spotify="copy">Copiar</button></span></li>
      <li>Marque <b>Web API</b> e salve. Se for usar outra conta para ouvir, libere-a na lista de usuários do app.</li>
      <li>Copie o <b>Client ID</b> e cole abaixo. Não use o Client Secret.</li></ol>
      <form id="form-spotify"><div class="field"><label for="spotify-client">Client ID</label><input class="input" id="spotify-client" name="clientId" required maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(clientId || '')}" placeholder="32 letras e números"/></div><div class="form-actions"><button type="button" class="btn btn-ghost" data-close="1">Cancelar</button><button type="submit" class="btn">Conectar</button></div></form>`;
  }

  document.addEventListener('click', event => {
    const target = event.target.closest('button[data-spotify]');
    if (!target) return;
    const action = target.dataset.spotify;
    if (action === 'copy') {
      const copied = navigator.clipboard?.writeText(redirectUri()) || Promise.reject();
      copied.then(() => toast('Endereço copiado'), () => toast('Selecione o endereço e copie', 'error'));
    } else if (action === 'disconnect') {
      forget(); closeModal(); paint(); toast('Spotify desconectado');
    } else command(action === 'toggle' ? (track?.playing ? 'pause' : 'play') : action);
  });

  document.addEventListener('submit', event => {
    if (event.target.id !== 'form-spotify') return;
    event.preventDefault();
    const clientId = String(new FormData(event.target).get('clientId') || '').trim();
    if (!S.isClientId(clientId)) { toast('O Client ID tem 32 letras e números. Confira e cole de novo.', 'error'); return; }
    connect(clientId);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { paint(); schedule(0); } else clearTimeout(timer);
  });
  // Connected or disconnected in another tab.
  window.addEventListener('storage', event => {
    if (event.key !== STORE) return;
    if (!connected()) { track = null; problem = ''; loaded = false; }
    paint();
    if (!loaded) schedule(0);
  });
  // After app.js, which draws the card.
  document.addEventListener('DOMContentLoaded', finishSignIn);

  window.SpotifyControl = {
    html, modal, forget,
    get connected() { return connected(); },
    // Called after each render; reads the player again only when the last answer is old.
    mount() { if (card()) schedule(nextRead - Date.now()); else clearTimeout(timer); }
  };
})();
