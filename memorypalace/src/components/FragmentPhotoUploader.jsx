import { useRef, useSyncExternalStore } from 'react';
import './FragmentPhotoUploader.css';

/*
  Self-contained photo store, keyed by category/fragment id.
  Lives outside React so photos survive this component unmounting
  and remounting as the user switches between fragments — no
  backend, no Context provider setup needed elsewhere in the app.
*/
const store = new Map(); // categoryId -> [{ id, url, name }]
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getPhotos(categoryId) {
  return store.get(categoryId) || [];
}

function addPhotos(categoryId, fileList) {
  const existing = store.get(categoryId) || [];
  const added = Array.from(fileList).map((file) => ({
    id: `${categoryId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    url: URL.createObjectURL(file),
    name: file.name,
  }));
  store.set(categoryId, [...existing, ...added]);
  notify();
}

function removePhoto(categoryId, id) {
  const existing = store.get(categoryId) || [];
  const target = existing.find((p) => p.id === id);
  if (target) URL.revokeObjectURL(target.url);
  store.set(categoryId, existing.filter((p) => p.id !== id));
  notify();
}

/*
  Usage: <FragmentPhotoUploader categoryId="travel" label="Travel" />
  Render one wherever the currently-selected fragment's UI lives.
  Each distinct categoryId gets its own independent photo list.
*/
export default function FragmentPhotoUploader({ categoryId, label }) {
  const inputRef = useRef(null);

  // Re-renders this component whenever addPhotos/removePhoto fires,
  // for this categoryId's data specifically.
  const photos = useSyncExternalStore(subscribe, () => getPhotos(categoryId));

  if (!categoryId) return null;

  return (
    <div className="fragment-photo-uploader">
      <div className="fragment-photo-uploader__header">
        <span className="fragment-photo-uploader__label">{label || categoryId}</span>
        <button
          type="button"
          className="fragment-photo-uploader__button"
          onClick={() => inputRef.current?.click()}
        >
          + Add photos
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="fragment-photo-uploader__input"
          onChange={(e) => {
            if (e.target.files?.length) addPhotos(categoryId, e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {photos.length > 0 && (
        <div className="fragment-photo-uploader__grid">
          {photos.map((photo) => (
            <div key={photo.id} className="fragment-photo-uploader__thumb">
              <img src={photo.url} alt={photo.name} />
              <button
                type="button"
                className="fragment-photo-uploader__remove"
                onClick={() => removePhoto(categoryId, photo.id)}
                aria-label={`Remove ${photo.name}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}