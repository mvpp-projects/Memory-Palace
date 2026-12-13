import { api } from './api.mjs';
import { asPhoto } from '../components/fragmentPhotos.mjs';

export async function searchImages(query, signal) {
  const params = new URLSearchParams({ q: query.trim(), limit: '100' });
  return api(`/uploads/search?${params}`, { signal });
}

export function searchPhotos(hits, uploaded) {
  const existing = new Map(uploaded.map(photo => [photo.id, photo]));
  return hits.map(hit => ({
    ...asPhoto(hit),
    ...(existing.has(hit.id) ? existing.get(hit.id) : {}),
    favorite: existing.get(hit.id)?.favorite ?? hit.favorite ?? false,
    snippet: hit.snippet,
    score: hit.score,
  }));
}
