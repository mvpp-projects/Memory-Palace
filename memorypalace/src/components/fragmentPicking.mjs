export const normalizeFragmentName = name => name.replace(/\./g, '');

export function fragmentIndex(object, views) {
  let current = object;
  let index = -1;
  while (current) {
    if (current.visible === false) return -1;
    if (index < 0) index = views.findIndex(view => normalizeFragmentName(view.name) === normalizeFragmentName(current.name));
    current = current.parent;
  }
  return index;
}
