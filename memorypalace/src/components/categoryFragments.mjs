// The model contains 13 navigable fragments followed by its overview camera.
export const FRAGMENT_COUNT = 13;
export const OVERVIEW_INDEX = FRAGMENT_COUNT;

export function assignCategoryFragments(previous, categories) {
  const ids = new Set(categories.map(category => category.id));
  const slots = Array.from({ length: FRAGMENT_COUNT }, (_, index) =>
    ids.has(previous[index]) ? previous[index] : null);
  const assigned = new Set(slots.filter(Boolean));
  for (const category of categories) {
    if (assigned.has(category.id)) continue;
    const free = slots.indexOf(null);
    if (free < 0) break;
    slots[free] = category.id;
    assigned.add(category.id);
  }
  return slots;
}

export function categoryViewIndex(categoryId, slots) {
  const index = slots.indexOf(categoryId);
  return index < 0 ? OVERVIEW_INDEX : index;
}

export function categoryForView(view, slots, categories) {
  const id = view.categoryId ?? slots[view.index];
  return categories.some(category => category.id === id) ? id : 'all';
}
