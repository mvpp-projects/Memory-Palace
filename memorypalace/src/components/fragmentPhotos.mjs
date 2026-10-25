import { api } from '../services/api.mjs';

const listeners = new Set();
let photos = [];
let generation = 0;
export const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const getPhotos = () => photos;
const notify = () => listeners.forEach(listener => listener());
const asPhoto = upload => ({
  id: upload.id, src: upload.thumbnailUrl, originalSrc: upload.originalUrl, title: upload.title,
  categoryIds: [upload.categoryId], takenAt: upload.createdAt.slice(0, 10),
  location: 'Not specified', people: [], tags: [], favorite: false, uploaded: true,
});

export function clearPhotos() {
  generation++;
  photos = [];
  notify();
}

export async function loadPhotos(signal) {
  const current = generation;
  const uploads = await api('/uploads', { signal });
  if (current !== generation || signal?.aborted) return;
  // Preserve uploads that completed while the listing request was in flight.
  const merged = new Map(uploads.map(upload => [upload.id, asPhoto(upload)]));
  photos.forEach(photo => merged.set(photo.id, photo));
  photos = [...merged.values()];
  notify();
}

export async function addPhotos(categoryId, files) {
  if (!categoryId || categoryId === 'all') return 'Choose a fragment first.';
  const current = generation;
  const failures = [];
  for (const file of Array.from(files)) {
    if (current !== generation) break;
    if (!['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 20 * 1024 * 1024) {
      failures.push(`${file.name}: use JPEG or PNG images up to 20 MB.`);
      continue;
    }
    try {
      const pending = await api('/uploads', { method: 'POST', body: {
        filename: file.name, mediaType: file.type, sizeBytes: file.size, categoryId,
      } });
      if (current !== generation) break;
      const body = new FormData();
      body.append('file', file);
      const ready = await api(pending.uploadUrl.replace(/^\/api/, ''), { method: 'PUT', body });
      if (current !== generation) break;
      photos = [...photos.filter(photo => photo.id !== ready.id), asPhoto(ready)];
      notify();
    } catch (error) {
      failures.push(`${file.name}: ${error.message}`);
    }
  }
  return failures.join(' ');
}

export async function removePhoto(categoryId, id) {
  if (!photos.some(photo => photo.id === id && photo.categoryIds.includes(categoryId))) return;
  const current = generation;
  await api(`/uploads/${id}`, { method: 'DELETE' });
  if (current !== generation) return;
  photos = photos.filter(photo => photo.id !== id);
  notify();
}

export function toggleUploadedFavorite(id) {
  photos = photos.map(photo => photo.id === id ? { ...photo, favorite: !photo.favorite } : photo);
  notify();
}
