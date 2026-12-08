import test from 'node:test'; import assert from 'node:assert/strict'; import { createRoom } from '../server/room.js';
const C = (id, name) => ({ id, name, profession: 'p' + id, skills: ['s'] });
const A = C('a', 'Rina'), B = C('b', 'Budi'), D = C('d', 'Sari'), E = C('e', 'Tono');
function setup(fail = []) {
  const out = [], s = {};
  const room = createRoom({ send: (m) => out.push(m), open: async (c, o) => { if (fail.includes(c.id)) throw new Error('x'); return (s[c.id] = { ev: o.onEvent, others: o.others, texts: [], audio: [], replies: [], sendText(t) { this.texts.push(t); }, sendAudio(d) { this.audio.push(d); }, respond(e, r) { this.replies.push(r); }, close() { this.closed = true; } }); } });
  return { room, out, s, of: (t) => out.filter((m) => m.type === t) };
}
const done = (x) => x.ev({ type: 'turnEnd' });
async function two() { const x = setup(); await x.room.add(A); done(x.s.a); await x.room.add(B); done(x.s.a); done(x.s.b); return x; }

test('anggota pertama menyapa, anggota baru tahu yang lain', async () => {
  const { of, s } = await two();
  assert.equal(of('ready').length, 1); assert.match(s.a.texts[0], /Sapa/); assert.match(s.b.texts.at(-1), /baru bergabung/);
  assert.match(s.b.others[0], /Rina/); assert.match(s.a.texts.at(-1), /Budi.*bergabung/); assert.deepEqual(of('members').at(-1).list.map((m) => m.id), ['a', 'b']);
});
test('hanya pemegang giliran yang mendengar dan terdengar', async () => {
  const { room, out, s, of } = await two(); out.length = 0;
  room.audio('X'); assert.deepEqual([s.a.audio, s.b.audio], [[], ['X']]);
  s.a.ev({ type: 'audio', data: '1' }); s.b.ev({ type: 'audio', data: '2' }); assert.deepEqual(of('audio'), [{ type: 'audio', data: '2', id: 'b' }]);
});
test('anggota baru menunggu kalimat yang sedang berjalan', async () => {
  const { room, s } = setup(); await room.add(A); s.a.ev({ type: 'audio', data: '1' }); await room.add(B);
  assert.equal(s.b.texts.length, 0); done(s.a); assert.match(s.b.texts[0], /baru bergabung/);
});
test('menyebut nama mengalihkan giliran beserta isi obrolan', async () => {
  const { out, s, of } = await two(); out.length = 0;
  s.b.ev({ type: 'user', text: 'Rina, pajak motor' }); s.b.ev({ type: 'user', text: ' gimana?' }); s.b.ev({ type: 'audio', data: '1' });
  assert.equal(of('audio').length, 0); assert.equal(of('floor')[0].id, 'a'); assert.match(s.a.texts.at(-1), /Rina, pajak motor gimana\?/);
  s.b.ev({ type: 'audio', data: '2' }); done(s.b); assert.equal(of('turnEnd').length, 0);
  s.a.ev({ type: 'audio', data: '3' }); assert.equal(of('audio')[0].id, 'a');
});
test('nama sendiri, dua nama, atau bagian kata tidak mengalihkan', async () => {
  for (const t of ['Budi gimana?', 'karinanya gimana?']) { const { out, s, of } = await two(); out.length = 0; s.b.ev({ type: 'user', text: t }); s.b.ev({ type: 'audio', data: '1' }); assert.equal(of('floor').length, 0, t); }
});
test('serahkan maksimal dua kali lalu kembali ke pengguna', async () => {
  const { out, s, of } = await two(); out.length = 0;
  s.b.ev({ type: 'handoff', to: 'rina' }); s.a.ev({ type: 'handoff', to: 'Budi' }); done(s.b); s.b.ev({ type: 'handoff', to: 'Rina' });
  assert.deepEqual(of('floor').map((m) => m.id), ['a', 'b']); assert.match(s.b.replies.at(-1), /Jawab sendiri/);
  s.b.ev({ type: 'user', text: 'oke' }); s.b.ev({ type: 'handoff', to: 'Rina' }); assert.equal(of('floor').length, 3);
});
test('maksimal tiga, tanpa ganda', async () => {
  const { room, of } = setup(); for (const c of [A, B, B, D, E]) await room.add(c);
  assert.equal(of('members').at(-1).list.length, 3); assert.match(of('notice')[0].message, /Paling banyak 3/);
});
test('keluar dan terputus', async () => {
  const { room, s, of } = await two(); room.remove('b'); assert.ok(s.b.closed); assert.equal(of('floor').at(-1).id, 'a');
  room.audio('Z'); assert.deepEqual(s.a.audio, ['Z']); room.remove('a'); assert.ok(!s.a.closed);
  s.a.ev({ type: 'error', message: 'putus' }); assert.equal(of('error')[0].message, 'putus');
});
test('gagal menambah tidak memutus panggilan', async () => {
  const x = setup(['b']); await x.room.add(A); await x.room.add(B); assert.match(x.of('notice')[0].message, /Budi belum bisa/); assert.equal(x.of('error').length, 0);
});
test('ketikan diarahkan sesuai nama', async () => { const { room, s } = await two(); room.text('rina halo'); assert.match(s.a.texts.at(-1), /rina halo/); });

