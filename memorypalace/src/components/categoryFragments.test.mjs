import test from 'node:test';
import assert from 'node:assert/strict';
import { assignCategoryFragments, categoryViewIndex, categoryForView, FRAGMENT_COUNT, OVERVIEW_INDEX } from './categoryFragments.mjs';

test('empty and unassigned fragments resolve to all memories', () => {
  const slots = assignCategoryFragments([], []);
  assert.equal(slots.length, FRAGMENT_COUNT);
  assert.equal(categoryForView({ index: 0 }, slots, []), 'all');
  assert.equal(categoryViewIndex('all', slots), OVERVIEW_INDEX);
});

test('existing category slots survive sorting and insertion during refresh', () => {
  const initial = [{ id: 'party' }, { id: 'woodland' }];
  const first = assignCategoryFragments([], initial);
  const updated = [{ id: 'beach' }, ...initial.toReversed()];
  const slots = assignCategoryFragments(first, updated);
  assert.equal(categoryViewIndex('party', slots), categoryViewIndex('party', first));
  assert.equal(categoryViewIndex('woodland', slots), categoryViewIndex('woodland', first));
  assert.equal(categoryViewIndex('beach', slots), 2);
  assert.equal(categoryForView({ index: 0 }, slots, updated), 'party');
});

test('removed categories release their slot without moving other categories', () => {
  const first = assignCategoryFragments([], [{ id: 'party' }, { id: 'woodland' }]);
  const updated = [{ id: 'picnic' }, { id: 'woodland' }];
  const slots = assignCategoryFragments(first, updated);
  assert.equal(slots[0], 'picnic');
  assert.equal(slots[1], 'woodland');
  assert.equal(categoryForView({ index: 0, categoryId: 'party' }, slots, updated), 'all');
});

test('overflow selections retain their identity when the camera moves to overview', () => {
  const categories = Array.from({ length: 20 }, (_, index) => ({ id: `category-${index}` }));
  const slots = assignCategoryFragments([], categories);
  assert.equal(categoryViewIndex('category-19', slots), OVERVIEW_INDEX);
  assert.equal(categoryForView({ index: OVERVIEW_INDEX, categoryId: 'category-19' }, slots, categories), 'category-19');
  assert.equal(categoryForView({ index: OVERVIEW_INDEX }, slots, categories), 'all');
});
