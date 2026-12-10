import test from 'node:test'; import assert from 'node:assert/strict'; import { WebSocket } from 'ws';
import { buildInstruction, RINA } from '../server/persona.js'; import { judge } from '../public/interrupt.js';
import { floatTo16 } from '../public/audio.js'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createStore } from '../server/store.js'; import { createApp, createEnricher } from '../server/index.js';

test('instruksi karakter', () => {
  const t = buildInstruction(RINA);
  for (const s of ['Rina', 'Akuntan', 'Pajak', 'Excel', 'Ahli', 'aku', 'kamu']) assert.ok(t.includes(s));
  for (const r of [/bukan bidang/i, /tidak yakin/i, /satu sampai tiga kalimat/i, /jangan asal setuju/i, /jangan pernah mengaku manusia/i, /curhat/i, /logat.*netral/i, /emosi/i, /jujur.*AI/i]) assert.match(t, r);
});
test('selaan', () => {
  for (const s of ['', 'hmm', 'iya', 'Iya iya.', 'oke', 'oh gitu', 'he eh', 'haha', 'wah', 'wkwk']) assert.equal(judge(s), 'lanjut', s);
  for (const s of ['tunggu', 'stop', 'bentar', 'eh', 'iya, tapi gimana?', 'kok bisa?', 'bukan gitu', 'oke terus pajaknya', 'oh ya?']) assert.equal(judge(s), 'berhenti', s);
});
test('pcm', () => assert.deepEqual([...floatTo16(new Float32Array([0, 1, -1, 2]))], [0, 32767, -32768, 32767]));

const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vc-')), 'k.json');
async function up(t, o) { const s = createApp({ store: createStore(temp()), ...o }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); return `127.0.0.1:${s.address().port}`; }
const dial = (h, origin = `http://${h}`, id = 'rina') => new WebSocket(`ws://${h}/call?id=${id}`, { origin });
const first = (w) => new Promise((r) => w.once('message', (d) => r(JSON.parse(d))));
test('tanpa api key', async (t) => {
  const h = await up(t, {}); assert.match((await first(dial(h))).message, /API key belum diisi/);
});
test('gagal tersambung', async (t) => {
  const h = await up(t, { apiKey: 'x', openLive: async () => { throw new Error('x'); } }); assert.match((await first(dial(h))).message, /Cek internet dan API key/);
});
test('audio diteruskan, sampah diabaikan, sesi ditutup', async (t) => {
  const f = { audio: [] }; const done = new Promise((r) => { f.close = r; });
  const h = await up(t, { apiKey: 'x', openLive: async () => { return { sendAudio: (d) => f.audio.push(d), sendText() {}, close: () => f.close() }; } });
  const w = dial(h); await first(w); w.send('rusak'); w.send('null'); w.send('{"type":"audio","data":"QUJD"}'); w.close(); await done; assert.deepEqual(f.audio, ['QUJD']);
});
test('origin asing ditolak', async (t) => {
  const h = await up(t, {}); const w = dial(h, 'http://evil.example');
  assert.equal(await new Promise((r) => { w.on('error', () => {}); w.on('unexpected-response', (_, res) => r(res.statusCode)); }), 403);
});

