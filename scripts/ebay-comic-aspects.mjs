// EXTRA eBay ITEM SPECIFICS FOR COMICS (store, 2026-12-16: "Is eBay populating automatically like all the extra
// shit, like it's the Amazing Spider-Man, the characters ... We kind of went down on sales"). FOC listings sent
// Publisher, creators, series, issue, dates and fixed defaults, but never Character, Universe, Genre or Format --
// and Character is one of eBay's main comic filters, so a Spider-Man book that doesn't say Spider-Man drops out of
// every "Character: Spider-Man" search. These come only from the book's own title, series and publisher: a name is
// sent only when it's really in the title (or the series is that character's own long-running book, e.g. Detective
// Comics is Batman's). Nothing is guessed from cover art or solicitation text.

// [character as eBay shows it, ...title patterns]
const CHARACTERS = [
  ['Spider-Man', /\bspider[- ]?man\b/i, /\bspidey\b/i],
  ['Miles Morales', /\bmiles morales\b/i],
  ['Spider-Woman', /\bspider[- ]?woman\b/i],
  ['Spider-Gwen', /\bspider[- ]?gwen\b/i, /\bghost[- ]spider\b/i],
  ['Venom', /\bvenom\b/i],
  ['Carnage', /\bcarnage\b/i],
  ['Deadpool', /\bdeadpool\b/i],
  ['Wolverine', /\bwolverine\b/i],
  ['X-Men', /\bx-men\b/i, /\bx-force\b/i, /\bx-factor\b/i],
  ['Hulk', /\bhulk\b/i],
  ['She-Hulk', /\bshe-hulk\b/i],
  ['Iron Man', /\biron man\b/i],
  ['Captain America', /\bcaptain america\b/i],
  ['Thor', /\bthor\b/i],
  ['Avengers', /\bavengers\b/i],
  ['Black Panther', /\bblack panther\b/i],
  ['Black Widow', /\bblack widow\b/i],
  ['Daredevil', /\bdaredevil\b/i],
  ['Punisher', /\bpunisher\b/i],
  ['Doctor Strange', /\bdoctor strange\b/i, /\bdr\.? strange\b/i],
  ['Fantastic Four', /\bfantastic four\b/i, /\bfantastic 4\b/i],
  ['Doctor Doom', /\bdoctor doom\b/i, /\bdr\.? doom\b/i],
  ['Silver Surfer', /\bsilver surfer\b/i],
  ['Moon Knight', /\bmoon knight\b/i],
  ['Ghost Rider', /\bghost rider\b/i],
  ['Captain Marvel', /\bcaptain marvel\b/i],
  ['Ms. Marvel', /\bms\.? marvel\b/i],
  ['Scarlet Witch', /\bscarlet witch\b/i],
  ['Guardians of the Galaxy', /\bguardians of the galaxy\b/i],
  ['Storm', /\bstorm\b(?! ?(?:watch|chasers?))/i],
  ['Gambit', /\bgambit\b/i],
  ['Rogue', /\brogue\b(?! (?:sun|one|trooper))/i],
  ['Cable', /\bcable\b/i],
  ['Magneto', /\bmagneto\b/i],
  ['Elektra', /\belektra\b/i],
  ['Conan', /\bconan\b/i],
  ['Batman', /\bbatman\b/i, /\bdetective comics\b/i, /\bbatman and robin\b/i],
  ['Robin', /\brobin\b/i],
  ['Nightwing', /\bnightwing\b/i],
  ['Batgirl', /\bbatgirl\b/i],
  ['Catwoman', /\bcatwoman\b/i],
  ['Joker', /\bjoker\b/i],
  ['Harley Quinn', /\bharley quinn\b/i],
  ['Poison Ivy', /\bpoison ivy\b/i],
  ['Superman', /\bsuperman\b/i, /\baction comics\b/i],
  ['Supergirl', /\bsupergirl\b/i],
  ['Wonder Woman', /\bwonder woman\b/i],
  ['Flash', /\bthe flash\b/i, /^flash\b/i],
  ['Green Lantern', /\bgreen lantern\b/i],
  ['Green Arrow', /\bgreen arrow\b/i],
  ['Aquaman', /\baquaman\b/i],
  ['Justice League', /\bjustice league\b/i, /\bjla\b/i],
  ['Teen Titans', /\bteen titans\b/i, /\btitans\b/i],
  ['Shazam', /\bshazam\b/i],
  ['Swamp Thing', /\bswamp thing\b/i],
  ['Constantine', /\bconstantine\b/i, /\bhellblazer\b/i],
  ['Spawn', /\bspawn\b/i],
  ['Invincible', /\binvincible\b/i],
  ['Teenage Mutant Ninja Turtles', /\bteenage mutant ninja turtles\b/i, /\btmnt\b/i],
  ['Transformers', /\btransformers\b/i],
  ['G.I. Joe', /\bg\.?i\.? joe\b/i],
  ['Star Wars', /\bstar wars\b/i, /\bmandalorian\b/i, /\bdarth vader\b/i],
  ['Darth Vader', /\bdarth vader\b/i],
  ['Hellboy', /\bhellboy\b/i],
  ['Sonic the Hedgehog', /\bsonic the hedgehog\b/i],
  ['Red Sonja', /\bred sonja\b/i],
  ['Vampirella', /\bvampirella\b/i],
  ['Power Rangers', /\bpower rangers\b/i],
  ['Godzilla', /\bgodzilla\b/i],
];
const SUPERHERO = new Set(['Spider-Man', 'Miles Morales', 'Spider-Woman', 'Spider-Gwen', 'Venom', 'Carnage', 'Deadpool', 'Wolverine', 'X-Men', 'Hulk', 'She-Hulk', 'Iron Man', 'Captain America', 'Thor', 'Avengers', 'Black Panther', 'Black Widow', 'Daredevil', 'Punisher', 'Doctor Strange', 'Fantastic Four', 'Doctor Doom', 'Silver Surfer', 'Moon Knight', 'Ghost Rider', 'Captain Marvel', 'Ms. Marvel', 'Scarlet Witch', 'Guardians of the Galaxy', 'Storm', 'Gambit', 'Rogue', 'Cable', 'Magneto', 'Elektra', 'Batman', 'Robin', 'Nightwing', 'Batgirl', 'Catwoman', 'Joker', 'Harley Quinn', 'Poison Ivy', 'Superman', 'Supergirl', 'Wonder Woman', 'Flash', 'Green Lantern', 'Green Arrow', 'Aquaman', 'Justice League', 'Teen Titans', 'Shazam', 'Spawn', 'Invincible']);
const SCIFI = new Set(['Transformers', 'Star Wars', 'Darth Vader', 'G.I. Joe', 'Power Rangers', 'Godzilla']);

