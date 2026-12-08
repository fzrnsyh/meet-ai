import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { clean, createStore } from '../server/store.js'; import { createLife } from '../server/life.js'; import { buildInstruction, RINA } from '../server/persona.js'; import { createApp } from '../server/index.js';
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'meet-')), T = { terbuka: 10, disiplin: 90, supel: 50, ramah: 20, cemas: 50 };
test('sifat dan keahlian bisa diatur sejak karakter dibuat', async () => {
  const c = clean({ ...RINA, expertise: ' Pakai PSAK 1.\nSelangkah demi selangkah. ', traits: T }); assert.deepEqual(c.traits, T); assert.equal(clean(RINA).traits, undefined); assert.equal(clean({ ...RINA, traits: { ngawur: 1 } }).traits, undefined); assert.equal(clean({ ...RINA, traits: { supel: 999 } }).traits.supel, 100);
  assert.match(buildInstruction(c), /PSAK 1\.\nSelangkah/); assert.doesNotMatch(buildInstruction(clean(RINA)), /<keahlian>/);
  const me = { id: 'a', ...c }, l = createLife(path.join(dir(), 'h.json'), { people: () => [me], makeDepth: async () => ({ a: { traits: { terbuka: 99 }, values: 'x' } }) }); assert.match(l.describe('a'), /skeptis/); await l.ensure(); assert.deepEqual(l.get('a').traits, T); me.profession = 'Dokter'; await l.ensure(); assert.deepEqual(l.get('a').traits, T);
});
test('API: ubah sifat langsung berlaku, yang bergeser lewat obrolan tidak ditimpa', async (t) => {
  const d = dir(), store = createStore(path.join(d, 'k.json')), life = createLife(path.join(d, 'h.json'), { people: () => store.list(), makeDepth: async (p) => Object.fromEntries(p.map((c) => [c.id, { traits: T }])) }); await life.ensure();
  const s = createApp({ store, life }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const h = `127.0.0.1:${s.address().port}`, put = (b) => fetch(`http://${h}/api/characters/rina`, { method: 'PUT', headers: { 'content-type': 'application/json', origin: `http://${h}` }, body: JSON.stringify({ ...RINA, ...b }) });
  await put({ traits: { ...T, supel: 80 }, traitsChanged: true }); assert.equal(life.get('rina').traits.supel, 80); life.drift('rina', { supel: 4 }); await put({ traits: T, traitsChanged: false }); assert.equal(life.get('rina').traits.supel, 84);
  for (const u of ['/', '/contacts.js', '/app.js', '/view.js', '/photo.js', '/api/characters', '/api/options']) assert.equal((await fetch(`http://${h}${u}`)).status, 200); assert.equal((await fetch(`http://${h}/api/city`)).status, 404);
});
