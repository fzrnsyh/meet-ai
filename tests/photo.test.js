import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createPhotos, createPainter, portrait, fromDataUrl } from '../server/photo.js'; import { createApp } from '../server/index.js'; import { createStore } from '../server/store.js'; const generate = () => Array.from({ length: 100 }, (_, i) => ({ id: 'w' + i, name: 'Zulfikar' + i, gender: i % 2 ? 'P' : 'L', birth: `${1940 + (i % 80)}-01-01`, role: ['Akuntan', 'Dokter', 'Petani', 'Guru'][i % 4] })); import { umur } from '../server/age.js';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'foto-')), jpg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(5000, n)]);
test('deskripsi sesuai umur dan jenis kelamin, tanpa nama', () => { const all = generate('uji'); assert.ok(new Set(all.map((p) => portrait(p))).size > 80); for (const p of all) { const t = portrait(p), a = umur(p.birth); if (a <= 18 || a >= 30) assert.match(t, new RegExp(`${a} years? old`)); else assert.match(t, /adult (man|woman)/); assert.match(t, p.gender === 'L' ? /\b(man|boy)\b/ : /\b(woman|girl)\b/); if (a <= 18) { assert.doesNotMatch(t, /\b(man|woman)\b|jacket|makeup|beard/); } assert.match(t, /modestly dressed/); assert.ok(!t.includes(p.name)); } });
test('antrean: urut, gagal diulang, gambar kembar ditolak, buat ulang', async () => {
  const d = tmp(), list = ['a', 'b', 'c'].map((id) => ({ id, name: id, gender: 'P', birth: '1999-01-01' })); let n = 0, mode = 'ok'; const seeds = []; let ph; const waits = [];
  ph = createPhotos(d, { people: () => list, gap: 1, wait: async (ms) => { waits.push(ms); if (waits.length > 60) ph.stop(); }, paint: async (_p, s) => { seeds.push(s); n++; if (n === 1) throw Object.assign(new Error('x'), { status: 429 }); if (n === 4) return jpg(3); return jpg(n); } });
  await ph.run(); assert.equal(Object.keys(ph.status().photos).length, 3); assert.equal(waits[0], 60000); assert.equal(ph.status().error, ''); assert.equal(ph.file('../x'), ''); assert.ok(ph.file('a').endsWith('a.jpg'));
  const before = seeds.length; assert.ok(ph.again('b')); await ph.run(); await new Promise((r) => setTimeout(r, 50)); assert.equal(seeds.length, before + 1); assert.notEqual(seeds.at(-1), seeds[1]); assert.ok(!ph.again('zzz')); ph.remove('a'); assert.equal(ph.file('a'), '');
});
test('pelukis: alamat dan kegagalan', async () => { let u; const p = createPainter({}, async (x) => { u = x; return { ok: true, arrayBuffer: async () => jpg(1) }; }); assert.ok((await p('halo dunia', 5)).length > 4000); assert.match(u, /^https:\/\/image\.pollinations\.ai\/prompt\/halo%20dunia\?.*seed=5.*safe=true/); await assert.rejects(createPainter({}, async () => ({ ok: false, status: 402, text: async () => 'Retry after 18s' }))('x', 1), (e) => e.retry === 18); await assert.rejects(createPainter({}, async () => ({ ok: false, status: 429 }))('x', 1), /429/); });
test('foto pilihan pengguna: disimpan, tidak ditimpa foto AI, bisa kembali ke foto AI', async () => {
  const d = tmp(), list = [{ id: 'a', name: 'a', gender: 'P', birth: '1999-01-01' }]; let release, painted = 0;
  const ph = createPhotos(d, { people: () => list, gap: 1, wait: async () => {}, paint: async () => { painted++; await new Promise((r) => { release = r; }); return jpg(9); } });
  const running = ph.run(); await new Promise((r) => setImmediate(r));
  ph.put('a', jpg(1)); release(); await running; // foto AI selesai setelah pengguna mengunggah: diabaikan
  assert.equal(fs.readFileSync(ph.file('a'))[3], 1); assert.deepEqual(ph.status().own, ['a']); assert.equal(painted, 1);
  ph.reset('a'); await new Promise((r) => setImmediate(r)); release(); await new Promise((r) => setTimeout(r, 20));
  assert.equal(fs.readFileSync(ph.file('a'))[3], 9); assert.deepEqual(ph.status().own, []);
  assert.throws(() => fromDataUrl('data:text/html;base64,PGI+'), /tidak bisa dipakai/); assert.throws(() => fromDataUrl('data:image/png;base64,AAAA'), /tidak bisa dipakai/);
  assert.equal(fromDataUrl(`data:image/jpeg;base64,${jpg(2).toString('base64')}`)[3], 2);
});
test('API: karakter baru langsung memakai foto unggahan, foto rusak ditolak', async (t) => {
  const d = tmp(), store = createStore(path.join(d, 'k.json'));
  const photos = createPhotos(path.join(d, 'foto'), { people: () => store.list().map((c) => ({ ...c, role: c.profession })), gap: 1, wait: async () => {}, paint: async () => jpg(7) });
  const s = createApp({ store, photos, apiKey: 'x' }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => { photos.stop(); s.close(); });
  const h = `http://127.0.0.1:${s.address().port}`, send = (url, method, body) => fetch(h + url, { method, headers: { 'content-type': 'application/json', origin: h }, body: JSON.stringify(body) });
  const base = { name: 'Dewi', gender: 'P', profession: 'Guru', skills: ['Matematika'], level: 'Ahli', style: 'Santai', birth: '1995-05-05' };
  assert.equal((await send('/api/characters', 'POST', { ...base, photo: 'data:image/png;base64,AAAA' })).status, 400);
  assert.equal(store.list().some((c) => c.name === 'Dewi'), false, 'foto rusak: karakter tidak ikut tersimpan');
  const c = await (await send('/api/characters', 'POST', { ...base, photo: `data:image/jpeg;base64,${jpg(3).toString('base64')}` })).json();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(Buffer.from(await (await fetch(`${h}/api/photo/${c.id}`)).arrayBuffer())[3], 3);
  assert.ok((await (await fetch(`${h}/api/photos`)).json()).own.includes(c.id));
  assert.equal(store.get?.(c.id)?.photo, undefined);
});
