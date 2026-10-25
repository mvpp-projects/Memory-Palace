import test from 'node:test';
import assert from 'node:assert/strict';
import { addPhotos, getPhotos, clearPhotos, loadPhotos, removePhoto } from './fragmentPhotos.mjs';

const ready = { id: 'upload-1', title: 'a.png', categoryId: 'travel', createdAt: '2026-10-25T10:00:00Z', thumbnailUrl: '/api/uploads/upload-1/thumbnail', originalUrl: '/api/uploads/upload-1/original' };
const file = () => new File(['image'], 'a.png', { type: 'image/png' });

test('uploads bytes only after initiation and stores server image URLs', async t => {
  clearPhotos();
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url);
    if (url.endsWith('/csrf')) return Response.json({ token: 'token' });
    if (url === '/api/uploads') return Response.json({ uploadUrl: '/api/uploads/upload-1/content' });
    assert.ok(options.body instanceof FormData);
    return Response.json(ready);
  });
  assert.equal(await addPhotos('travel', [file()]), '');
  assert.deepEqual(calls, ['/api/auth/csrf', '/api/uploads', '/api/auth/csrf', '/api/uploads/upload-1/content']);
  assert.equal(getPhotos()[0].src, ready.thumbnailUrl);
  assert.equal(getPhotos()[0].originalSrc, ready.originalUrl);
});

test('restores saved images and removes them only after successful deletion', async t => {
  clearPhotos();
  let failDelete = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/csrf')) return Response.json({ token: 'token' });
    if (options.method === 'DELETE') return new Response(null, { status: failDelete ? 500 : 204 });
    return Response.json([ready]);
  });
  await loadPhotos();
  await assert.rejects(removePhoto('travel', ready.id));
  assert.equal(getPhotos().length, 1);
  failDelete = false;
  await removePhoto('travel', ready.id);
  assert.equal(getPhotos().length, 0);
});

test('a response arriving after logout does not repopulate the library', async t => {
  clearPhotos();
  let finish;
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { finish = resolve; }));
  const loading = loadPhotos();
  clearPhotos();
  finish(Response.json([ready]));
  await loading;
  assert.equal(getPhotos().length, 0);
});

test('rejects unsupported formats before requesting an upload', async t => {
  clearPhotos();
  const fetchMock = t.mock.method(globalThis, 'fetch');
  const error = await addPhotos('travel', [new File(['image'], 'a.svg', { type: 'image/svg+xml' })]);
  assert.match(error, /JPEG or PNG/);
  assert.equal(fetchMock.mock.callCount(), 0);
});
