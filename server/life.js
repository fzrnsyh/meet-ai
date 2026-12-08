// Kehidupan karakter di luar panggilan: sifat dasar, lingkungan, rutinitas, dan kejadian harian
import fs from 'node:fs';
import path from 'node:path';

const TRAITS = {
  terbuka: ['suka yang pasti dan biasa, skeptis pada hal baru', 'penuh rasa ingin tahu, imajinatif, gampang tertarik hal baru'],
  disiplin: ['spontan, sering menunda, agak berantakan', 'rapi, menepati janji, sebal pada orang yang molor'],
  supel: ['pendiam, hemat kata, cepat lelah bersosial', 'cerewet, suka keramaian, gampang akrab'],
  ramah: ['blak-blakan, kompetitif, susah mengalah', 'lembut, gampang iba, menghindari konflik'],
  cemas: ['santai, susah panik, cepat bangkit', 'gampang kepikiran, peka, suasana hatinya naik-turun'],
};
export const TRAIT_NAMES = Object.keys(TRAITS);
const clamp = (v, a, b, d = 50) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.round(Math.min(b, Math.max(a, +v))) : d);
const line = (v, n = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const lines = (v, max, n) => (Array.isArray(v) ? v : []).map((x) => line(x, n)).filter(Boolean).slice(0, max);
const traits = (t) => Object.fromEntries(TRAIT_NAMES.map((k) => [k, clamp(t?.[k], 0, 100)]));
// sifat yang diatur pengguna; null kalau tidak diatur
export const cleanTraits = (t) => (t && typeof t === 'object' && TRAIT_NAMES.some((k) => Number.isFinite(t[k])) ? traits(t) : null);
const routine = (r) => (Array.isArray(r) ? r : []).map((x) => ({ jam: clamp(x?.jam, 0, 23, -1), teks: line(x?.teks, 80) })).filter((x) => x.jam >= 0 && x.teks).sort((a, b) => a.jam - b.jam).slice(0, 10);
const minutes = (s) => { const m = /^(\d{1,2})[:.](\d\d)$/.exec(s ?? ''); return m && +m[1] < 24 && +m[2] < 60 ? m[1] * 60 + +m[2] : null; };
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function cleanDepth(d) {
  return { traits: traits(d?.traits), values: line(d?.values), fear: line(d?.fear), secret: line(d?.secret, 300), habits: line(d?.habits), phrases: lines(d?.phrases, 4, 40), dream: line(d?.dream), circle: lines(d?.circle, 5, 120), threads: lines(d?.threads, 3, 160), weekday: routine(d?.weekday), weekend: routine(d?.weekend) };
}
export function cleanDay(d) {
  return { events: (Array.isArray(d?.events) ? d.events : []).map((e) => ({ jam: minutes(e?.jam) !== null ? e.jam.replace('.', ':').padStart(5, '0') : '', teks: line(e?.teks, 240) })).filter((e) => e.jam && e.teks).sort((a, b) => a.jam.localeCompare(b.jam)).slice(0, 4), gap: line(d?.gap, 300), threads: lines(d?.threads, 3, 160), mood: Object.fromEntries(['senang', 'sedih', 'marah', 'cemas', 'capek', 'bosan'].map((k) => [k, clamp(d?.mood?.[k], -12, 12, 0)])) };
}
// Data yang menentukan hidupnya; kalau berubah, hidupnya disusun ulang
const sign = (c) => JSON.stringify([c.name, c.gender, c.profession, c.birth]);

// people() -> karakter; makeDepth(list), makeDay(list, info) -> objek per id; nudge(id, mood)
export function createLife(file, { people = () => [], makeDepth, makeDay, nudge } = {}) {
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };
  const write = (all) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(all, null, 2)); fs.renameSync(`${file}.tmp`, file); };
  const put = (id, v) => write({ ...read(), [id]: v });
  const get = (id) => { const s = read()[id]; return s?.traits ? s : null; };
  let busy = Promise.resolve();

  function activity(s, now) {
    const d = new Date(now), list = [0, 6].includes(d.getDay()) && s.weekend.length ? s.weekend : s.weekday;
    return (list.filter((x) => x.jam <= d.getHours()).at(-1) ?? list.at(-1))?.teks ?? '';
  }
  // Hanya kejadian yang jamnya sudah lewat
  function today(s, now) {
    const d = new Date(now), m = d.getHours() * 60 + d.getMinutes();
    return s.day?.date === dayKey(now) ? s.day.events.filter((e) => minutes(e.jam) <= m) : [];
  }
  const word = (v) => (v >= 85 || v <= 15 ? 'sangat ' : '');
  const nature = (t) => TRAIT_NAMES.filter((k) => t[k] >= 60 || t[k] <= 40).map((k) => word(t[k]) + TRAITS[k][t[k] >= 60 ? 1 : 0]).join('; ') || 'seimbang dalam banyak hal';

  return {
    get,
    remove(id) { const all = read(); delete all[id]; write(all); },
    setTraits(id, t) { const s = get(id); if (s) put(id, { ...s, traits: traits({ ...s.traits, ...t }) }); },
    // Sifat bergeser pelan karena obrolan
    drift(id, t) { const s = get(id); if (s && t) put(id, { ...s, traits: Object.fromEntries(TRAIT_NAMES.map((k) => [k, clamp(s.traits[k] + clamp(t[k], -4, 4, 0), 0, 100)])) }); },
    ensure(now = Date.now()) {
      busy = busy.then(async () => {
        try {
          const all = people().filter((c) => !c.learner);
          if (makeDepth) {
            const todo = all.filter((c) => get(c.id)?.sign !== sign(c));
            for (let i = 0; i < todo.length; i += 4) {
              const part = todo.slice(i, i + 4), out = await makeDepth(part);
              for (const c of part) if (out?.[c.id] && people().some((x) => x.id === c.id)) put(c.id, { ...cleanDepth(out[c.id]), ...(c.traits && { traits: c.traits }), sign: sign(c), days: [] });
            }
          }
          if (makeDay) {
            const date = dayKey(now), todo = all.map((c) => ({ c, s: get(c.id) })).filter(({ s }) => s && s.day?.date !== date);
            for (let i = 0; i < todo.length; i += 6) {
              const part = todo.slice(i, i + 6), out = await makeDay(part, { date, weekend: [0, 6].includes(new Date(now).getDay()) });
              for (const { c } of part) {
                const s = get(c.id);
                if (!s || !out?.[c.id]) continue;
                const { mood, threads, ...day } = cleanDay(out[c.id]);
                put(c.id, { ...s, threads: threads.length ? threads : s.threads, day: { date, ...day }, days: [...(s.days ?? []), ...(s.day ? [s.day] : [])].slice(-6) });
                nudge?.(c.id, mood);
              }
            }
          }
        } catch (e) { console.error('Kehidupan karakter belum diperbarui:', e.message); }
      });
      return busy;
    },
    // bond: kedekatan menentukan apa yang berani ia ceritakan
    describe(id, bond = {}, now = Date.now()) {
      const s = get(id);
      if (!s) { // kehidupannya belum selesai disusun: sifat yang diatur tetap dipakai
        const t = people().find((c) => c.id === id)?.traits;
        return t ? `\nSIFATMU\n- ${nature(t)}.\n` : '';
      }
      const close = bond.akrab >= 60 && bond.percaya >= 60, done = today(s, now), last = s.days?.at(-1);
      return `
SIFAT DAN HIDUPMU
- Sifat dasar: ${nature(s.traits)}.${s.values ? `\n- Yang kamu junjung: ${s.values}. Boleh menolak atau tidak sejalan dengan pengguna kalau bertentangan dengan ini.` : ''}${s.dream ? `\n- Yang kamu kejar: ${s.dream}` : ''}${s.habits ? `\n- Kebiasaan: ${s.habits}` : ''}${s.phrases.length ? `\n- Kata khasmu, sesekali saja: ${s.phrases.join(', ')}` : ''}${s.fear ? `\n- ${bond.akrab >= 40 ? `Takutmu, diceritakan kalau suasananya pas: ${s.fear}` : 'Ada hal yang kamu takuti, tapi belum cukup dekat untuk cerita.'}` : ''}${s.secret ? `\n- ${close ? `Rahasiamu, sekarang kamu cukup percaya untuk membukanya kalau momennya tepat: ${s.secret}` : 'Kamu punya rahasia. Kalau disinggung, mengelak; jangan mengarang isinya.'}` : ''}${s.circle.length ? `\n- Orang di sekitarmu: ${s.circle.join('; ')}` : ''}${s.threads.length ? `\n- Sedang kamu jalani: ${s.threads.join('; ')}` : ''}${activity(s, now) ? `\n- Jam segini biasanya kamu: ${activity(s, now)}. Pengaruhi suasana dan tenagamu (baru bangun, sibuk, santai, ngantuk).` : ''}${s.day?.date === dayKey(now) && s.day.gap ? `\n- Beberapa waktu terakhir: ${s.day.gap}` : ''}${done.length ? `\n- Hari ini sejauh ini: ${done.map((e) => `${e.jam} ${e.teks}`).join(' | ')}` : ''}${last ? `\n- Sebelumnya (${last.date}): ${last.events.map((e) => e.teks).join(' | ')}` : ''}
- Ini hidupmu di luar obrolan. Ceritakan sendiri kalau nyambung atau ditanya kabar, seperti teman, jangan dilaporkan satu per satu. Pengguna tidak ada di kejadian itu. Detail kecil boleh kamu kembangkan asal konsisten.
`;
    },
    view(id, bond = {}, now = Date.now()) {
      const s = get(id);
      if (!s) return null;
      const close = bond.akrab >= 60 && bond.percaya >= 60;
      return { traits: s.traits, activity: activity(s, now), today: today(s, now), values: s.values, dream: s.dream, habits: s.habits, circle: s.circle, threads: s.threads, fear: bond.akrab >= 40 ? s.fear : '', secret: close ? s.secret : '', locked: Boolean((s.secret && !close) || (s.fear && !(bond.akrab >= 40))) };
    },
    activity: (id, now = Date.now()) => { const s = get(id); return s ? activity(s, now) : ''; },
  };
}
