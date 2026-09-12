import { useEffect, useRef, useState } from 'react';
import { categories, photos, filterPhotos } from '../data/library';

function PhotoImage({ photo }) {
  const [failed, setFailed] = useState(false);
  return failed ? <div className="photo-fallback">Photo unavailable</div>
    : <img src={photo.src} alt={photo.title} loading="lazy" onError={() => setFailed(true)} />;
}

function PhotoDetails({ photo, onClose, onFavorite, onSave }) {
  const dialog = useRef(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => ({
    title: photo.title,
    location: photo.location,
    people: photo.people.join(', '),
    tags: photo.tags.join(', '),
    takenAt: photo.takenAt,
  }));

  useEffect(() => { dialog.current.showModal(); }, []);

  // Reset the form whenever a different photo is opened, or when leaving edit mode.
  useEffect(() => {
    setForm({
      title: photo.title,
      location: photo.location,
      people: photo.people.join(', '),
      tags: photo.tags.join(', '),
      takenAt: photo.takenAt,
    });
    setEditing(false);
  }, [photo.id]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSave() {
    onSave(photo.id, {
      title: form.title.trim() || photo.title,
      location: form.location.trim(),
      people: form.people.split(',').map((s) => s.trim()).filter(Boolean),
      tags: form.tags.split(',').map((s) => s.trim()).filter(Boolean),
      takenAt: form.takenAt,
    });
    setEditing(false);
  }

  return <dialog ref={dialog} className="photo-dialog" onClose={onClose} aria-labelledby="photo-detail-title">
    <button className="dialog-close" onClick={() => dialog.current.close()} autoFocus>Close</button>
    <PhotoImage photo={photo} />
    <div className="photo-details">
      <p className="eyebrow">MEMORY DETAILS</p>

      {editing ? (
        <>
          <input
            className="edit-title-input"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            aria-label="Title"
          />
          <dl>
            <dt>Date taken</dt>
            <dd><input type="date" value={form.takenAt} onChange={(e) => updateField('takenAt', e.target.value)} /></dd>
            <dt>Location</dt>
            <dd><input type="text" value={form.location} onChange={(e) => updateField('location', e.target.value)} placeholder="e.g. Manali" /></dd>
            <dt>People</dt>
            <dd><input type="text" value={form.people} onChange={(e) => updateField('people', e.target.value)} placeholder="Comma separated, e.g. You, Aarav" /></dd>
            <dt>Tags</dt>
            <dd><input type="text" value={form.tags} onChange={(e) => updateField('tags', e.target.value)} placeholder="Comma separated, e.g. travel, sunset" /></dd>
          </dl>
          <div className="edit-actions">
            <button onClick={handleSave}>Save changes</button>
            <button onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </>
      ) : (
        <>
          <h2 id="photo-detail-title">{photo.title}</h2>
          <dl>
            <dt>Date taken</dt><dd>{photo.takenAt}</dd>
            <dt>Location</dt><dd>{photo.location || 'Not set'}</dd>
            <dt>People</dt><dd>{photo.people.join(', ') || 'No people tagged'}</dd>
            <dt>Categories</dt><dd>{photo.categoryIds.map(id => categories.find(c => c.id === id)?.name).join(', ') || 'Uncategorized'}</dd>
            <dt>Tags</dt><dd>{photo.tags.join(', ') || 'No tags'}</dd>
          </dl>
          <div className="edit-actions">
            <button onClick={() => setEditing(true)}>Edit details</button>
            <button aria-pressed={photo.favorite} onClick={() => onFavorite(photo.id)}>{photo.favorite ? '\u2605 Remove favorite' : '\u2606 Add to favorites'}</button>
          </div>
          <p className="muted">Sample photograph with fictional demo metadata.</p>
        </>
      )}
    </div>
  </dialog>;
}

export default function PhotoLibrary({ categoryId, onCategoryChange, open, revealId, onOpen, onClose }) {
  const [items, setItems] = useState(photos);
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
  const toggleFavorite = id => setItems(current => current.map(photo => photo.id === id ? { ...photo, favorite: !photo.favorite } : photo));

  // Merges edited fields into the matching photo, leaving everything else untouched.
  const editPhoto = (id, changes) => setItems(current => current.map(photo => photo.id === id ? { ...photo, ...changes } : photo));

  const handleAddPhotos = (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;

    const today = new Date().toISOString().slice(0, 10);

    const newPhotos = files.map((file, i) => ({
      id: `upload-${Date.now()}-${i}`,
      title: file.name.replace(/\.[^/.]+$/, ''),
      src: URL.createObjectURL(file),
      takenAt: today,
      location: '',
      people: [],
      tags: [],
      categoryIds: categoryId !== 'all' ? [categoryId] : [],
      favorite: false,
    }));

    setItems((current) => [...current, ...newPhotos]);
  };
  const clearFilters = () => { setQuery(''); setYear(''); setLocation(''); setFavoritesOnly(false); };

  return <>
    <section className="photo-library memory-collection" aria-label="Fragment memories" hidden={!open} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <button className="collection-close" onClick={onClose} aria-label="Close memories">Close <span aria-hidden="true">×</span></button>
      <header className="library-heading">
        <p className="eyebrow">FRAGMENT / COLLECTION</p>
        <h1>{category?.name ?? 'All memories'}</h1>
        <p className="muted">{category?.description ?? 'A place for every moment. A fragment for every story.'}</p>
      </header>
      <nav className="collection-navigation" aria-label="Browse fragments">
        <button type="button" onClick={() => navigateFragment(-1)} aria-label="Previous fragment"><span aria-hidden="true">&larr;</span> Previous</button>
        <span>{categoryIndex < 0 ? 'All fragments' : `${categoryIndex + 1} / ${categories.length}`}</span>
        <button type="button" onClick={() => navigateFragment(1)} aria-label="Next fragment">Next <span aria-hidden="true">&rarr;</span></button>
      </nav>
      <div className="results-summary" role="status">{visible.length} {visible.length === 1 ? 'memory' : 'memories'}{category ? ` in ${category.name}` : ' in your collection'}</div>

      <div className="add-photos">
        <label className="add-photos-button">
          + Add photos
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              handleAddPhotos(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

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
      <span className="toolbar-divider" aria-hidden="true" />
      <details className="toolbar-filters" onKeyDown={e => {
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
    {selected && <PhotoDetails photo={selected} onClose={() => setSelectedId(null)} onFavorite={toggleFavorite} onSave={editPhoto} />}
  </>;
}