// Menyesuaikan suara dengan umur: memilih suara yang cocok dan menggeser nadanya
import { umur } from './age.js';

const SHIFT = { 'Jauh lebih muda': 1.12, 'Lebih muda': 1.06, Asli: 1, 'Lebih tua': 0.95, 'Jauh lebih tua': 0.9 };
export const TONES = ['Sesuai umur', ...Object.keys(SHIFT)];
const AUTO = [[12, 1.14], [17, 1.09], [22, 1.06], [29, 1.03], [49, 1], [64, 0.97], [200, 0.94]];
// Kecepatan putar: > 1 terdengar lebih muda, < 1 lebih tua
export function rate(c, now) {
  const age = umur(c.birth, now);
  return SHIFT[c.tone] ?? (age === null ? 1 : AUTO.find(([max]) => age <= max)[1]);
}

const YOUNG = /\b(young|youth\w*|teen\w*|gen.?z|student|playful|bright|bubbly|energetic|upbeat|cheerful|perky|fresh|lively|girl|boy|casual)\b/gi;
const OLD = /\b(mature|deep|authorit\w*|narrator|news\w*|gravel\w*|wise|elder\w*|senior|old\w*|advisor|executive|professional|storyteller|formal|corporate|middle.?aged|grand\w*)\b/gi;
export function score(v, age) {
  if (age === null) return 0;
  const want = age <= 25 ? 1 : age <= 39 ? 0 : -1; // 1 = muda, -1 = matang
  const count = (re) => new Set((`${v.text ?? ''} ${v.id}`.replace(/[-_]/g, ' ').match(re) ?? []).map((x) => x.toLowerCase())).size;
  const lean = Math.max(-3, Math.min(3, count(YOUNG) - count(OLD))) + ({ high: 1.5, low: -1.5 }[String(v.pitch ?? '').toLowerCase()] ?? 0);
  return want === 0 ? -Math.abs(lean) : lean * want;
}
// Yang paling cocok di depan; urutan asli dipertahankan jika nilainya sama
export function sortVoices(list, birth, now) {
  const age = umur(birth, now);
  return list.map((v, i) => ({ v, i, s: score(v, age) })).sort((a, b) => b.s - a.s || a.i - b.i).map(({ v, s }) => ({ id: v.id, label: v.label, fit: age !== null && age <= 25 || age >= 40 ? s >= 1 : false }));
}
// Jenis kelamin suara bawaan Gemini, supaya karakter perempuan tidak pernah memakai suara laki-laki
const FEMALE = ['Zephyr', 'Kore', 'Leda', 'Aoede', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia', 'Achernar', 'Gacrux', 'Pulcherrima', 'Vindemiatrix', 'Sulafat'];
const MALE = ['Puck', 'Charon', 'Fenrir', 'Orus', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Algenib', 'Rasalgethi', 'Alnilam', 'Schedar', 'Achird', 'Zubenelgenubi', 'Sadachbia', 'Sadaltager'];
const SHE = /\b(female|woman|women|girl|lady|feminine|wanita|perempuan|cewek|ibu|she|her)\b/i, HE = /\b(male|man|men|boy|guy|masculine|pria|laki|cowok|bapak|he|his)\b/i;
// 'P', 'L', atau '' kalau tidak bisa dipastikan. v: { id, gender?, text? } atau nama suara
export function voiceGender(v) {
  const id = typeof v === 'string' ? v : v?.id ?? '', g = String(v?.gender ?? v?.ssmlGender ?? '').toLowerCase();
  if (/^f|^wanita|^perempuan/.test(g)) return 'P';
  if (/^m|^pria|^laki/.test(g)) return 'L';
  const name = id.split(/[/:]/).pop();
  if (FEMALE.some((n) => n.toLowerCase() === name.toLowerCase())) return 'P';
  if (MALE.some((n) => n.toLowerCase() === name.toLowerCase())) return 'L';
  const text = `${v?.label ?? ''} ${v?.text ?? ''}`, she = SHE.test(text), he = HE.test(text);
  return she && !he ? 'P' : he && !she ? 'L' : '';
}
// suara yang jelas berlawanan dengan jenis kelamin karakter dibuang
export const fitsGender = (v, gender) => { const g = voiceGender(v); return !g || g === (gender === 'L' ? 'L' : 'P'); };

export function commonVoice(c, fallback = 'Aoede') {
  const age = umur(c.birth);
  if (c.gender === 'L') return age >= 55 ? 'Algenib' : age >= 40 ? 'Charon' : 'Puck';
  return age !== null && age <= 25 ? 'Leda' : age >= 40 ? 'Gacrux' : voiceGender(fallback) === 'P' ? fallback : 'Aoede';
}