export function comicCharacters(title = '') {
  const t = String(title || '');
  const out = [];
  for (const [name, ...patterns] of CHARACTERS) if (patterns.some(p => p.test(t)) && !out.includes(name)) out.push(name);
  // "Spider-Man" also matches inside "Spider-Man 2099"-style titles -- fine; but "Spider-Woman"/"Spider-Gwen" alone
  // shouldn't add plain Spider-Man (they don't match its pattern), and Darth Vader books are also Star Wars.
  if (out.includes('Darth Vader') && !out.includes('Star Wars')) out.push('Star Wars');
  return out.slice(0, 6);
}

// Format from the title's own words and the cover price (a floppy is under $10).
export function comicFormat(title = '', priceCents = 0) {
  const t = String(title || '');
  if (/\b(?:omnibus)\b/i.test(t)) return 'Omnibus';
  if (/\b(?:hc|hardcover)\b/i.test(t)) return 'Hardcover';
  if (/\b(?:tp|tpb|trade paperback|gn|graphic novel)\b/i.test(t)) return 'Graphic Novel';
  if (/\bvol\.?\s*\d/i.test(t) || /\bcompendium\b/i.test(t)) return priceCents >= 1000 ? 'Graphic Novel' : 'Single Issue';
  if (/#\s*\d/.test(t) && (!priceCents || priceCents < 1000)) return 'Single Issue';
  return '';
}

export function comicUniverse(publisher = '') {
  const p = String(publisher || '').toLowerCase();
  if (/\bmarvel\b/.test(p)) return 'Marvel Universe';
  if (/\bdc\b/.test(p)) return 'DC Universe';
  return '';
}

export function comicGenre(characters = [], publisher = '') {
  if (characters.some(c => SUPERHERO.has(c))) return 'Superheroes';
  if (characters.some(c => SCIFI.has(c))) return 'Science Fiction';
  if (comicUniverse(publisher)) return 'Superheroes';
  if (characters.includes('Hellboy') || characters.includes('Vampirella')) return 'Horror';
  return '';
}

// The extra aspects, skipping any we can't tell from the book's own data.
export function extraComicAspects({ title = '', seriesTitle = '', publisher = '', priceCents = 0 } = {}) {
  const characters = comicCharacters([title, seriesTitle].filter(Boolean).join(' '));
  const out = {};
  if (characters.length) out.Character = characters;
  const universe = comicUniverse(publisher); if (universe) out.Universe = universe;
  const genre = comicGenre(characters, publisher); if (genre) out.Genre = genre;
  const format = comicFormat(title, priceCents); if (format) out.Format = format;
  return out;
}
