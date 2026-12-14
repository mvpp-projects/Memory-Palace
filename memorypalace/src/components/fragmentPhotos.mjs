import { api } from '../services/api.mjs';

const listeners = new Set();
let photos = [];
let generation = 0;
let revision = 0;
let listRequest = 0;
const changes = new Map();
const changed = id => changes.set(id, ++revision);
export const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const getPhotos = () => photos;
const notify = () => listeners.forEach(listener => listener());
export const asPhoto = upload => ({
  id: upload.id, src: upload.thumbnailUrl, originalSrc: upload.originalUrl, title: upload.title,
  categoryIds: upload.categoryId ? [upload.categoryId] : [], takenAt: upload.createdAt.slice(0, 10),
  location: 'Not specified', people: [], tags: [], favorite: false, uploaded: true,
  analysisStatus: upload.analysisStatus ?? 'not_requested',
  suggestedCategoryId: upload.suggestedCategoryId ?? null, autoCategory: upload.autoCategory ?? false,
});

export function clearPhotos() {
  generation++;
  changes.clear();
  photos = [];
  notify();
}

export async function loadPhotos(signal) {
  const current = generation;
  const startedAt = revision;
  const request = ++listRequest;
  const uploads = await api('/uploads', { signal });
  if (current !== generation || signal?.aborted || request !== listRequest) return;
  const existing = new Map(photos.map(photo => [photo.id, photo]));
  const merged = new Map(uploads.map(upload => [upload.id, {
    ...asPhoto(upload), favorite: existing.get(upload.id)?.favorite ?? false,
  }]));
  // Preserve mutations completed while this listing was in flight, including deletions.
  for (const [id, version] of changes) if (version > startedAt) {
    if (existing.has(id)) merged.set(id, existing.get(id));
    else merged.delete(id);
  }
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
      changed(ready.id);
      notify();
    } catch (error) {
      failures.push(`${file.name}: ${error.message}`);
    }
  }
  return failures.join(' ');
}

export async function removePhoto(id) {
  if (!id) return;
  const current = generation;
  await api(`/uploads/${id}`, { method: 'DELETE' });
  if (current !== generation) return;
  photos = photos.filter(photo => photo.id !== id);
  changed(id);
  notify();
}

export function toggleUploadedFavorite(id) {
  photos = photos.map(photo => photo.id === id ? { ...photo, favorite: !photo.favorite } : photo);
  notify();
}

export const getAnalysis = (id, signal) => api(`/uploads/${encodeURIComponent(id)}/analysis`, { signal });

export async function retryAnalysis(id) {
  const current = generation;
  await api(`/uploads/${encodeURIComponent(id)}/analysis/retry`, { method: 'POST', emptyResponse: true });
  if (current !== generation) return;
  photos = photos.map(photo => photo.id === id ? { ...photo, analysisStatus: 'queued' } : photo);
  changed(id);
  notify();
}
