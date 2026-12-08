import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createMemory, kapan } from '../server/memory.js'; import { buildInstruction, RINA } from '../server/persona.js'; import { createRoom } from '../server/room.js';
const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mem-')), 'p');
const R = { id: 'rina', name: 'Rina' }, A = { id: 'aco', name: 'Aco' };
const L = [{ who: 'Rina', text: 'Halo' }, { who: 'Pengguna', text: ' Kucingku itu namanya Moli ' }, { who: 'Rina', text: 'Lucu!' }];
test('tersimpan, diringkas, dan terbaca setelah aplikasi dibuka ulang', async () => {
  const d = temp(), m = createMemory(d, { analyze: async (_i, t) => (assert.match(t, /Moli/), { summary: 'Pengguna punya kucing Moli.' }) });
  await m.begin().finish([R], L); const n = createMemory(d);
  assert.match(n.context('rina'), /kucing Moli\./); assert.match(n.search('rina', 'nama kucing'), /Moli/); assert.equal(n.context('aco'), ''); assert.match(n.search('aco', 'kucing'), /nggak ingat/);
});
test('ringkasan gagal: cuplikan tetap diingat lalu dicoba lagi', async () => {
  const d = temp(); await createMemory(d, { analyze: async () => { throw new Error('kuota'); } }).begin().finish([R], L);
  assert.match(createMemory(d).context('rina'), /cuplikan.*Moli|Moli/s); const m = createMemory(d, { analyze: async () => ({ summary: 'OK ringkas' }) }); await m.tidy(); assert.match(m.context('rina'), /OK ringkas/);
});
test('tanpa ucapan pengguna tidak disimpan; panggilan berjalan belum jadi ingatan', async () => {
  const m = createMemory(temp()); await m.begin().finish([R], [L[0]]); assert.equal(m.list('rina').length, 0);
  const c = m.begin(); c.save([R], L); assert.equal(m.list('rina').length, 0); c.finish([R], L); assert.equal(m.list('rina').length, 1);
});
test('lupa satu karakter tidak menghapus ingatan yang lain', () => {
  const m = createMemory(temp()); m.begin().finish([R, A], L); const id = m.list('rina')[0].id;
  m.forget('../x', 'rina'); m.forget(id, 'rina'); assert.equal(m.list('rina').length, 0); assert.match(m.context('aco'), /bersama|Moli/); m.forgetAll('aco'); assert.equal(m.list('aco').length, 0);
});
test('dihapus saat sedang diringkas: tidak muncul lagi', async () => {
  let go; const m = createMemory(temp(), { analyze: () => new Promise((r) => { go = r; }) }); const p = m.begin().finish([R], L); await new Promise((r) => setTimeout(r, 10)); m.forgetAll('rina'); go({ summary: 'x' }); await p; assert.equal(m.list('rina').length, 0);
});
test('file rusak diabaikan, ingatan panjang dibatasi', async () => {
  const d = temp(), m = createMemory(d, { analyze: async () => ({ summary: 'x'.repeat(2000) }) }); for (let i = 0; i < 12; i++) await m.begin().finish([R], L); await m.tidy(); await m.tidy();
  fs.writeFileSync(path.join(d, 'rusak.json'), '{'); assert.equal(m.list('rina').length, 12); assert.ok(m.context('rina').length < 12500);
});
test('instruksi memuat ingatan', () => { assert.match(buildInstruction(RINA, [], { memory: 'Kucing Moli', now: 'Senin' }), /Senin[\s\S]*Kucing Moli/); assert.match(buildInstruction(RINA), /belum pernah ngobrol/); });
test('alat ingat dijawab, catatan panggilan lengkap', async () => {
  let ev, reply; const room = createRoom({ send() {}, recall: (c, q) => `${c.name}:${q}`, open: async (c, o) => { ev = o.onEvent; return { sendText() {}, respond: (_e, r) => { reply = r; }, close() {} }; } });
  await room.add({ ...R, profession: 'p', skills: ['s'] }); ev({ type: 'recall', query: 'kucing' }); assert.equal(reply, 'Rina:kucing'); room.text('halo'); assert.deepEqual(room.record(), [[{ ...R, ranges: [[0, null]] }], [{ who: 'Pengguna', text: 'halo' }]]);
});

test('yang datang telat atau pulang duluan hanya ingat yang ia dengar', async () => {
  const d = temp(), m = createMemory(d, { analyze: async (_i, t) => ({ summary: `R:${t}` }) });
  const lines = ['rahasia satu ya bro', 'tengah dua ya bro', 'akhir tiga ya bro'].map((text) => ({ who: 'Pengguna', text }));
  await m.begin().finish([{ ...R, ranges: [[0, null]] }, { ...A, ranges: [[1, 2]] }], lines);
  assert.match(m.context('rina'), /rahasia satu[\s\S]*akhir tiga/); const a = m.context('aco'); assert.match(a, /tengah dua/); assert.doesNotMatch(a, /rahasia|akhir/);
  assert.match(m.search('aco', 'rahasia'), /nggak ingat/); m.forgetAll('rina'); assert.match(m.context('aco'), /tengah/);
});
test('sebutan waktu', () => {
  const n = new Date(2026, 11, 7, 12).getTime(), at = (d, h) => new Date(2026, 11, d, h).getTime();
  assert.match(kapan(at(7, 8), n), /tadi/); assert.equal(kapan(at(6, 23), n), 'kemarin'); assert.equal(kapan(at(4, 1), n), '3 hari lalu'); assert.equal(kapan(at(-1, 1), n), 'seminggu lalu');
});
test('anggota baru tidak menerima obrolan sebelum ia masuk', async () => {
  const s = {}; const room = createRoom({ send() {}, open: async (c, o) => (s[c.id] = { ev: o.onEvent, t: [], sendText(x) { this.t.push(x); }, close() {} }) });
  await room.add({ ...R, profession: 'p', skills: ['s'] }); room.text('rahasia kita'); await room.add({ ...A, profession: 'p', skills: ['s'] });
  assert.doesNotMatch(s.aco.t.join(), /rahasia/); room.text('halo aco'); room.remove('aco'); room.text('sudah pergi');
  const [[, aco], log] = room.record(), [[x, y]] = aco.ranges; assert.deepEqual(log.slice(x, y).map((l) => l.text), ['halo aco']);
});

test('hemat kuota: satu permintaan untuk satu panggilan, nol untuk obrolan sangat singkat', async () => {
  let n = 0; const felt = []; const m = createMemory(temp(), { analyze: async (ids) => { n++; return { summary: 's', people: Object.fromEntries(ids.map((i) => [i, { reason: i }])) }; }, apply: (id, d) => felt.push(id + d.reason) });
  await m.begin().finish([R, A], L); await m.tidy(); assert.equal(n, 1); assert.deepEqual(felt, ['rinarina', 'acoaco']);
  await m.begin().finish([R], [{ who: 'Pengguna', text: 'halo' }]); await m.tidy(); assert.equal(n, 1); assert.equal(m.list('rina').length, 2);
});
