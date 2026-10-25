import { useRef, useState, useSyncExternalStore } from 'react';
import { subscribe, getPhotos, addPhotos, removePhoto } from './fragmentPhotos.mjs';
import './FragmentPhotoUploader.css';

const stopPropagation = event => event.stopPropagation();

export default function FragmentPhotoUploader({ categoryId, label }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const allPhotos = useSyncExternalStore(subscribe, getPhotos, getPhotos);
  const photos = allPhotos.filter(photo => photo.categoryIds.includes(categoryId));
  if (!categoryId || categoryId === 'all') return null;

  return (
    <div className="fragment-photo-uploader" onPointerDown={stopPropagation} onPointerUp={stopPropagation}
      onClick={stopPropagation} onDoubleClick={stopPropagation} onWheel={stopPropagation} onKeyDown={stopPropagation}>
      <div className="fragment-photo-uploader__header">
        <span className="fragment-photo-uploader__label">{label || categoryId}</span>
        <button type="button" className="fragment-photo-uploader__button" disabled={uploading} onClick={() => inputRef.current?.click()}>{uploading ? 'Uploading...' : '+ Add photos'}</button>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png" multiple
          aria-label={`Add photos to ${label || categoryId}`} className="fragment-photo-uploader__input"
          onChange={async event => {
            const files = Array.from(event.target.files || []);
            event.target.value = '';
            if (!files.length || uploading) return;
            setUploading(true);
            try { setError(await addPhotos(categoryId, files)); }
            finally { setUploading(false); }
          }} />
      </div>
      {error && <p className="fragment-photo-uploader__error" role="alert">{error}</p>}
      <span className="fragment-photo-uploader__hint" role="status">{photos.length} uploaded {photos.length === 1 ? 'photo' : 'photos'}</span>
      {photos.length > 0 && <div className="fragment-photo-uploader__grid">
        {photos.map(photo => <div key={photo.id} className="fragment-photo-uploader__thumb">
          <img src={photo.src} alt={photo.title} />
          <button type="button" className="fragment-photo-uploader__remove" onClick={() => removePhoto(categoryId, photo.id).catch(error => setError(error.message))} aria-label={`Remove ${photo.title}`}>&times;</button>
        </div>)}
      </div>}
    </div>
  );
}
