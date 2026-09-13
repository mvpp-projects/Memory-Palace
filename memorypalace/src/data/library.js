// Category order matches the camera views in components/brain.jsx.
export const categories = [
  ['travel', 'Travel', 'Places that stayed with you'],
  ['family', 'Family', 'The people who feel like home'],
  ['friends', 'Friends', 'Better together'],
  ['nature', 'Nature', 'A little closer to the outdoors'],
  ['celebrations', 'Celebrations', 'Days worth remembering'],
  ['food', 'Food', 'Memories around the table'],
  ['pets', 'Pets', 'Your favorite companions'],
  ['city', 'City life', 'Stories from the streets'],
  ['adventure', 'Adventure', 'Beyond the everyday'],
  ['art', 'Art & culture', 'Things that inspire you'],
  ['work', 'Work & learning', 'What you are building'],
  ['everyday', 'Everyday', 'The beauty in ordinary days'],
  ['quiet', 'Quiet moments', 'A little room to breathe'],
].map(([id, name, description], sceneIndex) => ({ id, name, description, sceneIndex }))
  .sort((a, b) => Number(b.id === 'everyday') - Number(a.id === 'everyday'))
  .map((category, index) => ({ ...category, index }));

const scenes = [
  ['Alpine escape', 'Lake trail', 'Mountain light', 'Travel journal', 'travel,landscape'],
  ['Sunday at home', 'Family afternoon', 'Together again', 'Our weekend', 'family,home'],
  ['The whole crew', 'An afternoon out', 'Old friends', 'Weekend stories', 'friends,weekend'],
  ['Forest walk', 'After the rain', 'Green horizons', 'Wildflower morning', 'nature,outdoors'],
  ['A day to celebrate', 'Birthday memories', 'Golden evening', 'The big day', 'celebration,party'],
  ['At the table', 'Coffee break', 'Sunday brunch', 'A favorite recipe', 'food,weekend'],
  ['Our little companion', 'Playtime', 'A sunny spot', 'Out for a walk', 'pets,home'],
  ['City wanderings', 'Street corners', 'Evening commute', 'Urban reflections', 'city,architecture'],
  ['The scenic route', 'On the trail', 'Into the mountains', 'A new horizon', 'adventure,outdoors'],
  ['Gallery afternoon', 'Patterns and color', 'Museum day', 'Finding inspiration', 'art,culture'],
  ['New ideas', 'Desk stories', 'Learning together', 'A project begins', 'work,learning'],
  ['Slow Sunday', 'Morning routine', 'Small discoveries', 'Just another lovely day', 'everyday,home'],
  ['Still water', 'First light', 'Time to pause', 'A peaceful evening', 'quiet,landscape'],
];

export const photos = categories.flatMap((category) =>
  Array.from({ length: 4 }, (_, index) => ({
    id: `${category.id}-${index + 1}`,
    title: scenes[category.sceneIndex][index],
    categoryIds: [category.id],
    // Seeded placeholder photography; captions and metadata are fictional.
    src: `https://picsum.photos/seed/palace-${category.id}-${index}/900/700`,
    takenAt: `${2024 + index % 3}-${String(1 + category.sceneIndex % 12).padStart(2, '0')}-${String(8 + index * 5).padStart(2, '0')}`,
    location: ['Manali', 'Bengaluru', 'Jaipur', 'Goa'][index],
    people: [['You', 'Aarav'], ['Meera'], ['You', 'Isha'], []][index],
    tags: scenes[category.sceneIndex][4].split(','),
    favorite: index === 0,
  }))
);

export function filterPhotos(items, { categoryId = 'all', query = '', year = '', location = '', favoritesOnly = false, sort = 'newest' }) {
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
  }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title)
    : sort === 'oldest' ? a.takenAt.localeCompare(b.takenAt) : b.takenAt.localeCompare(a.takenAt));
}
