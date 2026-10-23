import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api.mjs';

test('mutation obtains a CSRF token and sends session credentials', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return Response.json(url.endsWith('/csrf') ? { token: 'masked-token' } : { email: 'a@example.com' });
  });
  await api('/auth/login', { method: 'POST', body: { email: 'a@example.com', password: 'example' } });
  assert.equal(calls[0].url, '/api/auth/csrf');
  assert.equal(calls[1].options.headers['X-CSRF-TOKEN'], 'masked-token');
  assert.equal(calls[1].options.credentials, 'same-origin');
});

test('unauthenticated responses retain status for session restoration', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  await assert.rejects(api('/users/me'), error => error.status === 401);
});

test('HTML fallback cannot be mistaken for an authenticated API response', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }));
  await assert.rejects(api('/users/me'), /API is unavailable/);
});


test('multipart uploads preserve FormData and let the browser set the boundary', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return Response.json(url.endsWith('/csrf') ? { token: 'token' } : { status: 'ready' });
  });
  const body = new FormData();
  body.append('file', new Blob(['image'], { type: 'image/png' }), 'a.png');
  await api('/uploads/id/content', { method: 'PUT', body });
  assert.equal(calls[1].options.body, body);
  assert.equal(calls[1].options.headers['Content-Type'], undefined);
  assert.equal(calls[1].options.headers['X-CSRF-TOKEN'], 'token');
});
