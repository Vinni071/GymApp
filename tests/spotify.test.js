const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../lib/spotify.js');

test('client id and sign-in address', () => {
  assert.equal(S.isClientId(' 0123456789abcdef0123456789ABCDEF '), true);
  assert.equal(S.isClientId('0123'), false);
  assert.equal(S.isClientId(null), false);
  const url = new URL(S.authorizeUrl({ clientId: 'c', redirectUri: 'https://x.test/GymApp/', state: 's', challenge: 'h' }));
  assert.equal(url.origin + url.pathname, 'https://accounts.spotify.com/authorize');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    response_type: 'code', client_id: 'c', scope: 'user-read-playback-state user-modify-playback-state',
    redirect_uri: 'https://x.test/GymApp/', state: 's', code_challenge_method: 'S256', code_challenge: 'h'
  });
});

test('PKCE challenge matches the RFC 7636 example', async () => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'));
  assert.equal(S.base64url(digest), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('the sign-in answer is only accepted for the request made here', () => {
  const pending = { state: 'abc', at: 1000 };
  assert.equal(S.readCallback('', pending, 2000), null);
  assert.equal(S.readCallback('?utm=1', pending, 2000), null);
  assert.deepEqual(S.readCallback('?code=x&state=abc', pending, 2000), { code: 'x' });
  assert.deepEqual(S.readCallback('?code=x&state=zzz', pending, 2000), { error: 'state' });
  assert.deepEqual(S.readCallback('?code=x&state=abc', null, 2000), { error: 'state' });
  assert.deepEqual(S.readCallback('?code=x&state=abc', pending, 1000 + 16 * 60000), { error: 'state' });
  assert.deepEqual(S.readCallback('?error=access_denied&state=abc', pending, 2000), { error: 'denied' });
});

test('a refresh keeps the old refresh token unless a new one comes', () => {
  assert.deepEqual(S.readToken({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }, null, 0), { access: 'a', refresh: 'r', expiresAt: 3600000 });
  assert.equal(S.readToken({ access_token: 'b', expires_in: 3600 }, { refresh: 'r' }, 0).refresh, 'r');
  assert.equal(S.readToken({ access_token: 'b', refresh_token: 'r2' }, { refresh: 'r' }, 0).refresh, 'r2');
  assert.equal(S.readToken({ error: 'x' }, { refresh: 'r' }), null);
});

test('playback: songs, podcasts, nothing playing and untrusted links', () => {
  const song = S.readPlayback({
    is_playing: true, progress_ms: 1000, device: { name: 'Celular' }, actions: { disallows: { skipping_prev: true } },
    item: { name: 'Música', duration_ms: 5000, artists: [{ name: 'A' }, { name: 'B' }], external_urls: { spotify: 'https://open.spotify.com/track/1' },
      album: { images: [{ url: 'https://i.scdn.co/image/640', width: 640 }, { url: 'https://i.scdn.co/image/300', width: 300 }, { url: 'https://i.scdn.co/image/64', width: 64 }] } }
  });
  assert.deepEqual(song, { title: 'Música', artist: 'A, B', cover: 'https://i.scdn.co/image/300', url: 'https://open.spotify.com/track/1', playing: true, device: 'Celular', left: 4000, canPrevious: false, canNext: true });
  assert.equal(S.readPlayback({ item: { name: 'Ep', show: { name: 'Podcast' } } }).artist, 'Podcast');
  const odd = S.readPlayback({ item: { name: 'x', external_urls: { spotify: 'javascript:alert(1)' }, album: { images: [{ url: 'https://evil.test/a.png' }] } } });
  assert.deepEqual([odd.url, odd.cover], ['https://open.spotify.com/', '']);
  assert.equal(S.readPlayback(null), null);
  assert.equal(S.readPlayback({ item: null }), null);
});

test('failures map to something the user can act on', () => {
  assert.equal(S.failure(0), 'offline');
  assert.equal(S.failure(401), 'login');
  assert.equal(S.failure(404, { error: { reason: 'NO_ACTIVE_DEVICE' } }), 'idle');
  assert.equal(S.failure(429), 'wait');
  assert.equal(S.failure(403, { error: { reason: 'PREMIUM_REQUIRED' } }), 'premium');
  assert.equal(S.failure(403, { error: { message: 'Player command failed: Restriction violated', reason: 'UNKNOWN' } }), 'refused');
  assert.equal(S.failure(403, { error: { message: 'User not registered' } }), 'blocked');
  assert.equal(S.failure(502, null), 'other');
  for (const kind of ['offline', 'login', 'idle', 'wait', 'premium', 'refused', 'blocked', 'other']) assert.ok(S.MESSAGES[kind]);
});

test('playing without an active device only picks one when there is no doubt', () => {
  assert.equal(S.onlyDevice({ devices: [{ id: 'a' }, { id: 'b', is_restricted: true }] }), 'a');
  assert.equal(S.onlyDevice({ devices: [{ id: 'a' }, { id: 'b' }] }), null);
  assert.equal(S.onlyDevice({ devices: [] }), null);
});
