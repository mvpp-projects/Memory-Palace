import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, photos, filterPhotos } from './library.js';

test('fixtures have unique IDs and four valid photos per category', () => {
  assert.equal(categories.length, 13);
  assert.equal(photos.length, 52);
  assert.equal(new Set(photos.map(p => p.id)).size, photos.length);
  for (const category of categories) {
    assert.equal(filterPhotos(photos, { categoryId: category.id }).length, 4);
  }
  assert.ok(photos.every(p => p.categoryIds.every(id => categories.some(c => c.id === id))));
});

test('combines category, search terms, year, location and favorite filters', () => {
  assert.deepEqual(filterPhotos(photos, {
    categoryId: 'travel', query: '  AARAV   landscape ', year: '2024',
    location: 'Manali', favoritesOnly: true,
  }).map(p => p.id), ['travel-1']);
});

test('search includes category names and supports multi-category photos', () => {
  const sample = { ...photos[0], categoryIds: ['travel', 'nature'] };
  assert.equal(filterPhotos([sample], { categoryId: 'nature', query: 'nature' }).length, 1);
  assert.equal(filterPhotos(photos, { query: 'art culture' }).length, 4);
});

test('contradictory filters and unknown searches return no results', () => {
  assert.equal(filterPhotos(photos, { year: '2025', location: 'Manali' }).length, 0);
  assert.equal(filterPhotos(photos, { query: 'unfindable' }).length, 0);
});

test('sort orders work without mutating the collection', () => {
  const original = photos.map(p => p.id);
  for (const sort of ['newest', 'oldest', 'title']) {
    const result = filterPhotos(photos, { sort });
    for (let i = 1; i < result.length; i++) {
      const previous = result[i - 1];
      const current = result[i];
      assert.ok(sort === 'title' ? previous.title.localeCompare(current.title) <= 0
        : sort === 'oldest' ? previous.takenAt <= current.takenAt : previous.takenAt >= current.takenAt);
    }
  }
  assert.deepEqual(photos.map(p => p.id), original);
});
