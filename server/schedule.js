// Jadwal meeting atau kelas di data/jadwal.json. Saat jamnya tiba, AI yang menelepon duluan.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const KINDS = ['Rapat', 'Kelas', 'Ngobrol'];
export const REPEATS = ['Sekali', 'Setiap hari', 'Hari kerja', 'Setiap minggu'];
export const REMINDS = [0, 5, 10, 15, 30, 60]; // menit sebelum mulai
export const GRACE = 10 * 60000; // telat membuka aplikasi sampai 10 menit: telepon tetap masuk

const fail = (message) => { throw Object.assign(new Error(message), { status: 400 }); };
const line = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const day = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s ?? ''); if (!m) return null; const d = new Date(+m[1], m[2] - 1, +m[3]); return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? d : null; };

// known(id) -> apakah karakter itu ada
export function cleanEvent(e, known = () => true) {
  if (!e || typeof e !== 'object') fail('Data jadwal tidak valid.');
  const title = line(e.title, 80);
  if (!title) fail('Judul jadwal belum diisi.');
  if (!day(e.date)) fail('Tanggal belum diisi.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time ?? '')) fail('Jam belum diisi.');
  const people = [...new Set(Array.isArray(e.people) ? e.people.filter((id) => typeof id === 'string' && known(id)) : [])];
  if (!people.length) fail('Pilih minimal satu karakter.');
  if (people.length > 3) fail('Paling banyak tiga karakter dalam satu jadwal.');
  const agenda = typeof e.agenda === 'string' ? e.agenda.trim().slice(0, 2000) : '';
  return { title, kind: KINDS.includes(e.kind) ? e.kind : KINDS[0], people, date: e.date, time: e.time, repeat: REPEATS.includes(e.repeat) ? e.repeat : REPEATS[0], remind: REMINDS.includes(+e.remind) ? +e.remind : 10, agenda };
}

// Waktu mulai berikutnya (milidetik), termasuk yang baru mulai kurang dari GRACE lalu; null kalau sudah lewat
export function nextAt(e, now = Date.now()) {
  const first = day(e.date);
  if (!first) return null;
  const [h, m] = e.time.split(':').map(Number);
  const from = new Date(Math.max(first.getTime(), now - 86400000 - GRACE));
  from.setHours(0, 0, 0, 0);
  for (let i = 0; i < 400; i++) {
    const t = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m);
    if (t < first) continue;
    const w = t.getDay();
    const once = e.repeat === 'Sekali' || !REPEATS.includes(e.repeat);
    const fits = once ? t.toDateString() === first.toDateString() : e.repeat === 'Setiap hari' || (e.repeat === 'Hari kerja' && w > 0 && w < 6) || (e.repeat === 'Setiap minggu' && w === first.getDay());
    if (fits && t.getTime() >= now - GRACE) return t.getTime();
    if (once && t.toDateString() !== first.toDateString() && t > first) return null; // jadwal sekali yang sudah lewat
  }
  return null;
}

export function createSchedule(file) {
  const read = () => { try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (list) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(list, null, 2)); fs.renameSync(`${file}.tmp`, file); };
  return {
    // urut dari yang paling dekat; yang sudah lewat di belakang
    list(now = Date.now()) {
      return read().map((e) => ({ ...e, next: nextAt(e, now) })).sort((a, b) => (a.next ?? Infinity) - (b.next ?? Infinity));
    },
    get: (id) => read().find((e) => e.id === id),
    save(data, known, id) {
      const e = { id: id ?? randomUUID(), ...cleanEvent(data, known) };
      const list = read(), i = list.findIndex((x) => x.id === e.id);
      if (id && i < 0) throw Object.assign(new Error('Jadwal tidak ditemukan.'), { status: 404 });
      if (i < 0) list.push(e); else list[i] = e;
      write(list);
      return { ...e, next: nextAt(e) };
    },
    remove: (id) => write(read().filter((e) => e.id !== id)),
    // karakter dihapus: keluarkan dari jadwal, jadwal tanpa peserta ikut hilang
    forget(charId) { write(read().map((e) => ({ ...e, people: e.people.filter((p) => p !== charId) })).filter((e) => e.people.length)); },
  };
}
