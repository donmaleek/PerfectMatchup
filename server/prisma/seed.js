// Demo data for local testing and staging. Do not run against production.
// Creates demo profiles (stock photos, posed by models) and a demo login: demo@perfectmatch.test / demo12345
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { QUESTIONS } from '../src/questions.js';

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== '1') {
  console.error('Refusing to seed demo data in production. Set ALLOW_DEMO_SEED=1 to override (staging only).');
  process.exit(1);
}

const db = new PrismaClient();
const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
const publicUrl = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const lat = process.env.SEED_LAT ? Number(process.env.SEED_LAT) : null;
const lng = process.env.SEED_LNG ? Number(process.env.SEED_LNG) : null;
await fs.mkdir(path.join(uploadDir, 'photos'), { recursive: true });

// Demo photos: real stock photos (Unsplash License, posed by models), see seed-photos/CREDITS.txt.
const photoDir = new URL('./seed-photos/', import.meta.url);
const photoFiles = (await fs.readdir(photoDir)).filter((f) => f.endsWith('.jpg')).sort();
async function photo(file, i) {
  const id = crypto.randomBytes(16).toString('hex');
  const img = sharp(await fs.readFile(new URL(file, photoDir))).rotate().resize(1080, 1350, { fit: 'cover', position: 'attention' });
  await img.clone().jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(uploadDir, 'photos', `${id}.jpg`));
  await img.clone().resize(270, 338).blur(18).jpeg({ quality: 60 }).toFile(path.join(uploadDir, 'photos', `${id}-b.jpg`));
  return { url: `${publicUrl}/uploads/photos/${id}.jpg`, blurUrl: `${publicUrl}/uploads/photos/${id}-b.jpg`, position: i };
}
const photosFor = async (name) => {
  const files = photoFiles.filter((f) => f.startsWith(`${name.toLowerCase()}-`));
  const out = [];
  for (const [i, f] of files.entries()) out.push(await photo(f, i));
  return out;
};

