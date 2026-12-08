// Jiwa karakter: suasana hati (cepat berubah, pulih seiring waktu), hubungan (berubah pelan), dan perkembangan sifat.
import fs from 'node:fs';
import path from 'node:path';

const MOOD = { senang: [50, 24], sedih: [5, 36], marah: [0, 18], cemas: [5, 24], cemburu: [0, 14], ngambek: [0, 10], kecewa: [0, 48], kangen: [0, 48], malu: [0, 6], minder: [5, 48], bersalah: [0, 24], iri: [0, 18], bosan: [5, 8], capek: [10, 8] }; // [normal, jam sampai reda separuh]
const BOND = { akrab: 20, percaya: 50, sayang: 10 };
// Seberapa kuat tiap temperamen merasakan emosi
const TEMPER = { Sabar: { marah: 0.5, sedih: 0.8, cemas: 0.6 }, Seimbang: {}, Sensitif: { sedih: 1.5, cemas: 1.4, marah: 1.1 }, 'Gampang marah': { marah: 1.6, sedih: 0.8 }, Cemburuan: { cemburu: 1.7, iri: 1.4, cemas: 1.2 }, Manja: { ngambek: 1.6, kangen: 1.5, cemburu: 1.2 }, Dramatis: { ngambek: 1.5, sedih: 1.4, marah: 1.2, kecewa: 1.4, senang: 1.2 }, Cuek: { cemburu: 0.5, ngambek: 0.5, kangen: 0.6, sedih: 0.7 } };
export const TEMPERS = Object.keys(TEMPER);
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(+v) ? +v : 0));
const line = (v, n = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const fresh = (at) => ({ mood: Object.fromEntries(Object.entries(MOOD).map(([k, [v]]) => [k, v])), bond: { ...BOND }, reason: '', unresolved: '', growth: [], at });

const NAME = { marah: ['Kesal', 'Marah'], sedih: ['Sedih', 'Sedih banget'], cemas: ['Gelisah', 'Gelisah banget'], cemburu: ['Cemburu', 'Cemburu berat'], ngambek: ['Ngambek', 'Ngambek berat'], kecewa: ['Kecewa', 'Kecewa berat'], kangen: ['Kangen', 'Kangen banget'], malu: ['Salting', 'Malu banget'], minder: ['Minder', 'Minder banget'], bersalah: ['Merasa bersalah', 'Merasa bersalah banget'], iri: ['Iri', 'Iri banget'], bosan: ['Bosan', 'Bosan banget'], capek: ['Capek', 'Capek banget'] };
export function label({ mood: m }) {
  const top = Object.keys(NAME).map((k) => [k, m[k] ?? 0]).sort((a, b) => b[1] - a[1]);
  const [k, v] = top[0];
  if (v >= 25 && v >= m.senang - 30) {
    const name = NAME[k][v >= 60 ? 1 : 0], [k2, v2] = top[1];
    return v2 >= 35 && v2 >= v - 20 ? `${name}, ${NAME[k2][0].toLowerCase()}` : name; // perasaan campur aduk
  }
  return m.senang >= 80 ? 'Senang banget' : m.senang >= 62 ? 'Senang' : m.senang <= 30 ? 'Lesu' : 'Biasa aja';
}
const strong = (m) => Object.entries(m).filter(([k, v]) => v >= 15 && k !== 'senang').sort((a, b) => b[1] - a[1]).slice(0, 6);
const affection = ({ bond: b }) => (b.sayang >= 75 ? 'sayang banget' : b.sayang >= 50 ? 'sayang' : b.sayang >= 30 ? 'mulai nyaman' : 'biasa');
const closeness = ({ bond: b }) => (b.akrab >= 75 ? 'sahabat dekat' : b.akrab >= 50 ? 'teman akrab' : b.akrab >= 30 ? 'sudah saling kenal' : 'masih baru kenal');
const trust = ({ bond: b }) => (b.percaya >= 70 ? 'sangat percaya' : b.percaya >= 40 ? 'cukup percaya' : 'agak sulit percaya');

export function createSoul(file) {
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };
  const write = (all) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(all, null, 2)); fs.renameSync(`${file}.tmp`, file); };
  // Keadaan saat ini: emosi mereda seiring waktu, hubungan tidak
  function get(id, now = Date.now()) {
    const s = read()[id];
    if (!s?.mood || !s.bond) return fresh(now);
    const hours = Math.max(0, now - s.at) / 3600000;
    const mood = Object.fromEntries(Object.entries(MOOD).map(([k, [base, half]]) => [k, Math.round(base + (clamp(s.mood[k] ?? base, 0, 100) - base) * 0.5 ** (hours / half))]));
    const bond = { ...BOND, ...s.bond };
    // makin akrab, makin kangen kalau lama tidak ngobrol
    if (bond.akrab >= 30) mood.kangen = Math.min(100, mood.kangen + Math.round(Math.min(60, (Math.max(0, now - (s.talked ?? s.at)) / 86400000) * 10 * (bond.akrab / 60))));
    return { ...fresh(now), ...s, mood, bond, at: Math.max(now, s.at) };
  }
  return {
    get,
    remove(id) { const all = read(); delete all[id]; write(all); },
    // Pengaruh obrolan tulis: kecil, alasan lama dipertahankan
    chat(id, d, temper, at = Date.now()) {
      const s = get(id, at), k = TEMPER[temper] ?? {};
      for (const m of Object.keys(MOOD)) s.mood[m] = Math.round(clamp(s.mood[m] + clamp(d?.mood?.[m], -15, 15) * (k[m] ?? 1), 0, 100));
      for (const b of Object.keys(BOND)) s.bond[b] = Math.round(clamp(s.bond[b] + clamp(d?.bond?.[b], -4, 3), 0, 100));
      s.mood.kangen = Math.round(s.mood.kangen * 0.6); s.talked = at;
      write({ ...read(), [id]: s });
    },
    // Pengaruh kecil dari kejadian hidupnya sendiri
    nudge(id, mood, at = Date.now()) {
      const s = get(id, at);
      for (const m of Object.keys(MOOD)) s.mood[m] = Math.round(clamp(s.mood[m] + clamp(mood?.[m], -12, 12), 0, 100));
      const old = read()[id];
      if (!old) s.at = at;
      // kangen dihitung dari obrolan terakhir, jadi jangan ikut tersimpan
      s.mood.kangen = old?.mood?.kangen ?? 0;
      write({ ...read(), [id]: { ...s, talked: old?.talked ?? old?.at ?? at } });
    },
    // d = hasil analisis satu panggilan; perubahan dibatasi supaya tidak melompat
    apply(id, d, temper, at = Date.now()) {
      const s = get(id, at), k = TEMPER[temper] ?? {};
      s.mood.kangen = Math.round(s.mood.kangen * 0.4); // sudah terobati karena ngobrol
      for (const m of Object.keys(MOOD)) s.mood[m] = Math.round(clamp(s.mood[m] + clamp(d?.mood?.[m], -60, 60) * (k[m] ?? 1), 0, 100));
      for (const b of Object.keys(BOND)) s.bond[b] = Math.round(clamp(s.bond[b] + clamp(d?.bond?.[b], -20, 15), 0, 100));
      s.reason = line(d?.reason); s.unresolved = line(d?.unresolved);
      const g = line(d?.growth, 200);
      if (g && !s.growth.includes(g)) s.growth = [...s.growth, g].slice(-30);
      s.talked = at;
      write({ ...read(), [id]: s });
      return s;
    },
    describe(id, now) {
      const s = get(id, now);
      return [
        `Suasana hati sekarang: ${label(s)} (dari 100: ${[['senang', s.mood.senang], ...strong(s.mood)].map(([k, v]) => `${k} ${v}`).join(', ')}).`,
        s.reason && `Penyebab terakhir: ${s.reason}`,
        s.unresolved && `Masih mengganjal: ${s.unresolved}`,
        `Hubungan dengan pengguna: ${closeness(s)}, ${trust(s)}, ${affection(s)}.`,
        s.growth.length && `Perubahan dirimu karena obrolan kalian: ${s.growth.join(' | ')}`,
      ].filter(Boolean).map((x) => `- ${x}`).join('\n');
    },
    view(id) { const s = get(id); return { label: label(s), closeness: closeness(s), trust: trust(s), affection: affection(s), mood: s.mood, strong: strong(s.mood), reason: s.reason, unresolved: s.unresolved, growth: s.growth }; },
  };
}
