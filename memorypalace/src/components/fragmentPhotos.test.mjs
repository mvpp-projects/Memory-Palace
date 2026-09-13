import test from 'node:test';
import assert from 'node:assert/strict';
import { addPhotos, getPhotos, removePhoto, subscribe, toggleUploadedFavorite } from './fragmentPhotos.mjs';

test('uploads stay scoped, reject invalid files, and release removed URLs', () => {
  const empty = getPhotos();
  assert.equal(getPhotos(), empty);
  let notifications = 0;
  const unsubscribe = subscribe(() => notifications++);
  const file = new File(['photo'], 'memory.png', { type: 'image/png' });
  assert.equal(addPhotos('travel', [file]), '');
  const photo = getPhotos()[0];
  assert.deepEqual(photo.categoryIds, ['travel']);
  assert.equal(photo.title, 'memory.png');
  assert.match(photo.src, /^blob:/);
  assert.match(addPhotos('travel', [new File(['text'], 'bad.txt', { type: 'text/plain' })]), /skipped/);
  assert.equal(getPhotos().length, 1);
  toggleUploadedFavorite(photo.id);
  assert.equal(getPhotos()[0].favorite, true);
  removePhoto('family', photo.id);
  assert.equal(getPhotos().length, 1);
  removePhoto('travel', photo.id);
  assert.equal(getPhotos().length, 0);
  assert.equal(notifications, 3);
  unsubscribe();
});
