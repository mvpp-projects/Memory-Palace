import test from 'node:test';
import assert from 'node:assert/strict';
import { fragmentIndex } from './fragmentPicking.mjs';

const views = [{ name: 'Brain_Part_04.001_cell115' }, { name: 'Brain_Part_04001_cell009' }];
test('matches exported fragment names with stripped punctuation', () => {
  assert.equal(fragmentIndex({ name: 'Brain_Part_04001_cell115' }, views), 0);
  assert.equal(fragmentIndex({ name: 'Brain_Part_04001_cell009' }, views), 1);
});
test('resolves nested meshes to their fragment', () => {
  assert.equal(fragmentIndex({ name: 'mesh', parent: { name: 'Brain_Part_04.001_cell115' } }, views), 0);
});
test('ignores passive objects and invisible fragment hierarchies', () => {
  assert.equal(fragmentIndex({ name: 'unrelated' }, views), -1);
  assert.equal(fragmentIndex({ name: views[0].name, visible: false }, views), -1);
  assert.equal(fragmentIndex({ name: views[0].name, parent: { name: 'hidden', visible: false } }, views), -1);
});
