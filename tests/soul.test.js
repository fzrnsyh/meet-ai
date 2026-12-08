import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createSoul, label } from '../server/soul.js'; import { createMemory } from '../server/memory.js'; import { buildInstruction, RINA } from '../server/persona.js';
const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'soul-')), 'j.json'); const H = 3600000;
test('dihina jadi marah, tersimpan, mereda, dan hubungan tidak pulih sendiri', () => {
  const f = temp(), s = createSoul(f); s.apply('r', { mood: { marah: 40, senang: -20 }, bond: { percaya: -10 }, reason: 'dihina', unresolved: 'belum minta maaf' }, 'Seimbang', 0);
  const n = createSoul(f); assert.equal(label(n.get('r', 0)), 'Kesal'); assert.match(n.describe('r', 0), /dihina[\s\S]*belum minta maaf/); assert.equal(n.get('r', 18 * H).mood.marah, 20); assert.equal(label(n.get('r', 72 * H)), 'Biasa aja'); assert.equal(n.get('r', 720 * H).bond.percaya, 40);
});
test('temperamen mempengaruhi reaksi', () => { const v = (t) => createSoul(temp()).apply('r', { mood: { marah: 30 } }, t, 0).mood.marah; assert.ok(v('Sabar') < v('Seimbang') && v('Seimbang') < v('Gampang marah')); });
test('hasil AI yang ngawur dibatasi', () => {
  const s = createSoul(temp()); const x = s.apply('r', { mood: { marah: 9999, sedih: 'x' }, bond: { akrab: 500 }, growth: 'g' }, 'Seimbang', 0); assert.equal(x.mood.marah, 60); assert.equal(x.mood.sedih, 5); assert.equal(x.bond.akrab, 35); s.apply('r', null, undefined, 1);
  for (let i = 0; i < 40; i++) s.apply('r', { growth: 'g' + i }, 'Sabar', 2); assert.equal(s.get('r', 2).growth.length, 30); fs.writeFileSync(temp(), '{');
});
test('senang dan reset', () => { const s = createSoul(temp()); s.apply('r', { mood: { senang: 35 } }, 'Seimbang', Date.now()); assert.equal(s.view('r').label, 'Senang banget'); s.remove('r'); assert.equal(s.view('r').label, 'Biasa aja'); });
test('tiap panggilan dirasakan sekali, gagal dicoba lagi', async () => {
  const d = path.dirname(temp()), L = [{ who: 'Pengguna', text: 'halo apa kabar hari ini' }]; let n = 0, bad = true;
  const m = createMemory(d, { analyze: async (ids) => { if (bad) throw new Error('kuota'); return { summary: 's', people: Object.fromEntries(ids.map((i) => [i, {}])) }; }, apply: () => { n++; } });
  await m.begin().finish([{ id: 'r', name: 'R' }, { id: 'a', name: 'A' }], L); await m.tidy(); assert.equal(n, 0); bad = false; await m.tidy(); await m.tidy(); assert.equal(n, 2);
});
test('instruksi memuat perasaan dan batasnya', () => { const t = buildInstruction(RINA, [], { soul: '- Kesal karena X' }); assert.match(t, /Kesal karena X/); assert.match(t, /jangan pernah menyuruh atau mendorong pengguna menyakiti diri/); });
