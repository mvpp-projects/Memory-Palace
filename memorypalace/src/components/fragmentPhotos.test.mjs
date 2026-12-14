import test from 'node:test';
import assert from 'node:assert/strict';
import { addPhotos, getPhotos, clearPhotos, loadPhotos, removePhoto, toggleUploadedFavorite, retryAnalysis, getAnalysis } from './fragmentPhotos.mjs';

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
  await assert.rejects(removePhoto(ready.id));
  assert.equal(getPhotos().length, 1);
  failDelete = false;
  await removePhoto(ready.id);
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

test('automatic uploads retain analysis state and refresh replaces category while preserving favorites', async t => {
  clearPhotos();
  const queued = { ...ready, categoryId: '', autoCategory: true, analysisStatus: 'queued' };
  const complete = { ...queued, categoryId: 'woodland', suggestedCategoryId: 'woodland', analysisStatus: 'complete' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/csrf')) return Response.json({ token: 'token' });
    if (options.method === 'POST') {
      assert.equal(JSON.parse(options.body).categoryId, 'auto');
      return Response.json({ uploadUrl: '/api/uploads/upload-1/content' });
    }
    if (options.method === 'PUT') return Response.json(queued);
    return Response.json([complete]);
  });
  assert.equal(await addPhotos('auto', [file()]), '');
  assert.equal(getPhotos()[0].analysisStatus, 'queued');
  assert.deepEqual(getPhotos()[0].categoryIds, []);
  toggleUploadedFavorite(ready.id);
  await loadPhotos();
  assert.deepEqual(getPhotos()[0].categoryIds, ['woodland']);
  assert.equal(getPhotos()[0].analysisStatus, 'complete');
  assert.equal(getPhotos()[0].autoCategory, true);
  assert.equal(getPhotos()[0].favorite, true);
});

test('stale listing cannot resurrect an image deleted while the request was running', async t => {
  clearPhotos();
  let finish;
  let defer = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/csrf')) return Response.json({ token: 'token' });
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    if (defer) return new Promise(resolve => { finish = resolve; });
    return Response.json([ready]);
  });
  await loadPhotos();
  defer = true;
  const listing = loadPhotos();
  await removePhoto(ready.id);
  finish(Response.json([ready]));
  await listing;
  assert.equal(getPhotos().length, 0);
});

test('retry supports empty 202 response, sends CSRF and updates queued state', async t => {
  clearPhotos();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/csrf')) return Response.json({ token: 'token' });
    if (url.endsWith('/analysis/retry')) {
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['X-CSRF-TOKEN'], 'token');
      return new Response(null, { status: 202 });
    }
    if (url.endsWith('/analysis')) return Response.json({ status: 'queued', output: null });
    return Response.json([{ ...ready, analysisStatus: 'failed' }]);
  });
  await loadPhotos();
  await retryAnalysis(ready.id);
  assert.equal(getPhotos()[0].analysisStatus, 'queued');
  assert.equal((await getAnalysis(ready.id)).status, 'queued');
});

test('newer listing wins over late older responses and server deletions are removed', async t => {
  clearPhotos();
  let finish;
  let calls = 0;
  t.mock.method(globalThis, 'fetch', () => ++calls === 1
    ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(Response.json([])));
  const older = loadPhotos();
  await loadPhotos();
  finish(Response.json([ready]));
  await older;
  assert.equal(getPhotos().length, 0);
});
