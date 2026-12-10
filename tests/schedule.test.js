import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { WebSocket } from 'ws';
import { createApp } from '../server/index.js'; import { createStore } from '../server/store.js'; import { createSchedule, cleanEvent, nextAt } from '../server/schedule.js'; import { buildInstruction, callingOut, RINA } from '../server/persona.js';
const first = (w) => new Promise((r) => w.once('message', (d) => r(JSON.parse(d))));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const ev = (o) => ({ title: 'Kelas', date: '2026-12-10', time: '19:00', people: ['rina'], repeat: 'Sekali', ...o });

test('waktu mulai berikutnya untuk tiap pola ulang', () => {
  const now = at(2026, 12, 10, 20); // Kamis 10 Des 2026, jam 20.00
  assert.equal(nextAt(ev({ date: '2026-12-11' }), now), at(2026, 12, 11, 19));
  assert.equal(nextAt(ev(), now), null, 'jadwal sekali yang sudah lewat');
  assert.equal(nextAt(ev(), at(2026, 12, 10, 19, 5)), at(2026, 12, 10, 19), 'telat 5 menit masih dihitung');
  assert.equal(nextAt(ev({ repeat: 'Setiap hari' }), now), at(2026, 12, 11, 19));
  assert.equal(nextAt(ev({ repeat: 'Hari kerja', date: '2026-12-01' }), at(2026, 12, 11, 20)), at(2026, 12, 14, 19), 'Jumat malam lompat ke Senin');
  assert.equal(nextAt(ev({ repeat: 'Setiap minggu' }), now), at(2026, 12, 17, 19));
  assert.equal(nextAt(ev({ repeat: 'Setiap hari', date: '2026-12-20' }), now), at(2026, 12, 20, 19), 'belum mulai sebelum tanggal pertama');
});

test('isi jadwal diperiksa', () => {
  assert.throws(() => cleanEvent(ev({ title: ' ' })), /Judul/);
  assert.throws(() => cleanEvent(ev({ date: '2026-02-30' })), /Tanggal/);
  assert.throws(() => cleanEvent(ev({ time: '25:00' })), /Jam/);
  assert.throws(() => cleanEvent(ev({ people: ['hantu'] }), (id) => id === 'rina'), /minimal satu/);
  assert.throws(() => cleanEvent(ev({ people: ['a', 'b', 'c', 'd'] })), /tiga/);
  const e = cleanEvent(ev({ kind: 'Aneh', repeat: 'Kadang', remind: 7, people: ['rina', 'rina'] }));
  assert.deepEqual([e.kind, e.repeat, e.remind, e.people], ['Rapat', 'Sekali', 10, ['rina']]);
});

test('simpan, ubah, hapus, dan karakter yang dihapus ikut keluar dari jadwal', () => {
  const s = createSchedule(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jadwal-')), 'jadwal.json'));
  const a = s.save(ev({ date: '2099-01-01', people: ['rina', 'budi'] }));
  const b = s.save(ev({ date: '2098-01-01', people: ['budi'] }));
  assert.deepEqual(s.list().map((e) => e.id), [b.id, a.id], 'yang paling dekat di depan');
  s.save(ev({ date: '2099-01-01', title: 'Kelas baru', people: ['rina'] }), undefined, a.id);
  assert.equal(s.get(a.id).title, 'Kelas baru');
  assert.throws(() => s.save(ev(), undefined, 'tidak-ada'), /tidak ditemukan/);
  s.forget('budi'); assert.deepEqual(s.list().map((e) => e.id), [a.id]);
  s.remove(a.id); assert.deepEqual(s.list(), []);
});

test('pembuka saat AI menelepon duluan dan bagian jadwal di instruksi', () => {
  assert.match(callingOut({ kind: 'Kelas', title: 'Bahasa Inggris' }), /menelepon pengguna duluan[\s\S]*"Bahasa Inggris"[\s\S]*ajak mulai kelas/);
  const x = buildInstruction(RINA, [], { plan: { kind: 'Kelas', title: 'Bahasa Inggris', agenda: 'tenses dasar' } });
  assert.match(x, /JADWAL PANGGILAN INI[\s\S]*tenses dasar[\s\S]*pengajar/);
  assert.doesNotMatch(buildInstruction(RINA), /JADWAL PANGGILAN INI/);
});

test('panggilan dari jadwal langsung diangkat, rapat memakai mode rapat', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jadwal-')), schedule = createSchedule(path.join(dir, 'jadwal.json'));
  const f = { opened: [], texts: [] }, closed = new Promise((r) => { f.close = r; });
  let rang = 0;
  const s = createApp({ store: createStore(path.join(dir, 'k.json')), schedule, apiKey: 'x', ring: () => { rang++; return { answer: true, ring: 0, note: '' }; }, openLive: async (o) => { f.opened.push(o.instruction); return { sendText: (x) => f.texts.push(x), sendAudio() {}, sendVideo() {}, close: () => f.close() }; } });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const h = `127.0.0.1:${s.address().port}`;
  const post = (body) => fetch(`http://${h}/api/schedule`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://${h}` }, body: JSON.stringify(body) });
  assert.equal((await post(ev({ people: ['hantu'] }))).status, 400);
  const plan = await (await post(ev({ kind: 'Rapat', title: 'Evaluasi proyek', date: '2099-01-01' }))).json();
  assert.equal((await (await fetch(`http://${h}/api/schedule`)).json())[0].id, plan.id);
  const w = new WebSocket(`ws://${h}/call?id=rina&jadwal=${plan.id}`, { origin: `http://${h}` }); await first(w); await wait(80);
  assert.equal(rang, 0, 'tanpa nada sambung');
  assert.match(f.opened[0], /MODE RAPAT[\s\S]*JADWAL PANGGILAN INI[\s\S]*Evaluasi proyek/);
  assert.ok(f.texts.some((x) => /menelepon pengguna duluan/.test(x)));
  w.close(); await closed;
});
