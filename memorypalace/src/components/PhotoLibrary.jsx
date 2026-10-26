import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { subscribe, getPhotos, toggleUploadedFavorite, addPhotos, loadPhotos } from './fragmentPhotos.mjs';
import { categories, photos, filterPhotos } from '../data/library';
import './FragmentPhotoUploader.css';
import PhotoUploadModal from './PhotoUploadModal';

function PhotoImage({ photo, original = false }) {
  const [failed, setFailed] = useState(false);
  return failed ? <div className="photo-fallback">Photo unavailable</div>
    : <img src={original ? (photo.originalSrc || photo.src) : photo.src} alt={photo.title} loading="lazy" onError={() => setFailed(true)} />;
}

function PhotoDetails({ photo, onClose, onFavorite }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="photo-dialog" onClose={onClose} aria-labelledby="photo-detail-title">
    <button className="dialog-close" onClick={() => dialog.current.close()} autoFocus>Close</button>
    <PhotoImage photo={photo} original />
    <div className="photo-details">
      <p className="eyebrow">MEMORY DETAILS</p>
      <h2 id="photo-detail-title">{photo.title}</h2>
      <dl>
        <dt>Date taken</dt><dd>{photo.takenAt}</dd>
        <dt>Location</dt><dd>{photo.location}</dd>
        <dt>People</dt><dd>{photo.people.join(', ') || 'No people tagged'}</dd>
        <dt>Categories</dt><dd>{photo.categoryIds.map(id => categories.find(c => c.id === id).name).join(', ')}</dd>
        <dt>Tags</dt><dd>{photo.tags.join(', ')}</dd>
      </dl>
      <button aria-pressed={photo.favorite} onClick={() => onFavorite(photo.id)}>{photo.favorite ? '\u2605 Remove favorite' : '\u2606 Add to favorites'}</button>
      <p className="muted">{photo.uploaded ? 'Saved to your library. Date shown is the upload date. Favorites are currently session-only.' : 'Sample photograph with fictional demo metadata.'}</p>
    </div>
  </dialog>;
}