const people = [
  ['Amara', 27, 'woman', 'Pediatric nurse', '#2b1a12', '#8d5a3b', '#ff8a5b', 'curly', ['beach', 'cafe', 'concert'], ['Dancing', 'Travel', 'Brunch'], [['My simple pleasures', 'Sunday market mangoes and a long walk with no destination.'], ['I go crazy for', 'Live drums. Any genre, any venue.'], ['Together we could', 'Find the best jollof in the city and argue about it.']], 'What song gets you on the dance floor every time?'],
  ['Leo', 30, 'man', 'Architect', '#3a2a1a', '#e0b48f', '#2f5d8a', 'short', ['city', 'mountain', 'cafe'], ['Hiking', 'Design', 'Coffee'], [['A shower thought I recently had', 'Every city has one bench with the perfect view. I am collecting them.'], ['Green flags I look for', 'You ask the waiter their name.'], ['My most irrational fear', 'Running out of phone battery on a hike.']], 'Mountains or ocean, and why?'],
  ['Sofia', 26, 'woman', 'Product designer', '#6b3e1f', '#f1c8a5', '#e2b93b', 'long', ['park', 'city', 'beach'], ['Pilates', 'Films', 'Ceramics'], [['I geek out on', 'Typography on restaurant menus.'], ['The key to my heart is', 'Remembering how I take my coffee.'], ['We will get along if', 'You are a little competitive at board games.']], 'Best film you watched this year?'],
  ['Malik', 29, 'man', 'Chef', '#141010', '#6e4630', '#c2453d', 'short', ['cafe', 'concert', 'city'], ['Cooking', 'Jazz', 'Football'], [['Ideal first date', 'Suya-spiced ribs and a mango sorbet, made by me.'], ['Typical Sunday', 'Market at 7, nap at 2, friends over at 6.'], ['I am looking for', 'Someone who laughs with their whole body.']], 'What is the best thing you ate this month?'],
  ['Hana', 28, 'woman', 'Data scientist', '#151515', '#f3d2b3', '#5b8c85', 'bun', ['mountain', 'park', 'cafe'], ['Climbing', 'Sci-fi', 'Tea'], [['My simple pleasures', 'A new climbing route and a pot of jasmine tea.'], ['Two truths and a lie', 'I have met an astronaut, I hate chocolate, I speak three languages.'], ['Dating me is like', 'A good playlist: surprising, then familiar.']], 'Two truths and a lie. Go.'],
  ['Daniel', 31, 'man', 'High school teacher', '#7a5230', '#d9a37c', '#3e7d4f', 'curly', ['park', 'beach', 'city'], ['Running', 'Books', 'Board games'], [['My love language', 'Making you a perfect cup of tea without asking.'], ['Unusual skills', 'I can solve a Rubik\'s cube in under a minute.'], ['Change my mind about', 'Pineapple on pizza. I am undecided.']], 'What book would you hand a stranger?'],
  ['Zoe', 25, 'woman', 'Music producer', '#c0392b', '#f5d0b5', '#22223b', 'long', ['concert', 'city', 'beach'], ['Music', 'Festivals', 'Skating'], [['I go crazy for', 'A 24-hour diner after a great gig.'], ['Unusual skills', 'I can name a song in four notes.'], ['Change my mind about', 'The best decade for music.']], 'Give me your three desert island albums.'],
  ['Kwame', 32, 'man', 'Civil engineer', '#101010', '#5a3a26', '#e07a2f', 'short', ['mountain', 'city', 'park'], ['Cycling', 'Podcasts', 'Afrobeats'], [['Green flags I look for', 'People who read the instructions.'], ['I am looking for', 'Someone who leaves places better than they found them.'], ['Ideal first date', 'Street food crawl, then a rooftop.']], 'Where would you take me on a first date in this city?'],
  ['Priya', 28, 'woman', 'Doctor', '#1b1210', '#b07a55', '#2a9d8f', 'long', ['beach', 'city', 'cafe'], ['Salsa', 'Travel', 'Dancing'], [['The key to my heart is', 'Plan a surprise, even a tiny one.'], ['Typical Sunday', 'Long run, longer brunch.'], ['Together we could', 'Learn to cook one dish from every country.']], 'What is the best surprise you have ever planned?'],
  ['Marcus', 31, 'man', 'Startup founder', '#0f0b0a', '#4e3121', '#f4a261', 'short', ['city', 'mountain', 'park'], ['Running', 'Jazz', 'Coffee'], [['I geek out on', 'Finding the best spot in every neighbourhood.'], ['My most irrational fear', 'Geese. Every single one.'], ['Dating me is like', 'A city break: busy, fun, good food.']], 'What is your favourite neighbourhood and why?'],
  ['Elena', 27, 'woman', 'Vet', '#8a5a2b', '#f0c9a6', '#9b5de5', 'bun', ['park', 'cafe', 'mountain'], ['Dogs', 'Gardening', 'Books'], [['My simple pleasures', 'A greenhouse on a rainy day.'], ['I am looking for', 'Someone my dog approves of.'], ['We will get along if', 'You stop to pet every dog.']], 'What would you name a three-legged cat?'],
  ['Jay', 29, 'nonbinary', 'Software engineer', '#2b1d12', '#d8a47f', '#3d405b', 'curly', ['concert', 'park', 'city'], ['Gigs', 'Gaming', 'Board games'], [['I go crazy for', 'Front row at a show where I lose my voice.'], ['Unusual skills', 'I can beat you at any card game.'], ['Together we could', 'Build the world\'s most dramatic blanket fort.']], 'Best concert you have ever been to?'],
];

const hash = await bcrypt.hash('demo12345', 11);
const born = (age, k) => new Date(Date.UTC(new Date().getUTCFullYear() - age, (k * 3) % 12, 1 + k));
const ids = [];
for (const [k, [name, age, gender, job, h, s, c, hs, scenes, tags, prompts, openingMove]] of people.entries()) {
  const email = `${name.toLowerCase()}@perfectmatch.test`;
  await db.user.deleteMany({ where: { email } });
  const photos = await photosFor(name);
  const u = await db.user.create({
    data: {
      email, passwordHash: hash, name, gender, job, tags, openingMove,
      birthdate: born(age, k),
      interestedIn: ['woman', 'man', 'nonbinary'],
      prompts: prompts.map(([q, a]) => ({ q, a })),
      bio: `${job}. ${tags.join(', ')}.`,
      verified: k % 3 === 2 ? 'none' : 'verified',
      lat: lat == null ? null : lat + ((k % 5) - 2) * 0.02,
      lng: lng == null ? null : lng + ((k % 3) - 1) * 0.02,
      photos: { create: photos },
      answers: {
        create: QUESTIONS.map((q, qi) => {
          const answer = (k * 7 + qi * 3) % q.options.length;
          const accepted = q.options.map((_, o) => o).filter((o) => o === answer || (qi * 2 + k + o) % 3 === 0);
          return { questionId: q.id, answer, accepted, importance: (qi + k) % 4 === 0 ? 50 : 10 };
        }),
      },
    },
  });
  ids.push(u.id);
}

