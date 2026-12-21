// Compatibility questions. Ids are stored in the database: never reuse or renumber an id.
export const QUESTIONS = [
  { id: 1, text: 'Your ideal Friday night?', options: ['Out dancing', 'Dinner for two', 'Couch and a film', 'Depends on the week'] },
  { id: 2, text: 'Do you want kids someday?', options: ['Yes', 'No', 'Open to it'] },
  { id: 3, text: 'How tidy are you?', options: ['Spotless', 'Lived-in', 'Chaos with a system'] },
  { id: 4, text: 'How much does faith shape your life?', options: ['A lot', 'Somewhat', 'Not really'] },
  { id: 5, text: 'Your texting style?', options: ['All day', 'A few check-ins', 'Just call me'] },
  { id: 6, text: 'How often do you travel?', options: ['Every chance I get', 'Once or twice a year', 'I love being home'] },
  { id: 7, text: 'Morning person or night owl?', options: ['Early bird', 'Night owl'] },
  { id: 8, text: 'Pets?', options: ['Love them', 'Allergic', 'Maybe one day'] },
  { id: 9, text: 'Do you smoke?', options: ['Never', 'Socially', 'Regularly'] },
  { id: 10, text: 'How do you handle conflict?', options: ['Talk it out right away', 'Take space, then talk', 'Let it go'] },
  { id: 11, text: 'Money: saver or spender?', options: ['Saver', 'Balanced', 'Spender'] },
  { id: 12, text: 'How social are you?', options: ['Always out', 'Some nights out', 'Small circle'] },
];

export const IMPORTANCE = [1, 10, 50]; // a little, somewhat, very

export const PROMPTS = [
  'My simple pleasures',
  'I go crazy for',
  'Together we could',
  'Green flags I look for',
  'A shower thought I recently had',
  'The key to my heart is',
  'We will get along if',
  'My most irrational fear',
  'Typical Sunday',
  'I am looking for',
  'Two truths and a lie',
  'Dating me is like',
  'My love language',
  'Unusual skills',
  'Ideal first date',
  'Change my mind about',
];

export const THIS_OR_THAT = [
  ['Beach', 'Mountains'],
  ['Coffee', 'Tea'],
  ['Plan everything', 'Go with the flow'],
  ['Big party', 'Small dinner'],
  ['Sunrise', 'Sunset'],
];

export const DATE_IDEAS = [
  { title: 'Street food crawl', text: 'Three stalls, one rule: you order for me.', tags: ['food', 'cooking', 'travel'] },
  { title: 'Pottery class', text: 'Make something terrible together.', tags: ['art', 'design', 'ceramics'] },
  { title: 'Sunset rooftop drinks', text: 'Low stakes, great view.', tags: ['wine', 'cocktails'] },
  { title: 'Morning market and coffee', text: 'Early start, best pastries.', tags: ['coffee', 'brunch', 'baking'] },
  { title: 'Live music night', text: 'Small venue, loud band.', tags: ['music', 'jazz', 'gigs', 'concerts', 'festivals'] },
  { title: 'Climbing gym', text: 'Belay each other, then dumplings.', tags: ['climbing', 'fitness', 'hiking'] },
  { title: 'Bookshop and tea', text: 'Pick a book for each other.', tags: ['books', 'reading', 'tea'] },
  { title: 'Board game cafe', text: 'Winner picks dessert.', tags: ['board games', 'gaming'] },
  { title: 'Sunday hike', text: 'An easy trail and a picnic at the top.', tags: ['hiking', 'outdoors', 'running', 'dogs'] },
  { title: 'Dance class', text: 'Salsa for beginners. Nobody is watching.', tags: ['dancing', 'salsa'] },
];
