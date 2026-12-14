import test from 'node:test';
import assert from 'node:assert/strict';
import { filterPhotos } from './library.js';

const scenes = [
  ['Alpine escape', 'Lake trail', 'Mountain light', 'Travel journal', 'travel,landscape'],
  ['Sunday at home', 'Family afternoon', 'Together again', 'Our weekend', 'family,home'],
  ['The whole crew', 'An afternoon out', 'Old friends', 'Weekend stories', 'friends,weekend'],
  ['Forest walk', 'After the rain', 'Green horizons', 'Wildflower morning', 'nature,outdoors'],
  ['A day to celebrate', 'Birthday memories', 'Golden evening', 'The big day', 'celebration,party'],
  ['At the table', 'Coffee break', 'Sunday brunch', 'A favorite recipe', 'food,weekend'],
  ['Our little companion', 'Playtime', 'A sunny spot', 'Out for a walk', 'pets,home'],
  ['City wanderings', 'Street corners', 'Evening commute', 'Urban reflections', 'city,architecture'],
  ['The scenic route', 'On the trail', 'Into the mountains', 'A new horizon', 'adventure,outdoors'],
  ['Gallery afternoon', 'Patterns and color', 'Museum day', 'Finding inspiration', 'art,culture'],
  ['New ideas', 'Desk stories', 'Learning together', 'A project begins', 'work,learning'],
  ['Slow Sunday', 'Morning routine', 'Small discoveries', 'Just another lovely day', 'everyday,home'],
  ['Still water', 'First light', 'Time to pause', 'A peaceful evening', 'quiet,landscape'],
];

const categories = scenes.map((scene, sceneIndex) => ({ id: scene[4].split(',')[0], sceneIndex }));
const photos = categories.flatMap((category) =>
  Array.from({ length: 4 }, (_, index) => ({
    id: `${category.id}-${index + 1}`,
    title: scenes[category.sceneIndex][index],
    categoryIds: [category.id],
    takenAt: `${2024 + index % 3}-${String(1 + category.sceneIndex % 12).padStart(2, '0')}-${String(8 + index * 5).padStart(2, '0')}`,
    location: ['Manali', 'Bengaluru', 'Jaipur', 'Goa'][index],
    people: [['You', 'Aarav'], ['Meera'], ['You', 'Isha'], []][index],
    tags: scenes[category.sceneIndex][4].split(','),
    favorite: index === 0,
  }))
);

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