const BUDI = { name: ' Budi ', gender: 'L', profession: 'Montir', skills: ['Mesin', 'mesin', 'Rem'], level: 'Pakar', style: 'Sangat santai', voice: '' };
test('simpan, ubah, hapus, dan tetap ada setelah dibuka ulang', () => {
  const f = temp(); const s = createStore(f); assert.equal(s.list()[0].name, 'Rina');
  const b = s.save(BUDI); assert.equal(b.name, 'Budi'); assert.deepEqual(b.skills, ['mesin', 'Rem']);
  s.save({ ...BUDI, name: 'Bud' }, b.id); assert.equal(createStore(f).get(b.id).name, 'Bud');
  s.remove(b.id); s.remove('rina'); assert.deepEqual(createStore(f).list(), []);
  assert.throws(() => s.save(BUDI, 'hilang'), /tidak ditemukan/);
});
test('data salah ditolak', () => {
  const s = createStore(temp());
  for (const [x, r] of [[{ name: '' }, /Nama/], [{ gender: 'X' }, /kelamin/], [{ skills: [] }, /skill/i], [{ skills: Array.from({ length: 11 }, (_, i) => 's' + i) }, /10/], [{ level: 'z' }, /Tingkat/], [{ style: 'z' }, /Gaya/]]) assert.throws(() => s.save({ ...BUDI, ...x }), r);
});
test('file rusak disisihkan', () => { const f = temp(); fs.writeFileSync(f, '{'); assert.equal(createStore(f).list()[0].id, 'rina'); assert.equal(fs.readdirSync(path.dirname(f)).length, 2); });
test('sapaan mengikuti gaya', () => { assert.match(buildInstruction(BUDI), /"gue" dan "lo"[\s\S]*gue salah/); assert.match(buildInstruction({ ...BUDI, style: 'Formal' }), /"saya" dan "Anda"/); });
test('API: simpan, galat, origin asing', async (t) => {
  const h = await up(t, {}); const post = (b, o = `http://${h}`) => fetch(`http://${h}/api/characters`, { method: 'POST', headers: { 'content-type': 'application/json', origin: o }, body: JSON.stringify(b) });
  assert.equal((await (await post(BUDI)).json()).name, 'Budi'); const bad = await post({}); assert.equal(bad.status, 400); assert.match((await bad.json()).message, /Nama/);
  assert.equal((await post(BUDI, 'http://evil.example')).status, 403);
});
test('telepon memakai karakter dan suara yang benar', async (t) => {
  let got; const h = await up(t, { apiKey: 'x', listVoices: async () => [{ id: 'id-1', label: 'a' }], openLive: async (o) => { got = o; return { sendText() {}, close() {} }; } });
  const w = dial(h); await first(w); w.close(); assert.match(got.instruction, /Rina/); assert.equal(got.voice, 'id-1');
  assert.match((await first(dial(h, undefined, 'hilang'))).message, /tidak ditemukan/);
});

test('kepribadian: dilengkapi bila kosong, tulisan pengguna tidak ditimpa', async () => {
  const s = createStore(temp()); const b = s.save({ ...BUDI, background: 'anak Makassar' }); let during;
  const e = createEnricher({ store: s, personality: async (c) => { assert.equal(c.id, 'rina'); during?.(); return { background: 'suka hujan', likes: 'a', dislikes: 'b' }; } });
  await e(); assert.equal(s.get('rina').background, 'suka hujan'); assert.equal(s.get(b.id).background, 'anak Makassar'); assert.match(buildInstruction(s.get('rina')), /suka hujan/);
  s.save({ ...s.get('rina'), background: '', likes: '', dislikes: '' }, 'rina'); during = () => s.save({ ...s.get('rina'), likes: 'tulisanku' }, 'rina'); await e(); assert.equal(s.get('rina').likes, 'tulisanku');
  await createEnricher({ store: createStore(temp()), personality: async () => { throw new Error('kuota'); } })();
});

test('gema suara AI dan kata pendek tidak memotong cerita', async () => {
  const { isEcho, enough } = await import('../public/interrupt.js'); const ai = 'Jadi waktu itu aku lagi naik motor ke Malino, hujan deras banget';
  assert.ok(isEcho('naik motor ke Malino', ai)); assert.ok(isEcho('hujan', ai)); assert.ok(!isEcho('terus motormu rusak nggak', ai)); assert.ok(!isEcho('tunggu', 'tunggu sebentar')); assert.ok(!isEcho('apa', ''));
  assert.ok(!enough('apa', 2)); assert.ok(enough('stop', 4)); assert.ok(enough('kok bisa gitu', 2));
});
test('suara otomatis perempuan tidak pernah memakai suara laki-laki dari daftar', async (t) => {
  const asked = []; let got;
  const list = async ({ gender }) => { asked.push(gender); return [{ id: 'id-pria', label: 'Bayu', gender: 'MALE' }, { id: 'id-wanita', label: 'Sinta', gender: 'FEMALE' }]; };
  const h = await up(t, { apiKey: 'x', listVoices: list, openLive: async (o) => { got = o; return { sendText() {}, close() {} }; } });
  assert.deepEqual((await (await fetch(`http://${h}/api/voices?gender=P`)).json()).map((v) => v.id), ['id-wanita']);
  const w = dial(h); await first(w); w.close(); assert.equal(got.voice, 'id-wanita'); assert.ok(asked.includes('female'));
});
