import { useEffect, useRef, useState } from 'react';
import './PhotoUploadModal.css';

export default function PhotoUploadModal({ categoryLabel, categoryId, categories, onCategoryChange, uploading, error, onClose, onUpload }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  const addFiles = selected => {
    const images = Array.from(selected || []).filter(file => file.type.startsWith('image/'));
    setFiles(current => [...current, ...images.filter(file => !current.some(existing => existing.name === file.name && existing.size === file.size))]);
  };

  return <dialog ref={dialog} className="photo-upload-dialog" aria-labelledby="photo-upload-title" onCancel={event => { event.preventDefault(); if (!uploading) onClose(); }}>
    <div className="photo-upload-dialog__content">
      <button type="button" className="photo-upload-dialog__close" aria-label="Close upload dialog" disabled={uploading} onClick={onClose}>&times;</button>
      <p className="eyebrow">ADD TO {categoryLabel}</p>
      <h2 id="photo-upload-title">Upload photos</h2>
      <p className="photo-upload-dialog__copy">Drop your images here, or choose them from your device.</p>
      {categories && <label className="photo-upload-dialog__category">Save to fragment
        <select value={categoryId} disabled={uploading} onChange={event => onCategoryChange(event.target.value)}>
          <option value="">Choose a fragment</option>
          <option value="auto">Choose automatically</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>}
      {categoryId === 'auto' && <p className="photo-upload-dialog__copy">Your photos will be grouped into categories after analysis finishes.</p>}
      <button type="button" className={`photo-upload-dialog__dropzone${dragging ? ' is-dragging' : ''}`} disabled={uploading}
        onClick={() => input.current?.click()}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}>
        <span className="photo-upload-dialog__drop-icon" aria-hidden="true">＋</span>
        <strong>Drag and drop images</strong>
        <span>or browse files · JPEG or PNG, up to 20 MB each</span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png" multiple hidden onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
      {files.length > 0 && <ul className="photo-upload-dialog__files" aria-label="Selected images">
        {files.map((file, index) => <li key={`${file.name}-${file.size}-${index}`}><span>{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} disabled={uploading} onClick={() => setFiles(current => current.filter((_, i) => i !== index))}>&times;</button></li>)}
      </ul>}
      {error && <p className="photo-upload-dialog__error" role="alert">{error}</p>}
      <div className="photo-upload-dialog__actions">
        <button type="button" className="photo-upload-dialog__cancel" disabled={uploading} onClick={onClose}>Cancel</button>
        <button type="button" className="photo-upload-dialog__submit" disabled={!files.length || uploading || (categories && !categoryId)} onClick={() => onUpload(files)}>{uploading ? 'Uploading…' : `Upload ${files.length || ''} ${files.length === 1 ? 'photo' : 'photos'}`}</button>
      </div>
    </div>
  </dialog>;
}
