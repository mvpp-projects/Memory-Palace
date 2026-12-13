export function filterPhotos(items, { categories = [], categoryId = 'all', query = '', year = '', location = '', favoritesOnly = false, sort = 'newest' }) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(photo => {
    const searchable = [photo.title, photo.location, ...photo.people, ...photo.tags,
      ...photo.categoryIds.map(id => categories.find(category => category.id === id)?.name ?? id),
    ].join(' ').toLowerCase();
    return (categoryId === 'all' || photo.categoryIds.includes(categoryId))
      && (!year || photo.takenAt.startsWith(year))
      && (!location || photo.location === location)
      && (!favoritesOnly || photo.favorite)
      && terms.every(term => searchable.includes(term));
  }).sort((a, b) => sort === 'relevance' ? 0 : sort === 'title' ? a.title.localeCompare(b.title)
    : sort === 'oldest' ? a.takenAt.localeCompare(b.takenAt) : b.takenAt.localeCompare(a.takenAt));
}
