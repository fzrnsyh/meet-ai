import test from 'node:test'; import assert from 'node:assert/strict'; import { withModels, nextReset, reset, isEmpty, spend, left, markEmpty } from '../server/quota.js'; import { createRoom } from '../server/room.js';
test('pindah model saat kuota habis dan mengingatnya', async () => {
  reset(); const seen = []; const run = async (m) => { seen.push(m); if (m === 'a') throw new Error('You exceeded your current quota'); return m; };
  assert.equal(await withModels(['a', 'a', 'b'], run), 'b'); assert.equal(await withModels(['a', 'b'], run), 'b'); assert.deepEqual(seen, ['a', 'b', 'b']); assert.ok(isEmpty('a')); assert.ok(!isEmpty('a', Date.now() + 3 * 86400000));
});
test('semua habis: pesan jelas; galat lain tidak berpindah', async () => {
  reset(); await assert.rejects(withModels(['x', 'y'], async () => { throw new Error('429'); }), /per menit.*pulih/); await assert.rejects(withModels(['x', 'y'], assert.fail), { quota: true });
  reset(); let n = 0; await assert.rejects(withModels(['x', 'y'], async () => { n++; throw new Error('API key not valid'); }), /API key/); assert.equal(n, 1); assert.equal(await withModels(['x', 'y'], async (m) => { if (m === 'x') throw new Error('404 not found'); return m; }), 'y');
});
test('waktu pulih 16.00 UTC+8 di musim dingin', () => assert.equal(new Date(nextReset(Date.UTC(2026, 11, 7, 5, 30))).toISOString(), '2026-12-07T08:00:00.000Z'));
test('kuota habis di tengah panggilan: menyambung lagi dengan isi obrolan', async () => {
  const out = [], s = []; let fail = false; const tick = () => new Promise((r) => setTimeout(r, 5));
  const room = createRoom({ send: (m) => out.push(m), open: async (c, o) => { if (fail) throw new Error('Kuota semua habis'); const x = { ev: o.onEvent, t: [], sendText(v) { this.t.push(v); }, sendAudio() {}, close() {} }; s.push(x); return x; } });
  await room.add({ id: 'r', name: 'Rina', profession: 'p', skills: [] }); room.text('aku mau buka warkop'); s[0].ev({ type: 'error', quota: true, message: 'q' }); room.audio('X'); await tick();
  assert.equal(s.length, 2); assert.match(s[1].t[0], /warkop[\s\S]*Lanjutkan/); assert.ok(!out.some((m) => m.type === 'error'));
  fail = true; s[1].ev({ type: 'error', quota: true, message: 'q' }); await tick(); assert.ok(out.some((m) => m.type === 'error'));
  const b = []; let e2; const r2 = createRoom({ send: (m) => b.push(m), open: async (c, o) => { if (e2) throw new Error('Kuota semua habis'); e2 = o.onEvent; return { sendText() {}, close() {} }; } }); await r2.add({ id: 'r', name: 'R', profession: 'p', skills: [] }); e2({ type: 'error', quota: true, message: 'q' }); await tick(); assert.match(b.at(-1).message, /Kuota semua/);
});
test('nama model ikut dikirim ke layar', async () => { const out = []; const room = createRoom({ send: (m) => out.push(m), open: async () => ({ model: 'gemini-3.8-live', sendText() {}, close() {} }) }); await room.add({ id: 'r', name: 'R', profession: 'p', skills: [] }); assert.equal(out.find((m) => m.type === 'members').list[0].model, 'gemini-3.8-live'); });
test('sisa kuota per menit', () => {
  reset(); const n = Date.now(); assert.equal(left('m', n), 100); const e = spend('m', 10000, null, n); spend('m', 13000, e, n); assert.equal(left('m', n), 80); spend('m', 26000, null, n + 1000); assert.equal(left('m', n + 1000), 40); assert.equal(left('lain', n), 100); assert.equal(left('m', n + 70000), 100);
  spend('m', 999999, null, n + 70000); assert.equal(left('m', n + 70000), 0); markEmpty('z', 'quota', n); assert.equal(left('z', n), 0); assert.equal(left('z', n + 66000), 100); markEmpty('z', 'PerDay', n); assert.equal(left('z', n + 66000) === 0 || nextReset(n) < n + 66000, true);
});
