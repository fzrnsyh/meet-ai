// Menyimpan karakter di data/karakter.json
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { RINA } from './persona.js';
import { TEMPERS } from './soul.js';
import { cleanTraits } from './life.js';
import { umur } from './age.js';
import { TONES } from './tone.js';
import { ATTACHES, LOVES, RELATIONS, isRomance } from './feelings.js';

export const LEVELS = ['Menengah', 'Ahli', 'Pakar'];
export const STYLES = ['Santai', 'Sangat santai', 'Ceria', 'Tegas', 'Formal'];
const fail = (message) => { throw Object.assign(new Error(message), { status: 400 }); };
const text = (v, max, label) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  if (!s) fail(`${label} belum diisi.`);
  if (s.length > max) fail(`${label} terlalu panjang (maksimal ${max} huruf).`);
  return s;
};

export function clean(c) {
  if (!c || typeof c !== 'object') fail('Data karakter tidak valid.');
  const name = text(c.name, 40, 'Nama');
  if (!['P', 'L'].includes(c.gender)) fail('Jenis kelamin belum dipilih.');
  const learner = c.learner === true;
  const profession = learner && ['', 'Murid'].includes(String(c.profession ?? '').trim()) ? 'Karakter baru' : text(c.profession, 60, 'Profesi');
  const skills = learner ? [] : [...new Map((Array.isArray(c.skills) ? c.skills : []).map((s) => text(s, 40, 'Skill')).map((s) => [s.toLowerCase(), s])).values()];
  if (!learner && !skills.length) fail('Isi minimal satu skill.');
  if (skills.length > 10) fail('Skill maksimal 10.');
  if (!LEVELS.includes(c.level)) fail('Tingkat keahlian belum dipilih.');
  if (!STYLES.includes(c.style)) fail('Gaya bicara belum dipilih.');
  const voice = typeof c.voice === 'string' && /^[\w-]{0,80}$/.test(c.voice) ? c.voice : '';
  const birth = typeof c.birth === 'string' ? c.birth.trim() : '';
  const age = birth ? umur(birth) : null;
  if (birth && (age === null || age < 5 || age > 110)) fail('Tanggal lahir tidak valid. Umur karakter harus 5 sampai 110 tahun.');
  const relation = RELATIONS.includes(c.relation) ? c.relation : RELATIONS[0];
  if (isRomance(relation) && !(age > 18)) fail('Untuk hubungan romantis, isi tanggal lahir karakter dengan umur 19 tahun ke atas.');
  const free = (v) => (typeof v === 'string' ? v.trim() : ''); // tanpa batas panjang, baris baru dipertahankan
  const extra = (v, max, label) => (typeof v === 'string' && v.trim() ? text(v, max, label) : '');
  return { name, gender: c.gender, profession, skills, level: c.level, style: c.style, voice, relation, attach: ATTACHES.includes(c.attach) ? c.attach : ATTACHES[0], love: LOVES.includes(c.love) ? c.love : 'Waktu bareng', tone: TONES.includes(c.tone) ? c.tone : TONES[0], birth, learner, goal: extra(c.goal, 300, 'Cita-cita'), temper: TEMPERS.includes(c.temper) ? c.temper : 'Seimbang',
    expertise: free(c.expertise), ...(cleanTraits(c.traits) && { traits: cleanTraits(c.traits) }),
    background: free(c.background), likes: free(c.likes), dislikes: free(c.dislikes) };
}

export function createStore(file) {
  const write = (list) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(list, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  const read = () => {
    if (!fs.existsSync(file)) write([{ id: 'rina', ...RINA, voice: '' }]);
    try {
      const list = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(list)) throw new Error('bukan daftar');
      return list.flatMap((c) => { try { return c.id ? [{ id: c.id, ...clean(c) }] : []; } catch { return []; } });
    } catch (e) {
      const aside = `${file}.rusak-${Date.now()}`;
      fs.renameSync(file, aside);
      console.error(`File karakter rusak (${e.message}). Disimpan sebagai ${path.basename(aside)}.`);
      return read();
    }
  };
  return {
    list: read,
    get: (id) => read().find((c) => c.id === id),
    save(data, id) {
      const c = { id: id ?? randomUUID(), ...clean(data) };
      const list = read();
      const i = list.findIndex((x) => x.id === c.id);
      if (id && i < 0) throw Object.assign(new Error('Karakter tidak ditemukan.'), { status: 404 });
      if (i < 0) list.push(c); else list[i] = c;
      write(list);
      return c;
    },
    remove: (id) => write(read().filter((c) => c.id !== id)),
  };
}
