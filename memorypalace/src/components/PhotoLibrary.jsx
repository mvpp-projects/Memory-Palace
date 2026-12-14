import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { subscribe, getPhotos, toggleUploadedFavorite, addPhotos, loadPhotos, removePhoto } from './fragmentPhotos.mjs';
import { filterPhotos } from '../data/library';
import { loadCategories } from '../services/categories.mjs';
import './FragmentPhotoUploader.css';
import PhotoUploadModal from './PhotoUploadModal';
import { searchImages, searchPhotos } from '../services/imageSearch.mjs';
import PhotoAnalysis from './PhotoAnalysis';

function PhotoImage({ photo, original = false }) {
  const [failed, setFailed] = useState(false);
  return failed ? <div className="photo-fallback">Photo unavailable</div>
    : <img src={original ? (photo.originalSrc || photo.src) : photo.src} alt={photo.title} loading="lazy" onError={() => setFailed(true)} />;
}

function PhotoDetails({ photo, categories, onClose, onFavorite, onDelete }) {
  const dialog = useRef(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="photo-dialog" onClose={onClose} aria-labelledby="photo-detail-title">
    <button className="dialog-close" aria-label="Close photo details" onClick={() => dialog.current.close()} autoFocus>&times;</button>
    <PhotoImage photo={photo} original />
    <div className="photo-details">
      <p className="eyebrow">MEMORY DETAILS</p>
      <h2 id="photo-detail-title">{photo.title}</h2>
      <dl>
        <dt>{photo.uploaded ? 'Uploaded' : 'Date taken'}</dt><dd>{photo.takenAt}</dd>
        <dt>Location</dt><dd>{photo.location}</dd>
        <dt>People</dt><dd>{photo.people.join(', ') || 'No people tagged'}</dd>
        <dt>Categories</dt><dd>{photo.categoryIds.map(id => categories.find(c => c.id === id)?.name ?? id).join(', ') || 'Not categorized yet'}</dd>
        <dt>Tags</dt><dd>{photo.tags.join(', ')}</dd>
      </dl>
      {photo.snippet && <p className="search-context">{photo.snippet}</p>}
      <button className="memory-button" aria-pressed={photo.favorite} onClick={() => onFavorite(photo.id)}>{photo.favorite ? '★ Remove favorite' : '☆ Add to favorites'}</button>
      <p className="muted">Saved to your library. Date shown is the upload date. Favorites are currently session-only.</p>
      {photo.uploaded && <>
        <div className="photo-actions"><a className="memory-button" href={photo.originalSrc} download={photo.title}>Download original</a><a className="memory-button" href={photo.src} download={`${photo.id}-thumbnail.png`}>Download thumbnail</a></div>
        <PhotoAnalysis key={photo.id} photo={photo} />
        {error && <p role="alert">{error}</p>}
        {confirmDelete ? <div className="delete-confirmation"><p>Delete this photo from your library? It will no longer appear in search or fragments.</p><div className="photo-actions"><button disabled={deleting} onClick={async () => {
          setDeleting(true); setError('');
          try { await onDelete(photo); }
          catch (e) { setError(e.message); setDeleting(false); }
        }} className="memory-button memory-button--danger">{deleting ? 'Deleting...' : 'Confirm delete'}</button><button className="memory-button" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button></div></div>
          : <div className="photo-delete"><button className="memory-button memory-button--danger" onClick={() => setConfirmDelete(true)}>Delete photo</button></div>}
      </>}
    </div>
  </dialog>;
}

export default function PhotoLibrary({ active = true, categories = [], categoryId, onCategoryChange, open, revealId, onOpen, onClose }) {
  const filtersRef = useRef(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadCategoryId, setUploadCategoryId] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [categoryError, setCategoryError] = useState('');
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    loadPhotos(controller.signal).then(() => { setLoadError(''); }).catch(error => {
      if (error.name !== 'AbortError') setLoadError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload]);
  const uploadedPhotos = useSyncExternalStore(subscribe, getPhotos, getPhotos);
  // Refresh the catalog after uploads, deletions, or analysis moves an image.
  const categorySignature = JSON.stringify([...new Set(uploadedPhotos.flatMap(photo => photo.categoryIds))].sort());
  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal).then(() => {
      if (!controller.signal.aborted) setCategoryError('');
    }).catch(error => {
      if (!controller.signal.aborted) setCategoryError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setCategoriesLoading(false); });
    return () => controller.abort();
  }, [categorySignature, reload]);
  const hasPendingAnalysis = uploadedPhotos.some(photo => ['queued', 'running'].includes(photo.analysisStatus));
  useEffect(() => {
    if (!active || !hasPendingAnalysis) return;
    const controller = new AbortController();
    let timer;
    const refresh = async () => {
      try {
        if (document.visibilityState !== 'hidden') { await loadPhotos(controller.signal); if (!controller.signal.aborted) setLoadError(''); }
      } catch (error) { if (!controller.signal.aborted) setLoadError(error.message); }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 5000);
    };
    timer = setTimeout(refresh, 5000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [active, hasPendingAnalysis]);
  const items = uploadedPhotos;
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState({ query: '', status: 'idle', hits: [], total: 0, error: '' });
  const searchRequest = useRef(null);
  useEffect(() => () => searchRequest.current?.abort(), []);
  const resetSearch = () => {
    searchRequest.current?.abort();
    setQuery('');
    setSearch({ query: '', status: 'idle', hits: [], total: 0, error: '' });
  };
  const runSearch = async (event) => {
    event?.preventDefault();
    searchRequest.current?.abort();
    const text = query.trim();
    if (!text) { resetSearch(); return; }
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearch({ query: text, status: 'loading', hits: [], total: 0, error: '' });
    setSort('relevance');
    onOpen();
    try {
      const response = await searchImages(text, controller.signal);
      if (!controller.signal.aborted) setSearch({ query: text, status: 'success', hits: response.results, total: response.totalMatches, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) setSearch({ query: text, status: 'error', hits: [], total: 0,
        error: error.status === 401 ? 'Your session has expired. Sign in again to search your memories.' : error.message });
    }
  };
  const [year, setYear] = useState('');
  const [location, setLocation] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [selectedId, setSelectedId] = useState(null);
  const libraryCategories = categories;
  const category = libraryCategories.find(c => c.id === categoryId);
  const categoryIndex = categories.findIndex(c => c.id === categoryId);
  const navigateFragment = direction => {
    if (!categories.length) return;
    const index = categoryIndex < 0
      ? (direction > 0 ? 0 : categories.length - 1)
      : (categoryIndex + direction + categories.length) % categories.length;
    onCategoryChange(categories[index].id);
  };
  const searching = search.status !== 'idle';
  const searchItems = searchPhotos(search.hits, uploadedPhotos);
  const visible = filterPhotos(searching ? searchItems : items, { categories, categoryId, year, location, favoritesOnly, sort: !searching && sort === 'relevance' ? 'newest' : sort });
  const selected = [...searchItems, ...items].find(photo => photo.id === selectedId);
  const toggleFavorite = id => {
    if (uploadedPhotos.some(photo => photo.id === id)) toggleUploadedFavorite(id);
    else if (search.hits.some(hit => hit.id === id)) setSearch(current => ({ ...current, hits: current.hits.map(hit => hit.id === id ? { ...hit, favorite: !hit.favorite } : hit) }));
  };
  const clearFilters = () => { resetSearch(); setYear(''); setLocation(''); setFavoritesOnly(false); setSort('newest'); };
  const startUpload = () => {
    setUploadError('');
    setUploadCategoryId(categories.some(category => category.id === categoryId) ? categoryId : 'auto');
    setUploadModalOpen(true);
  };

  return <>
    <section className="photo-library memory-collection" aria-label="Fragment memories" hidden={!open} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
    <button className="collection-close" onClick={onClose} aria-label="Close memories">Close <span aria-hidden="true">&times;</span></button>
    <header className="library-heading">
      <p className="eyebrow">FRAGMENT / COLLECTION</p>
      <h1>{category?.name ?? 'All memories'}</h1>
      <p className="muted">{category?.description ?? 'A place for every moment. A fragment for every story.'}</p>
      <div className="library-heading__actions">
      <button type="button" className="memory-button memory-button--primary" disabled={uploading} onClick={startUpload}>{uploading ? 'Uploading...' : '+ Add photos'}</button>
      <button type="button" className="memory-button" disabled={loading} onClick={() => { setLoading(true); setReload(value => value + 1); }}>{loading ? 'Refreshing...' : 'Refresh'}</button>
      </div>
      {!category && <p className="fragment-photo-uploader__hint">Choose a fragment or let your photos be categorized automatically.</p>}
      {categoriesLoading && <p className="library-notice" role="status">Loading categories...</p>}
      {categoryError && <p className="library-notice library-notice--error" role="alert">Could not refresh categories. {categoryError} <button className="memory-button" onClick={() => { setCategoriesLoading(true); setReload(value => value + 1); }}>Retry</button></p>}
      {hasPendingAnalysis && <p className="library-notice" role="status">Analyzing your photos. Categories update when ready.</p>}
      {loading && <p className="library-notice" role="status">Loading your images...</p>}
      {loadError && <p className="library-notice library-notice--error" role="alert">{loadError} <button className="memory-button" onClick={() => { setLoading(true); setReload(value => value + 1); }}>Retry</button></p>}
      {uploadError && <p className="fragment-photo-uploader__error" role="alert">{uploadError}</p>}
    </header>
    <nav className="collection-navigation" aria-label="Browse fragments">
      <button type="button" disabled={!categories.length} onClick={() => navigateFragment(-1)} aria-label="Previous fragment"><span aria-hidden="true">&larr;</span> Previous</button>
      <span>{categoryIndex < 0 ? 'All fragments' : `${categoryIndex + 1} / ${categories.length}`}</span>
      <button type="button" disabled={!categories.length} onClick={() => navigateFragment(1)} aria-label="Next fragment">Next <span aria-hidden="true">&rarr;</span></button>
    </nav>
    <div className="results-summary" role="status" aria-live="polite">
      {search.status === 'loading' ? 'Searching your memories… The first search may take a little longer.'
        : search.status === 'error' ? 'Search could not finish.'
        : <>{visible.length} {visible.length === 1 ? 'memory' : 'memories'}{category ? ` in ${category.name}` : ' in your collection'}{searching && <> matching “{search.query}”</>}</>}
    </div>
    {search.status === 'error' && <p role="alert">{search.error} <button onClick={runSearch}>Retry search</button></p>}
    {search.status === 'success' && <p className="muted">Searching analyzed uploads only. {search.total > search.hits.length && `Showing the top ${search.hits.length} of ${search.total} matches before filters.`} <button onClick={resetSearch}>Clear search</button></p>}
    <div className="photo-grid" key={`${categoryId}-${revealId}`} aria-busy={search.status === 'loading'}>
      {visible.map(photo => <article className="photo-card" key={photo.id}>
        <button className="photo-open" onClick={() => setSelectedId(photo.id)} aria-label={`Open ${photo.title}`}>
          <PhotoImage photo={photo} /><span className="photo-caption"><strong>{photo.title}</strong><small>{photo.location}  /  {photo.takenAt}</small>{photo.uploaded && <small>{photo.autoCategory ? 'Auto category' : 'Fragment'}: {photo.categoryIds.join(', ')} · {({ queued: 'Analysis queued', running: 'Analyzing', complete: 'Analyzed', failed: 'Analysis failed', not_requested: 'Not analyzed' })[photo.analysisStatus]}</small>}{photo.snippet && <span className="search-context">{photo.snippet}</span>}</span>
        </button>
        <button className="favorite-button" aria-label={`${photo.favorite ? 'Unfavorite' : 'Favorite'} ${photo.title}`} aria-pressed={photo.favorite} onClick={() => toggleFavorite(photo.id)}>{photo.favorite ? '★' : '☆'}</button>
      </article>)}
    </div>
    {!visible.length && !['loading', 'error'].includes(search.status) && <div className="empty-state"><h2>No memories found</h2><p>{searching ? 'Try a different description or fragment, or clear your filters. Newly uploaded photos become searchable after analysis finishes.' : items.length ? 'Clear your filters or choose a different fragment.' : 'Add photos to start your memory collection.'}</p><button onClick={clearFilters}>Reset filters</button>{categoryId !== 'all' && <button onClick={() => onCategoryChange('all')}>Search all fragments</button>}</div>}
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
      <form className="semantic-search" onSubmit={runSearch} role="search" aria-label="Search your memories">
        <label htmlFor="memory-search">Describe a memory</label>
        <div className="search-input-row"><input id="memory-search" type="search" maxLength={500} placeholder="People walking among trees…" value={query} aria-describedby="memory-search-help" onChange={e => { setQuery(e.target.value); if (!e.target.value.trim()) resetSearch(); }} /><button type="submit" disabled={!query.trim()}>Search</button></div>
        <p id="memory-search-help" className="muted">Find uploaded photos by what is happening in them. Press Enter to search.</p>
      </form>
      <label>Fragment<select value={categoryId} onChange={e => onCategoryChange(e.target.value)}>
        <option value="all">All memories  /  {items.length}</option>
        {libraryCategories.map(c => <option key={c.id} value={c.id}>{c.name}  /  {items.filter(p => p.categoryIds.includes(c.id)).length}</option>)}
      </select></label>
      <div className="filter-row">
        <label>Year<select value={year} onChange={e => setYear(e.target.value)}><option value="">Any year</option>{[...new Set(items.map(p => p.takenAt.slice(0, 4)))].sort().reverse().map(y => <option key={y}>{y}</option>)}</select></label>
        <label>Location<select value={location} onChange={e => setLocation(e.target.value)}><option value="">Anywhere</option>{[...new Set(items.map(p => p.location))].sort().map(place => <option key={place}>{place}</option>)}</select></label>
        <label>Sort<select value={searching ? sort : sort === 'relevance' ? 'newest' : sort} onChange={e => setSort(e.target.value)}>{searching && <option value="relevance">Best match</option>}<option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A-Z</option></select></label>
      </div>
      <div className="filter-actions">
        <label className="checkbox-label"><input type="checkbox" checked={favoritesOnly} onChange={e => setFavoritesOnly(e.target.checked)} /> Favorites only</label>
        <button onClick={clearFilters}>Reset filters</button>
      </div>
    </div>
      </details>
    </footer>
    {selected && active && <PhotoDetails key={selected.id} photo={selected} categories={categories} onClose={() => setSelectedId(null)} onFavorite={toggleFavorite} onDelete={async photo => {
      await removePhoto(photo.id);
      searchRequest.current?.abort();
      setSearch(current => current.status === 'loading' ? { query: '', status: 'idle', hits: [], total: 0, error: '' } : ({ ...current, hits: current.hits.filter(hit => hit.id !== photo.id), total: Math.max(0, current.total - (current.hits.some(hit => hit.id === photo.id) ? 1 : 0)) }));
      setSelectedId(null);
    }} />}
    {uploadModalOpen && <PhotoUploadModal categoryLabel={uploadCategoryId === 'auto' ? 'automatic categories' : categories.find(item => item.id === uploadCategoryId)?.name || 'a fragment'} categoryId={uploadCategoryId} categories={categories} onCategoryChange={setUploadCategoryId} uploading={uploading} error={uploadError} onClose={() => { if (!uploading) setUploadModalOpen(false); }} onUpload={async files => {
      if (!uploadCategoryId) { setUploadError('Choose a fragment for these photos.'); return; }
      setUploading(true);
      onOpen();
      try {
        const error = await addPhotos(uploadCategoryId, files);
        setUploadError(error);
        clearFilters();
        if (uploadCategoryId === 'auto') onCategoryChange('all');
        if (!error) setUploadModalOpen(false);
      } finally { setUploading(false); }
    }} />}
  </>;
}
