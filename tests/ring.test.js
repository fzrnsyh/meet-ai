import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { WebSocket } from 'ws';
import { pickup } from '../server/ring.js'; import { createApp } from '../server/index.js'; import { createStore } from '../server/store.js'; import { createMemory } from '../server/memory.js'; import { wrapUp } from '../server/persona.js';
const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ring-')), 'x.json');
const first = (w) => new Promise((r) => w.once('message', (d) => r(JSON.parse(d))));
async function up(t, o) { const s = createApp({ store: createStore(temp()), apiKey: 'x', ...o }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const h = `127.0.0.1:${s.address().port}`; return () => new WebSocket(`ws://${h}/call?id=rina`, { origin: `http://${h}` }); }

test('berdering dari kegiatannya: tidur bisa tak terangkat, lalu diangkat', () => {
  const r = (v) => () => v;
  assert.equal(pickup({ activity: 'tidur', random: r(0.9) }).answer, false);
  const woke = pickup({ activity: 'tidur', random: r(0.1) }); assert.equal(woke.answer, true); assert.match(woke.note, /terbangun/);
  assert.equal(pickup({ activity: 'kerja di kantor', random: r(0.9) }).answer, false);
  assert.match(pickup({ activity: 'tidur', random: r(0.9), missedAt: Date.now() - 60000 }).note, /tidak sempat kamu angkat/);
  assert.equal(pickup({ activity: 'tidur', random: r(0.9), meeting: true }).answer, true);
  const easy = pickup({ activity: 'santai nonton', random: r(0.5) }); assert.equal(easy.answer, true); assert.ok(easy.ring >= 3000 && easy.ring <= 9000);
});
test('tidak diangkat: AI tidak dihubungi, telepon berikutnya diangkat', async (t) => {
  let opened = 0; const seen = [];
  const dial = await up(t, { openLive: async () => { opened++; return { sendText() {}, sendAudio() {}, close() {} }; }, ring: (o) => { seen.push(o.missedAt); return o.missedAt ? { answer: true, ring: 0, note: '' } : { answer: false, ring: 0, why: 'lagi tidur' }; } });
  assert.match((await first(dial())).message, /Tidak diangkat.*Rina lagi tidur/); assert.equal(opened, 0);
  const w = dial(); assert.equal((await first(w)).type, 'members'); w.close(); assert.equal(opened, 1); assert.ok(seen[1] > 0);
});
test('menjelang menit 14 AI diberi tahu supaya pamit sendiri', async (t) => {
  const texts = [];
  const dial = await up(t, { openLive: async () => ({ sendText: (x) => texts.push(x), sendAudio() {}, close() {} }), limits: { wrap: 30, last: 60 } });
  const w = dial(); await first(w); await new Promise((r) => setTimeout(r, 150)); w.close();
  assert.ok(texts.some((x) => /terputus otomatis/.test(x)) && texts.some((x) => /pamit sekarang/.test(x)));
  assert.match(wrapUp(true), /rangkum/); assert.match(wrapUp(false), /Jangan sebut batas waktu/);
});
test('rapat menghasilkan notulen di ingatan', async () => {
  const dir = path.dirname(temp()); let asked;
  const notes = { keputusan: ['Rilis Jumat'], tugas: [{ siapa: 'Rina', apa: 'cek pajak' }], terbuka: [] };
  const m = createMemory(dir, { analyze: async (ids, text, at, o) => { asked = o; return { summary: 'ok', people: {}, notes }; } });
  const r = m.begin(); await r.finish([{ id: 'rina', name: 'Rina', ranges: [[0, null]] }], [{ who: 'Pengguna', text: 'ayo bahas rilis produk minggu ini' }], { meeting: true });
  assert.deepEqual(asked, { meeting: true }); const [c] = m.list('rina'); assert.equal(c.meeting, true);
  assert.deepEqual(c.notes, { keputusan: ['Rilis Jumat'], tugas: ['Rina: cek pajak'], terbuka: [] });
});