export default function PhotoLibrary({ categoryId, onCategoryChange, open, revealId, onOpen, onClose }) {
  const filtersRef = useRef(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadCategoryId, setUploadCategoryId] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadPhotos(controller.signal).then(() => { setLoadError(''); }).catch(error => {
      if (error.name !== 'AbortError') setLoadError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload]);
  const [sampleItems, setItems] = useState(photos);
  const uploadedPhotos = useSyncExternalStore(subscribe, getPhotos, getPhotos);
  const items = [...sampleItems, ...uploadedPhotos];
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [location, setLocation] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [selectedId, setSelectedId] = useState(null);
  const category = categories.find(c => c.id === categoryId);
  const categoryIndex = categories.findIndex(c => c.id === categoryId);
  const navigateFragment = direction => {
    const index = categoryIndex < 0
      ? (direction > 0 ? 0 : categories.length - 1)
      : (categoryIndex + direction + categories.length) % categories.length;
    onCategoryChange(categories[index].id);
  };
  const visible = filterPhotos(items, { categoryId, query, year, location, favoritesOnly, sort });
  const selected = items.find(photo => photo.id === selectedId);
  const toggleFavorite = id => uploadedPhotos.some(photo => photo.id === id) ? toggleUploadedFavorite(id) : setItems(current => current.map(photo => photo.id === id ? { ...photo, favorite: !photo.favorite } : photo));
  const clearFilters = () => { setQuery(''); setYear(''); setLocation(''); setFavoritesOnly(false); };
  const startUpload = () => {
    setUploadError('');
    setUploadCategoryId(categoryId === 'all' ? '' : categoryId);
    setUploadModalOpen(true);
  };

  return <>
    <section className="photo-library memory-collection" aria-label="Fragment memories" hidden={!open} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
    <button className="collection-close" onClick={onClose} aria-label="Close memories">Close <span aria-hidden="true">&times;</span></button>
    <header className="library-heading">
      <p className="eyebrow">FRAGMENT / COLLECTION</p>
      <h1>{category?.name ?? 'All memories'}</h1>
      <p className="muted">{category?.description ?? 'A place for every moment. A fragment for every story.'}</p>
      <button type="button" className="fragment-photo-uploader__button" disabled={uploading} onClick={startUpload}>{uploading ? 'Uploading...' : '+ Add photos'}</button>
      {!category && <p className="fragment-photo-uploader__hint">Choose a fragment in Filters to add photos.</p>}
      {loading && <p role="status">Loading your images...</p>}
      {loadError && <p role="alert">{loadError} <button onClick={() => { setLoading(true); setReload(value => value + 1); }}>Retry</button></p>}
      {uploadError && <p className="fragment-photo-uploader__error" role="alert">{uploadError}</p>}
    </header>
    <nav className="collection-navigation" aria-label="Browse fragments">
      <button type="button" onClick={() => navigateFragment(-1)} aria-label="Previous fragment"><span aria-hidden="true">&larr;</span> Previous</button>
      <span>{categoryIndex < 0 ? 'All fragments' : `${categoryIndex + 1} / ${categories.length}`}</span>
      <button type="button" onClick={() => navigateFragment(1)} aria-label="Next fragment">Next <span aria-hidden="true">&rarr;</span></button>
    </nav>
    <div className="results-summary" role="status">{visible.length} {visible.length === 1 ? 'memory' : 'memories'}{category ? ` in ${category.name}` : ' in your collection'}</div>
    <div className="photo-grid" key={`${categoryId}-${revealId}`}>
      {visible.map(photo => <article className="photo-card" key={photo.id}>
        <button className="photo-open" onClick={() => setSelectedId(photo.id)} aria-label={`Open ${photo.title}`}>
          <PhotoImage photo={photo} /><span className="photo-caption"><strong>{photo.title}</strong><small>{photo.location}  /  {photo.takenAt}</small></span>
        </button>
        <button className="favorite-button" aria-label={`${photo.favorite ? 'Unfavorite' : 'Favorite'} ${photo.title}`} aria-pressed={photo.favorite} onClick={() => toggleFavorite(photo.id)}>{photo.favorite ? '\u2605' : '\u2606'}</button>
      </article>)}
    </div>
    {!visible.length && <div className="empty-state"><h2>No memories found</h2><p>Try another search, clear your filters, or choose a different fragment.</p><button onClick={clearFilters}>Reset filters</button></div>}
    </section>
    <footer className="memory-toolbar" aria-label="Memory filters">
      <button className="collection-toggle" aria-expanded={open} onClick={open ? onClose : onOpen}>{open ? 'Hide memories' : 'View memories'}</button>
      <button type="button" className="fragment-photo-uploader__button" disabled={uploading} onClick={startUpload}>{uploading ? 'Uploading...' : '+ Add photos'}</button>
      <span className="toolbar-divider" aria-hidden="true" />
      <details ref={filtersRef} className="toolbar-filters" onKeyDown={e => {
        if (e.key === 'Escape') {
          e.currentTarget.open = false;
          e.currentTarget.querySelector('summary').focus();
        }
      }}>
        <summary>Filters{(query || year || location || favoritesOnly || categoryId !== 'all' || sort !== 'newest') && <span className="filters-indicator" aria-label="Filters applied" />}</summary>
    <div className="library-filters">
      <label>Search memories<input type="search" placeholder="Try Manali, Aarav, outdoors..." value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label>Fragment<select value={categoryId} onChange={e => onCategoryChange(e.target.value)}>
        <option value="all">All memories  /  {items.length}</option>
        {categories.map(c => <option key={c.id} value={c.id}>{c.name}  /  {items.filter(p => p.categoryIds.includes(c.id)).length}</option>)}
      </select></label>
      <div className="filter-row">
        <label>Year<select value={year} onChange={e => setYear(e.target.value)}><option value="">Any year</option>{[...new Set(items.map(p => p.takenAt.slice(0, 4)))].sort().reverse().map(y => <option key={y}>{y}</option>)}</select></label>
        <label>Location<select value={location} onChange={e => setLocation(e.target.value)}><option value="">Anywhere</option>{[...new Set(items.map(p => p.location))].sort().map(place => <option key={place}>{place}</option>)}</select></label>
        <label>Sort<select value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A-Z</option></select></label>
      </div>
      <div className="filter-actions">
        <label className="checkbox-label"><input type="checkbox" checked={favoritesOnly} onChange={e => setFavoritesOnly(e.target.checked)} /> Favorites only</label>
        <button onClick={clearFilters}>Reset filters</button>
      </div>
    </div>
      </details>
    </footer>
    {selected && <PhotoDetails photo={selected} onClose={() => setSelectedId(null)} onFavorite={toggleFavorite} />}
    {uploadModalOpen && <PhotoUploadModal categoryLabel={categories.find(item => item.id === uploadCategoryId)?.name || 'a fragment'} categoryId={uploadCategoryId} categories={categories} onCategoryChange={setUploadCategoryId} uploading={uploading} error={uploadError} onClose={() => { if (!uploading) setUploadModalOpen(false); }} onUpload={async files => {
      if (!uploadCategoryId) { setUploadError('Choose a fragment for these photos.'); return; }
      setUploading(true);
      onOpen();
      try {
        const error = await addPhotos(uploadCategoryId, files);
        setUploadError(error);
        clearFilters();
        if (!error) setUploadModalOpen(false);
      } finally { setUploading(false); }
    }} />}
  </>;
}
