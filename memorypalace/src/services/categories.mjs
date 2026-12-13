import { api } from './api.mjs';

let categories = [];
let generation = 0;
let requestId = 0;
const listeners = new Set();
const notify = () => listeners.forEach(listener => listener());

export const getCategories = () => categories;
export const subscribeCategories = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function clearCategories() {
  generation++;
  categories = [];
  notify();
}

export async function loadCategories(signal) {
  const started = generation;
  const request = ++requestId;
  const result = await api('/uploads/categories', { signal });
  if (started !== generation || request !== requestId || signal?.aborted) return;
  if (!Array.isArray(result) || result.some(category => !category || typeof category.id !== 'string'
    || !category.id.trim() || typeof category.name !== 'string' || typeof category.description !== 'string')) {
    throw new Error('The server returned an invalid category list. Please refresh.');
  }
  categories = result;
  notify();
}
