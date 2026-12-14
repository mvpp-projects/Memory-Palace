import test from 'node:test';
import assert from 'node:assert/strict';
import { searchImages, searchPhotos } from './imageSearch.mjs';
import { filterPhotos } from '../data/library.js';

test('semantic search encodes natural language and forwards cancellation and session credentials', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    const url = new URL(path, 'http://localhost');
    assert.equal(url.pathname, '/api/uploads/search');
    assert.equal(url.searchParams.get('q'), 'trees & cafés?');
    assert.equal(url.searchParams.get('limit'), '100');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.credentials, 'same-origin');
    return Response.json({ results: [], totalMatches: 0 });
  });
  assert.deepEqual(await searchImages(' trees & cafés? ', controller.signal), { results: [], totalMatches: 0 });
});

test('cancelled and expired-session searches propagate to the UI', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new DOMException('Cancelled', 'AbortError'); });
  await assert.rejects(searchImages('trees'), { name: 'AbortError' });
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  await assert.rejects(searchImages('trees'), { status: 401 });
});

test('results retain semantic rank, support unknown categories and preserve local favorites', () => {
  const hits = [
    { id: 'one', title: 'Older match', categoryId: 'woodland', createdAt: '2024-01-01T00:00:00Z', thumbnailUrl: '/one/thumb', originalUrl: '/one/original', snippet: 'A forest path', score: .8 },
    { id: 'two', title: 'Newer match', categoryId: 'nature', createdAt: '2026-01-01T00:00:00Z', thumbnailUrl: '/two/thumb', originalUrl: '/two/original', snippet: 'Trees', score: .5 },
  ];
  const photos = searchPhotos(hits, [{ id: 'one', favorite: true }]);
  assert.equal(photos[0].favorite, true);
  assert.equal(photos[0].originalSrc, '/one/original');
  assert.equal(photos[0].snippet, 'A forest path');
  assert.deepEqual(filterPhotos(photos, { sort: 'relevance' }).map(p => p.id), ['one', 'two']);
  assert.deepEqual(filterPhotos(photos, { sort: 'newest' }).map(p => p.id), ['two', 'one']);
  assert.deepEqual(filterPhotos(photos, { favoritesOnly: true }).map(p => p.id), ['one']);
  assert.deepEqual(filterPhotos(photos, { categoryId: 'nature' }).map(p => p.id), ['two']);
  const refreshed = searchPhotos(hits, [{ ...photos[0], categoryIds: ['forest'], autoCategory: true, analysisStatus: 'complete' }]);
  assert.deepEqual(refreshed[0].categoryIds, ['forest']);
  assert.equal(refreshed[0].autoCategory, true);
  assert.equal(refreshed[0].analysisStatus, 'complete');
  assert.equal(refreshed[0].score, .8);
});