const wait = () => new Promise((r) => setTimeout(r, 450));
const says = (x, text) => { x.ev({ type: 'audio', data: '1' }); x.ev({ type: 'ai', text }); done(x); };
test('AI mengajak AI lain bicara: giliran pindah (kasus Aco dan Rina)', async () => {
  const { room, s, of, out } = await two(); out.length = 0;
  room.text('coba kalian berdua kenalan singkat'); says(s.b, 'Aku Budi, montir. Kalau Rina sendiri gimana?'); await wait();
  assert.deepEqual(of('floor').map((m) => m.id), ['a']); assert.match(s.a.texts.at(-1), /Kalau Rina sendiri gimana/);
  says(s.a, 'Aku Rina, akuntan.'); await wait(); assert.equal(of('floor').length, 1);
});
test('"kalian" membuat semua menjawab walau tidak saling menyebut', async () => {
  const { room, s, of, out } = await two(); await room.add(D); done(s.d); done(s.a); done(s.b); await wait(); out.length = 0;
  s.d.ev({ type: 'user', text: 'menurut kalian gimana?' }); for (const x of [s.d, s.a, s.b]) { says(x, 'Bagus.'); await wait(); }
  assert.deepEqual(of('floor').map((m) => m.id), ['a', 'b']);
});
test('saling ajak berhenti setelah dua kali; sekadar menyebut tidak mengalihkan', async () => {
  const { s, of, out } = await two(); await wait(); out.length = 0;
  says(s.b, 'Kata Rina tadi bener.'); await wait(); assert.equal(of('floor').length, 0);
  says(s.b, 'Rina gimana?'); await wait(); says(s.a, 'Budi gimana?'); await wait(); says(s.b, 'Rina gimana?'); await wait();
  assert.deepEqual(of('floor').map((m) => m.id), ['a', 'b']);
});
test('disela pengguna: antrean batal', async () => {
  const { room, s, of, out } = await two(); out.length = 0; s.b.ev({ type: 'user', text: 'kalian apa kabar' }); says(s.b, 'Baik. Rina gimana?'); room.stopped(); await wait(); assert.equal(of('floor').length, 0);
});
test('transkrip telat tetap terbaca', async () => {
  const { s, of, out } = await two(); out.length = 0; s.b.ev({ type: 'audio', data: '1' }); done(s.b); s.b.ev({ type: 'ai', text: 'Kalau Rina gimana?' }); await wait(); assert.equal(of('floor')[0]?.id, 'a');
});
test('mode rapat sampai ke semua, yang sedang bicara tidak dipotong', async () => {
  const { room, s } = await two(); s.b.ev({ type: 'audio', data: '1' });
  room.rule('RAPAT'); assert.match(s.a.texts.at(-1), /\[RAPAT\]/); assert.doesNotMatch(s.b.texts.at(-1), /RAPAT/);
  done(s.b); assert.match(s.b.texts.at(-1), /\[RAPAT\]/);
});
