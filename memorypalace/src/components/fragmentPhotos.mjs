const listeners = new Set();
let photos = [];
export const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const getPhotos = () => photos;
const notify = () => listeners.forEach(listener => listener());

export function addPhotos(categoryId, files) {
  if (!categoryId || categoryId === 'all') return 'Choose a fragment first.';
  const accepted = [];
  let rejected = 0;
  for (const file of Array.from(files)) {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type) || !file.size || file.size > 20 * 1024 * 1024) {
      rejected++;
      continue;
    }
    accepted.push({
      id: crypto.randomUUID(), src: URL.createObjectURL(file), title: file.name,
      categoryIds: [categoryId], takenAt: new Date().toISOString().slice(0, 10),
      location: 'Not specified', people: [], tags: [], favorite: false, uploaded: true,
    });
  }
  if (accepted.length) {
    photos = [...photos, ...accepted];
    notify();
  }
  return rejected ? `${rejected} file(s) skipped. Use JPG, PNG, WebP, GIF or AVIF images up to 20 MB each.` : '';
}

export function removePhoto(categoryId, id) {
  const target = photos.find(photo => photo.id === id && photo.categoryIds.includes(categoryId));
  if (!target) return;
  photos = photos.filter(photo => photo !== target);
  notify();
  URL.revokeObjectURL(target.src);
}

export function toggleUploadedFavorite(id) {
  photos = photos.map(photo => photo.id === id ? { ...photo, favorite: !photo.favorite } : photo);
  notify();
}
