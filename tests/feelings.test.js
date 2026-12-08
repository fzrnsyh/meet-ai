import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { describeFeelings } from '../server/feelings.js'; import { createSoul, label } from '../server/soul.js'; import { clean } from '../server/store.js'; import { RINA, buildInstruction } from '../server/persona.js';
const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'f-')), 'j.json'), H = 3600000;
test('cemburu dan ngambek tersimpan, campur, dan mereda', () => { const s = createSoul(temp()); s.apply('r', { mood: { cemburu: 45, ngambek: 50, senang: -20 } }, 'Seimbang', 0); assert.equal(label(s.get('r', 0)), 'Ngambek, cemburu'); assert.equal(s.get('r', 10 * H).mood.ngambek, 25); assert.match(s.describe('r', 0), /ngambek 50/); });
test('kangen tumbuh kalau akrab dan lama tidak ngobrol, terobati saat ngobrol', () => { const s = createSoul(temp()); for (let i = 0; i < 4; i++) s.apply('r', { bond: { akrab: 15 } }, 'Seimbang', 0); assert.equal(s.get('r', 0).mood.kangen, 0); const k = s.get('r', 96 * H).mood.kangen; assert.ok(k >= 35); assert.equal(label(s.get('r', 96 * H)), 'Kangen'); s.apply('r', {}, 'Seimbang', 96 * H); assert.ok(s.get('r', 96 * H).mood.kangen < k / 2); });
test('data jiwa versi lama tetap terbaca', () => { const f = temp(); fs.writeFileSync(f, JSON.stringify({ r: { mood: { senang: 50, sedih: 5, marah: 64, cemas: 5 }, bond: { akrab: 20, percaya: 50 }, growth: [], at: 0 } })); const s = createSoul(f).get('r', 0); assert.equal(s.mood.cemburu, 0); assert.equal(s.bond.sayang, 10); assert.equal(label(s), 'Marah'); });
test('umur, kelekatan, kelamin membentuk cara merasa', () => { const t = describeFeelings({ gender: 'P', birth: '2004-01-01', attach: 'Menghindar', love: 'Kejutan' }); assert.match(t, /gengsi[\s\S]*overthinking[\s\S]*Sebagai perempuan/); assert.doesNotMatch(describeFeelings({ gender: 'L' }), /Sebagai perempuan/); assert.match(buildInstruction({ ...RINA, attach: 'Cemas' }), /Butuh|butuh diyakinkan/); });
test('romantis hanya untuk 19 ke atas dengan tanggal lahir', () => { const y = new Date().getFullYear(); for (const birth of ['', `${y - 18}-01-01`, `${y - 10}-01-01`]) assert.throws(() => clean({ ...RINA, birth, relation: 'Pacar' }), /19 tahun/); assert.equal(clean({ ...RINA, birth: `${y - 25}-01-01`, relation: 'Pacar' }).relation, 'Pacar'); assert.match(describeFeelings({ gender: 'P', birth: `${y - 15}-01-01`, relation: 'Pacar' }), /tidak pernah romantis/); assert.doesNotMatch(describeFeelings({ gender: 'P', birth: `${y - 15}-01-01`, relation: 'Pacar' }), /Pacar/); });
test('mode rapat masuk instruksi hanya saat dinyalakan', async () => {
  const { MEETING_ON } = await import('../server/persona.js');
  assert.match(buildInstruction(RINA, [], { meeting: true }), /MODE RAPAT[\s\S]*Bercanda boleh[\s\S]*rangkum/); assert.doesNotMatch(buildInstruction(RINA), /MODE RAPAT/); assert.match(MEETING_ON, /Analisis mendalam/);
});
test('mengangkat telepon dari keadaan sendiri, bukan kalimat baku', async () => {
  const { opening } = await import('../server/persona.js');
  const t = opening({ activity: 'masak makan malam', mood: 'Kesal', closeness: 'teman akrab', last: 'kemarin', unresolved: 'janji yang batal' });
  assert.match(t, /masak makan malam[\s\S]*kesal[\s\S]*teman akrab[\s\S]*kemarin[\s\S]*janji yang batal/); assert.match(t, /Jangan pakai pembuka baku/); assert.doesNotMatch(t, /rapat/);
  assert.match(opening({}), /pertama kalinya/); assert.match(opening({ meeting: true }), /ruang rapat/);
});
