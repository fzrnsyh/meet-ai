import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { WebSocket } from 'ws';
import { createApp } from '../server/index.js'; import { createStore } from '../server/store.js'; import { createRoom } from '../server/room.js'; import { buildInstruction, RINA, CAMERA_ON } from '../server/persona.js';
const first = (w) => new Promise((r) => w.once('message', (d) => r(JSON.parse(d))));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('gambar kamera hanya diteruskan saat kamera menyala', async (t) => {
  const f = { video: [], texts: [] }, closed = new Promise((r) => { f.close = r; });
  const s = createApp({ store: createStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cam-')), 'k.json')), apiKey: 'x', openLive: async () => ({ sendVideo: (d) => f.video.push(d), sendText: (x) => f.texts.push(x), sendAudio() {}, close: () => f.close() }) });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const h = `127.0.0.1:${s.address().port}`;
  const w = new WebSocket(`ws://${h}/call?id=rina`, { origin: `http://${h}` }); await first(w);
  w.send('{"type":"video","data":"SEBELUM"}'); w.send('{"type":"camera","on":true}'); w.send('{"type":"video","data":"GAMBAR"}');
  w.send('{"type":"camera","on":false}'); w.send('{"type":"video","data":"SESUDAH"}'); await wait(80); w.close(); await closed;
  assert.deepEqual(f.video, ['GAMBAR']); assert.ok(f.texts.some((x) => /menyalakan kamera/.test(x)) && f.texts.some((x) => /mematikan kamera/.test(x)));
});
test('gambar hanya ke pemegang giliran, aturan kamera masuk instruksi', async () => {
  const s = {}; const room = createRoom({ send() {}, open: async (c, o) => (s[c.id] = { ev: o.onEvent, video: [], sendText() {}, sendVideo(d) { this.video.push(d); }, close() {} }) });
  await room.add({ id: 'a', name: 'Rina', profession: 'p', skills: [] }); await room.add({ id: 'b', name: 'Budi', profession: 'p', skills: [] });
  room.video('X'); assert.deepEqual([s.a.video, s.b.video], [[], ['X']]);
  assert.match(buildInstruction(RINA, [], { camera: true }), /KAMERA PENGGUNA[\s\S]*jangan menebak hal sensitif/i); assert.doesNotMatch(buildInstruction(RINA), /KAMERA PENGGUNA/); assert.match(CAMERA_ON, /bisa melihatnya/);
});
