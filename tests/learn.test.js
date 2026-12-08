import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { umur, describeAge } from '../server/age.js'; import { createLessons, stage } from '../server/lessons.js'; import { clean } from '../server/store.js'; import { buildInstruction, RINA } from '../server/persona.js'; import { createEnricher } from '../server/index.js';
const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime(); const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'l-')), 'p.json');
test('umur bertambah tepat di hari ulang tahun', () => {
  assert.equal(umur('2000-12-08', at(2026, 12, 7)), 25); assert.equal(umur('2000-12-08', at(2026, 12, 8)), 26); assert.equal(umur('2001-02-30'), null); assert.equal(umur(''), null);
  assert.match(describeAge('2000-12-08', at(2026, 12, 8)), /ulang tahun/); assert.doesNotMatch(describeAge('2000-12-08', at(2026, 12, 7)), /ulang tahun/);
});
test('gaya sesuai umur, anak dilindungi', () => { const n = at(2026, 12, 7); assert.match(describeAge('1950-01-01', n), /Lansia/); assert.match(describeAge('2012-01-01', n), /Remaja[\s\S]*18 tahun ke bawah/); assert.match(describeAge('2008-01-01', n), /18 tahun ke bawah/); assert.doesNotMatch(describeAge('2007-01-01', n), /18 tahun ke bawah/); assert.doesNotMatch(describeAge('2000-01-01', n), /di bawah umur/); assert.equal(describeAge(''), ''); });
test('tanggal lahir ngawur ditolak', () => { for (const birth of ['2099-01-01', '1800-01-01', 'abc']) assert.throws(() => clean({ ...RINA, birth }), /Tanggal lahir/); assert.equal(clean(RINA).birth, ''); });
test('karakter polos tanpa skill dan profesi', () => { const c = clean({ name: 'Nol', gender: 'L', level: 'Ahli', style: 'Santai', learner: true, skills: ['x'] }); assert.deepEqual([c.profession, c.skills], ['Karakter baru', []]); const t = buildInstruction(c, [], { lessons: '- Masak: nasi' }); assert.match(t, /DIRIMU SEJAUH INI[\s\S]*Masak: nasi[\s\S]*ROLEPLAY/); assert.doesNotMatch(buildInstruction(RINA), /JATI DIRI/); });
test('belajar, mengulang, meluruskan, lupa', () => {
  const f = temp(), l = createLessons(f); assert.equal(stage(l.list('n')), 'Masih polos'); l.merge('n', [{ topic: 'Masak', fact: 'Nasi dari beras', level: 9, kind: 'x' }]);
  let [a] = createLessons(f).list('n'); assert.equal(a.level, 2); l.merge('n', [{ id: a.id, topic: 'Masak', fact: 'Nasi dari beras dimasak' }]); [a] = l.list('n'); assert.deepEqual([a.level, a.fact], [3, 'Nasi dari beras dimasak']);
  for (let i = 0; i < 5; i++) l.merge('n', [{ fact: 'nasi dari beras dimasak' }]); assert.equal(l.list('n')[0].level, 5); assert.equal(l.merge('n', [null, {}, { fact: ' ' }]), 0); assert.equal(l.merge('n', 'x'), 0); assert.match(l.describe('n'), /mahir/); assert.equal(l.describe('lain'), ''); l.remove('n', a.id); assert.equal(l.list('n').length, 0);
});
test('kepribadian murid tidak dibuatkan otomatis', async () => { await createEnricher({ store: { list: () => [{ id: 'n', learner: true }] }, personality: () => assert.fail() })(); });

test('peran terbaru menang dan tampil; data lama "Murid" ikut berganti', () => {
  const l = createLessons(temp()); l.merge('n', [{ kind: 'peran', topic: 'Koki', fact: 'seorang koki' }, { kind: 'hubungan', topic: 'Kakak', fact: 'kakak pengguna' }]); l.merge('n', [{ kind: 'peran', topic: 'Detektif', fact: 'detektif dingin' }]);
  assert.equal(l.role('n'), 'Detektif'); assert.equal(l.list('n').length, 2); assert.doesNotMatch(l.describe('n'), /koki/);
  assert.equal(clean({ name: 'N', gender: 'L', level: 'Ahli', style: 'Santai', learner: true, profession: 'Murid' }).profession, 'Karakter baru'); assert.match(buildInstruction(RINA), /ROLEPLAY[\s\S]*18 tahun ke bawah/);
});
test('kepribadian tanpa batas panjang', () => { const v = 'baris satu\n' + 'a'.repeat(100000); const c = clean({ ...RINA, background: v, likes: v, dislikes: v }); assert.deepEqual([c.background, c.likes, c.dislikes], [v, v, v]); });
