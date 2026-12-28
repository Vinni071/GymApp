/* Spotify Web API helpers without DOM, network or storage: sign-in URLs (Authorization Code
   with PKCE, so no secret and no backend), player answers and error messages. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymSpotify = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const SCOPES = 'user-read-playback-state user-modify-playback-state';
  const LOGIN_MINUTES = 15;

  const isClientId = value => /^[0-9a-f]{32}$/i.test(String(value ?? '').trim());

  // URL-safe base64 without padding, as PKCE requires.
  function base64url(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function authorizeUrl({ clientId, redirectUri, state, challenge }) {
    return `https://accounts.spotify.com/authorize?${new URLSearchParams({
      response_type: 'code', client_id: clientId, scope: SCOPES, redirect_uri: redirectUri,
      state, code_challenge_method: 'S256', code_challenge: challenge
    })}`;
  }

  // What Spotify's redirect brought: null when the URL is not a sign-in answer.
  function readCallback(search, pending, now = Date.now()) {
    const params = new URLSearchParams(search), state = params.get('state'), code = params.get('code'), error = params.get('error');
    if (!state || (!code && !error)) return null;
    if (!pending || pending.state !== state || now - pending.at > LOGIN_MINUTES * 60000) return { error: 'state' };
    return error ? { error: error === 'access_denied' ? 'denied' : 'other' } : { code };
  }

  // Token answer → what is stored. A refresh may not bring a new refresh token: keep the old one.
  function readToken(data, previous, now = Date.now()) {
    const access = data?.access_token, refresh = data?.refresh_token || previous?.refresh;
    if (typeof access !== 'string' || !access || typeof refresh !== 'string' || !refresh) return null;
    return { access, refresh, expiresAt: now + Math.max(0, Number(data.expires_in) || 3600) * 1000 };
  }

  function httpsOn(url, host) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && (parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)) ? parsed.href : '';
    } catch (_) { return ''; }
  }

  // GET /me/player → what the card shows, or null when nothing is loaded on any device.
  function readPlayback(data) {
    if (!data || typeof data !== 'object' || !data.item) return null;
    const { item } = data, show = item.show;
    const images = [...(item.album?.images || item.images || show?.images || [])].filter(image => httpsOn(image?.url, 'scdn.co') || httpsOn(image?.url, 'spotifycdn.com'));
    // The smallest cover that is still sharp at 44 px on a 2x–3x screen.
    images.sort((a, b) => (a.width || 0) - (b.width || 0));
    const cover = images.find(image => (image.width || 0) >= 120) || images.at(-1);
    const blocked = data.actions?.disallows || {};
    return {
      title: String(item.name || 'Sem título'),
      artist: (item.artists || []).map(artist => artist?.name).filter(Boolean).join(', ') || String(show?.name || ''),
      cover: cover?.url || '',
      url: httpsOn(item.external_urls?.spotify, 'open.spotify.com') || 'https://open.spotify.com/',
      playing: !!data.is_playing,
      device: String(data.device?.name || ''),
      left: Math.max(0, (Number(item.duration_ms) || 0) - (Number(data.progress_ms) || 0)),
      canPrevious: !blocked.skipping_prev,
      canNext: !blocked.skipping_next
    };
  }

  // Why a request failed: 'login' (sign in again), 'idle' (no device), 'wait' (too many requests),
  // 'premium', 'blocked' (this app or account is not allowed), 'refused' (this command), 'offline' or 'other'.
  function failure(status, body) {
    const reason = String(body?.error?.reason || body?.reason || '');
    if (!status) return 'offline';
    if (status === 401) return 'login';
    if (status === 404) return 'idle';
    if (status === 429) return 'wait';
    if (status === 403) {
      if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(body?.error?.message || '')) return 'premium';
      return reason || /restriction/i.test(body?.error?.message || '') ? 'refused' : 'blocked';
    }
    return 'other';
  }

  const MESSAGES = {
    login: 'O acesso ao Spotify expirou. Conecte de novo.',
    idle: 'Abra o Spotify e toque uma música para controlar daqui.',
    wait: 'O Spotify pediu uma pausa. Tente de novo daqui a pouco.',
    premium: 'O Spotify só permite controlar a música com conta Premium.',
    blocked: 'Sua conta não está liberada no app que você criou no Spotify.',
    refused: 'O Spotify não aceitou esse comando agora.',
    offline: 'Sem conexão com o Spotify.',
    other: 'O Spotify não respondeu como esperado.'
  };

  // Without an active device, a single available one can be used; with more, the choice is the user's.
  function onlyDevice(data) {
    const usable = (data?.devices || []).filter(device => device?.id && !device.is_restricted);
    return usable.length === 1 ? usable[0].id : null;
  }

  return { SCOPES, isClientId, base64url, authorizeUrl, readCallback, readToken, readPlayback, failure, MESSAGES, onlyDevice };
});