await db.user.deleteMany({ where: { email: 'demo@perfectmatch.test' } });
const demo = await db.user.create({
  data: {
    email: 'demo@perfectmatch.test', passwordHash: hash, name: 'Jordan', gender: 'man', interestedIn: ['woman', 'man', 'nonbinary'],
    birthdate: born(29, 3), job: 'Product manager', tags: ['Hiking', 'Cooking', 'Coffee'], bio: 'Weekend hiker, weekday cook.',
    prompts: [{ q: 'Typical Sunday', a: 'Trail in the morning, something slow-cooked by evening.' }],
    openingMove: 'What would your perfect Saturday look like?', lat, lng,
    photos: { create: await photosFor('Jordan') },
    answers: { create: QUESTIONS.slice(0, 6).map((q, qi) => ({ questionId: q.id, answer: qi % q.options.length, accepted: [qi % q.options.length, (qi + 1) % q.options.length], importance: 10 })) },
  },
});
// A few demo profiles already like the demo account, so "Liked you" and instant matches can be tried.
for (const i of [1, 4, 6, 8, 11]) await db.swipe.create({ data: { fromId: ids[i], toId: demo.id, kind: i === 4 ? 'spark' : 'like' } });

// Matches and conversations, so Chats is alive from the first sign-in.
const H = 3600e3, now = Date.now();
const pairOf = (x, y) => (x < y ? [x, y] : [y, x]);
async function matchWith(i, { hoursLeft = null, msgs = [] } = {}) {
  const other = ids[i];
  await db.swipe.createMany({ data: [{ fromId: demo.id, toId: other, kind: 'like' }, { fromId: other, toId: demo.id, kind: 'like' }], skipDuplicates: true });
  const [a, b] = pairOf(demo.id, other);
  const m = await db.match.create({ data: { userAId: a, userBId: b, videoRoom: crypto.randomBytes(12).toString('hex'), expiresAt: msgs.length ? null : new Date(now + hoursLeft * H), createdAt: new Date(now - (msgs.length ? 30 : 2) * H) } });
  for (const [k, [from, kind, body, meta, minsAgo]] of msgs.entries()) {
    const mine = from === 'me';
    await db.message.create({ data: { matchId: m.id, senderId: mine ? demo.id : other, kind, body, meta, createdAt: new Date(now - minsAgo * 60e3), readAt: mine || k < msgs.length - 2 || minsAgo > 600 ? new Date(now - minsAgo * 60e3 + 60e3) : null } });
  }
}
const P = (i) => people[i][10];
await matchWith(2, { hoursLeft: 15.5 });  // Sofia: fresh match, the clock is running
await matchWith(7, { hoursLeft: 2.2 });   // Kwame: about to expire
await matchWith(0, { msgs: [               // Amara: a date plan waiting for an answer
  ['me', 'comment', 'Sunday market mangoes is the most specific green flag I have ever read.', { prompt: P(0)[0][0], answer: P(0)[0][1] }, 300],
  ['them', 'text', 'Finally, someone who gets it. There is a stall that does them with chilli and lime.', null, 240],
  ['me', 'text', 'Okay that settles it. I need to see this stall.', null, 200],
  ['them', 'text', 'Then let me show you 😄', null, 14],
  ['them', 'plan', 'Sunday market and a mango hunt', { status: 'proposed', text: 'A slow walk round the market, then the chilli-lime mangoes.', when: 'Sunday, 10:00' }, 12],
] });
await matchWith(10, { msgs: [              // Elena: answered the demo user's opening move
  ['them', 'comment', 'A greenhouse in the morning, then a long lunch somewhere with a dog-friendly patio. You?', { prompt: "Jordan's opening move", answer: 'What would your perfect Saturday look like?' }, 45],
] });
await matchWith(3, { msgs: [               // Malik: waiting on him
  ['them', 'text', 'The suya-spiced ribs offer still stands, by the way 🔥', null, 1500],
  ['me', 'text', 'I will bring the mango sorbet. Friday?', null, 1380],
] });

console.log(`Seeded ${people.length} demo profiles and demo@perfectmatch.test / demo12345`);
await db.$disconnect();
