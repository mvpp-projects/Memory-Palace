import { useEffect, useState, useSyncExternalStore } from 'react';
import { subscribe, getPhotos, addPhotos, removePhoto } from './fragmentPhotos.mjs';
import PhotoUploadModal from './PhotoUploadModal';
import './FragmentPhotoUploader.css';
import { subscribeCategories, getCategories, loadCategories } from '../services/categories.mjs';

const stopPropagation = event => event.stopPropagation();

export default function FragmentPhotoUploader({ categoryId, label }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadCategoryId, setUploadCategoryId] = useState(categoryId);
  const categories = useSyncExternalStore(subscribeCategories, getCategories, getCategories);
  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);
  const allPhotos = useSyncExternalStore(subscribe, getPhotos, getPhotos);
  const photos = allPhotos.filter(photo => photo.categoryIds.includes(categoryId));
  if (!categoryId || categoryId === 'all') return null;

  return (
    <div className="fragment-photo-uploader" onPointerDown={stopPropagation} onPointerUp={stopPropagation}
      onClick={stopPropagation} onDoubleClick={stopPropagation} onWheel={stopPropagation} onKeyDown={stopPropagation}>
      <div className="fragment-photo-uploader__header">
        <span className="fragment-photo-uploader__label">{label || categoryId}</span>
        <button type="button" className="fragment-photo-uploader__button" disabled={uploading} onClick={() => { setError(''); setUploadCategoryId(categoryId); setModalOpen(true); }}>{uploading ? 'Uploading...' : '+ Add photos'}</button>
      </div>
      {error && <p className="fragment-photo-uploader__error" role="alert">{error}</p>}
      <span className="fragment-photo-uploader__hint" role="status">{photos.length} uploaded {photos.length === 1 ? 'photo' : 'photos'}</span>
      {photos.length > 0 && <div className="fragment-photo-uploader__grid">
        {photos.map(photo => <div key={photo.id} className="fragment-photo-uploader__thumb">
          <img src={photo.src} alt={photo.title} />
          <button type="button" className="fragment-photo-uploader__remove" onClick={() => removePhoto(photo.id).catch(error => setError(error.message))} aria-label={`Remove ${photo.title}`}>&times;</button>
        </div>)}
      </div>}
      {modalOpen && <PhotoUploadModal categoryLabel={uploadCategoryId === 'auto' ? 'automatic categories' : categories.find(category => category.id === uploadCategoryId)?.name || label || categoryId} categoryId={uploadCategoryId} categories={categories} onCategoryChange={setUploadCategoryId} uploading={uploading} error={error} onClose={() => { if (!uploading) setModalOpen(false); }} onUpload={async files => {
        setUploading(true);
        try {
          const message = await addPhotos(uploadCategoryId, files);
          setError(message);
          if (!message) setModalOpen(false);
        }
        finally { setUploading(false); }
      }} />}
    </div>
  );
}
