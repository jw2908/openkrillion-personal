export const TIERS = {
  plankton: { name: 'Plankton', score: 10, emoji: '🫧', color: '#8fa3c4', blurb: 'The answer everyone blurts out.' },
  tooclever: { name: 'Too Clever', score: 15, emoji: '🤡', color: '#ff9f43', blurb: 'The obscure answer the whole school thought of.' },
  schooler: { name: 'Schooler', score: 30, emoji: '🐟', color: '#4de3ff', blurb: 'Solid — swims with the school.' },
  rare: { name: 'Rare', score: 60, emoji: '🦑', color: '#ff5252', blurb: 'An uncommon answer. Nice pull.' },
  deepcut: { name: 'Deep Cut', score: 85, emoji: '🏮', color: '#9d7bff', blurb: 'True obscurity. Few go this deep.' },
  krillion: { name: 'One in a Krillion', score: 100, emoji: '🌟', color: '#ffd166', blurb: 'The designated gem. Trench floor.' },
};
export const BANDS = [
  { min: 0, max: 150, tier: 'plankton', name: 'Plankton', text: 'Plenty of ocean left down there.' },
  { min: 151, max: 250, tier: 'schooler', name: 'Schooler', text: 'Swimming with the school.' },
  { min: 251, max: 350, tier: 'rare', name: 'Rare', text: 'Below the thermocline. Nice.' },
  { min: 351, max: 449, tier: 'deepcut', name: 'Deep cut', text: 'Seriously deep dive.' },
  { min: 450, max: 700, tier: 'krillion', name: 'One in a krillion', text: 'Trench dweller. Absurd.' },
];
export const ROUND_MS = 25000;
export const PREVIEW_MS = 3000;
export const ROUNDS = 7;
export const bandFor = score => [...BANDS].reverse().find(b => score >= b.min) || BANDS[0];
export const normalize = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
export function etDate(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}
export function resetAt(date) {
  const next = new Date(date + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
  const day = next.toISOString().slice(0, 10);
  const probe = new Date(day + 'T04:00:00Z');
  return etDate(probe) === day ? probe.getTime() : Date.parse(day + 'T05:00:00Z');
}
export function distance(a, b, limit = Infinity) {
  // Damerau-Levenshtein (optimal string alignment): swapped letters count as one typo.
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > limit) return limit + 1;
  }
  return d[a.length][b.length];
}
const FILLER = new Set(['the', 'a', 'an', 'of', 'name', 'type', 'kind', 'sort', 'some', 'something', 'one', 'that', 'which', 'is', 'in', 'or', 'and', 'with', 'its', 'their', 'famous', 'word', 'words']);
const singular = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && /(ches|shes|sses|xes|zes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is') ? w.slice(0, -1) : w;
const words = value => String(value).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
// Loose key: drop filler words and words the prompt already says (so "train" matches "Train station"), singularize.
export function looseKey(value, promptWords = new Set()) {
  const all = words(value).map(singular);
  const kept = all.filter(w => !FILLER.has(w) && !promptWords.has(w));
  return (kept.length ? kept : all.filter(w => !FILLER.has(w)).length ? all.filter(w => !FILLER.has(w)) : all).join('');
}
const skeleton = key => key.replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouyhw]/g, '');
const allowanceFor = n => n < 3 ? 0 : n < 5 ? 1 : n < 9 ? 2 : Math.min(4, Math.floor(n / 4));
export function matchAnswer(input, answers, promptText = '') {
  const key = normalize(input);
  if (!key || key.length > 256) return null;
  const promptWords = new Set(words(promptText).map(singular).filter(w => !FILLER.has(w)));
  const loose = looseKey(input, promptWords);
  const commonAliases = { mashedpotatoes: ['mashed', 'mash'], frenchfries: ['fries'], bakedpotato: ['baked potato', 'jacket potato'] };
  const entries = answers.flatMap(a => [a.answer, ...(a.aliases || []), ...(commonAliases[normalize(a.answer)] || [])].flatMap(word => {
    const k = normalize(word), l = looseKey(word, promptWords);
    return [{ a, key: k }, ...(l && l !== k ? [{ a, key: l }] : [])];
  }));
  const pick = list => {
    if (!list.length) return null;
    const answersHit = new Set(list.filter(e => e.d === list[0].d).map(e => e.a.answer));
    return answersHit.size === 1 ? list[0].a : null;
  };
  // 1. exact (strict or loose)
  const exact = entries.find(e => e.key === key) || entries.find(e => e.key === loose);
  if (exact) return { ...exact.a, correction: key !== normalize(exact.a.answer) };
  // 2. typos, scaled by length; swapped letters count once
  for (const probe of [...new Set([key, loose])]) {
    const allowance = allowanceFor(probe.length);
    const hit = pick(entries.map(e => ({ ...e, d: distance(probe, e.key, allowance) })).filter(e => e.d <= allowance).sort((x, y) => x.d - y.d));
    if (hit) return { ...hit, correction: true };
  }
  // 3. sound-alike spelling (same consonant skeleton), e.g. "nyagarah" ~ "Niagara"
  if (loose.length >= 5) {
    const sk = skeleton(loose);
    const hit = pick(entries.filter(e => e.key.length >= 4 && skeleton(e.key) === sk).map(e => ({ ...e, d: 0 })));
    if (hit) return { ...hit, correction: true };
  }
  // 4. a confident unique prefix of a long answer, e.g. "eyjafjalla"
  if (loose.length >= 6) {
    const hit = pick(entries.filter(e => e.key.length > loose.length && e.key.startsWith(loose)).map(e => ({ ...e, d: 0 })));
    if (hit) return { ...hit, correction: true };
  }
  return null;
}
export function shareText(day, results) {
  const score = results.reduce((s, r) => s + r.score, 0);
  return `OpenKrillion #${day} 🦐\n${score}/700 · ${score * 10}m\n${results.map(r => TIERS[r.tier]?.emoji || '⬛').join('')}\nhttps://openkrillion.com`;
}
