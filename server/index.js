import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { buildInstruction, opening, callingOut, wrapUp, LAST_CALL, MEETING_ON, MEETING_OFF, CAMERA_ON, CAMERA_OFF } from './persona.js';
import { pickup } from './ring.js';
import { createRoom } from './room.js';
import { left } from './quota.js';
import { createMemory, tanggal, kapan } from './memory.js';
import { createStore, LEVELS, STYLES } from './store.js';
import { ATTACHES, LOVES, RELATIONS } from './feelings.js';
import { TONES, commonVoice, rate, sortVoices, fitsGender } from './tone.js';
import { umur } from './age.js';
import { createLessons, stage } from './lessons.js';
import { createPhotos, createPainter, fromDataUrl } from './photo.js';
import { createLife } from './life.js';
import { createUser } from './user.js';
import { createSchedule, KINDS, REPEATS, REMINDS } from './schedule.js';
import { createSoul, TEMPERS } from './soul.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const isLocal = (req) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '');
const isOwnPage = (req) => isLocal(req) && req.headers.origin === `http://${req.headers.host}`;

// Melengkapi kepribadian karakter yang masih kosong, satu per satu
export function createEnricher({ store, personality }) {
  const blank = (c) => !c.learner && !c.background && !c.likes && !c.dislikes;
  let busy = Promise.resolve();
  return () => (busy = busy.then(async () => {
    for (const c of store.list().filter(blank)) {
      try {
        const extra = await personality(c), fresh = store.get(c.id);
        if (fresh && blank(fresh)) store.save({ ...fresh, ...extra }, c.id);
      } catch (e) { console.error(`Kepribadian ${c.name} belum dibuat:`, e.message); return; }
    }
  }));
}

// ring: nada sambung (bawaan langsung diangkat); limits: kapan AI diberi tahu waktu hampir habis (ditutup di menit 14)
export function createApp({ openLive, listVoices, apiKey, store, memory, soul, lessons, teach, user, life, photos, schedule, enrich = () => {}, ring = () => ({ answer: true, ring: 0, note: '' }), limits = { wrap: 12.5 * 60000, last: 13.5 * 60000 } }) {
  const cache = {}, missed = new Map(); // missed: kapan telepon terakhir tidak diangkat, per karakter
  async function voices(gender) {
    if (!apiKey || !listVoices) return [];
    if (cache[gender]?.length) return cache[gender];
    // saringan Google kadang longgar: suara yang jelas berlawanan jenis kelaminnya dibuang lagi di sini
    try { return (cache[gender] = (await listVoices({ apiKey, gender: gender === 'L' ? 'male' : 'female' })).filter((v) => fitsGender(v, gender))); }
    catch (e) { console.error('Gagal mengambil', e.message); return []; }
  }

  const app = express();
  // Hanya halaman kita sendiri di PC ini yang boleh memakai server.
  app.use((req, res, next) => (isLocal(req) && (req.method === 'GET' || isOwnPage(req)) ? next() : res.sendStatus(403)));
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/options', (_q, res) => res.json({ kinds: KINDS, repeats: REPEATS, reminds: REMINDS, levels: LEVELS, styles: STYLES, tempers: TEMPERS, tones: TONES, attaches: ATTACHES, loves: LOVES, relations: RELATIONS }));
  app.get('/api/user', (_q, res) => res.json(user?.get() ?? {}));
  app.put('/api/user', (req, res) => res.json(user.save(req.body)));
  app.get('/api/voices', async (req, res) => res.json(sortVoices(await voices(req.query.gender), String(req.query.birth ?? ''))));
  app.get('/api/characters', (_q, res) => res.json(store.list().map((c) => ({ ...c, role: c.learner ? lessons?.role(c.id) : undefined, age: umur(c.birth), stage: c.learner && lessons ? stage(lessons.list(c.id)) : undefined, mood: soul?.view(c.id).label, activity: life?.activity(c.id) }))));
  app.get('/api/characters/:id/lessons', (req, res) => res.json(lessons?.list(req.params.id) ?? []));
  app.delete('/api/characters/:id/lessons/:lesson', (req, res) => { lessons?.remove(req.params.id, req.params.lesson); res.json({}); });
  app.post('/api/characters/:id/lessons', async (req, res) => {
    const c = store.get(req.params.id), text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!c?.learner) return res.status(404).json({ message: 'Karakter tidak ditemukan.' });
    if (!text || text.length > 8000) return res.status(400).json({ message: text ? 'Terlalu panjang. Maksimal 8.000 huruf sekali kirim.' : 'Tulis dulu seperti apa karakternya.' });
    if (!teach) return res.status(400).json({ message: 'API key belum diisi. Buka file .env lalu isi GEMINI_API_KEY.' });
    try { res.json({ count: await teach(c, `Pengguna menentukan: ${text}`) }); }
    catch (e) { console.error('Gagal mengajar:', e.message); res.status(502).json({ message: 'Belum bisa diproses. Cek internet atau kuota, lalu coba lagi.' }); }
  });
  app.get('/api/characters/:id/soul', (req, res) => res.json({ ...soul?.view(req.params.id), life: life?.view(req.params.id, soul?.get(req.params.id).bond) ?? null }));
  app.delete('/api/characters/:id/life', (req, res) => { life?.remove(req.params.id); life?.ensure(); res.json({}); });
  app.delete('/api/characters/:id/soul', (req, res) => { soul?.remove(req.params.id); res.json({}); });
  // photo: data URL foto pilihan pengguna, '' = kembali ke foto buatan AI, tidak ada = tidak berubah
  const pickPhoto = (body) => { const { photo, ...rest } = body ?? {}; return [rest, typeof photo === 'string' && photo ? fromDataUrl(photo) : photo === '' ? '' : null]; };
  const setPhoto = (id, img) => { if (img) photos?.put(id, img); else if (img === '') photos?.reset(id); };
  app.post('/api/characters', (req, res) => { const [body, img] = pickPhoto(req.body); const c = store.save(body); setPhoto(c.id, img); res.json(c); enrich(); photos?.run(); });
  app.put('/api/characters/:id', (req, res) => {
    const [body, img] = pickPhoto(req.body);
    const c = store.save(body, req.params.id);
    setPhoto(c.id, img);
    // sifat yang digeser pengguna langsung berlaku
    if (c.traits && req.body.traitsChanged === true) life?.setTraits(c.id, c.traits);
    res.json(c); enrich();
  });
  // jadwal meeting atau kelas
  const known = (id) => Boolean(store.get(id));
  app.get('/api/schedule', (_q, res) => res.json(schedule?.list() ?? []));
  app.post('/api/schedule', (req, res) => res.json(schedule.save(req.body, known)));
  app.put('/api/schedule/:id', (req, res) => res.json(schedule.save(req.body, known, req.params.id)));
  app.delete('/api/schedule/:id', (req, res) => { schedule?.remove(req.params.id); res.json({}); });
  app.delete('/api/characters/:id', (req, res) => { store.remove(req.params.id); schedule?.forget(req.params.id); memory?.forgetAll(req.params.id); soul?.remove(req.params.id); lessons?.clear(req.params.id); life?.remove(req.params.id); photos?.remove(req.params.id); res.json({}); });
  app.get('/api/characters/:id/memory', (req, res) => res.json((memory?.list(req.params.id) ?? []).map((c) => ({ ...c, date: tanggal(c.start) }))));
  app.delete('/api/characters/:id/memory', (req, res) => { memory?.forgetAll(req.params.id); soul?.remove(req.params.id); lessons?.clear(req.params.id); res.json({}); });
  app.delete('/api/characters/:id/memory/:call', (req, res) => { memory?.forget(req.params.call, req.params.id); res.json({}); });
  if (photos) {
    app.get('/api/photos', (_q, res) => res.json(photos.status()));
    app.get('/api/photo/:id', (req, res) => { const f = photos.file(req.params.id); if (f) res.set('cache-control', 'max-age=31536000').type('jpg').send(fs.readFileSync(f)); else res.status(404).json({ message: 'Foto belum jadi.' }); });
    app.post('/api/photo/:id', (req, res) => (photos.again(req.params.id) ? res.json({}) : res.status(404).json({ message: 'Karakter tidak ditemukan.' })));
  }
  app.use(express.static(path.join(ROOT, 'public')));
  app.use((e, _q, res, _n) => {
    if (!e.status) console.error(e);
    res.status(e.status ?? 500).json({ message: e.status && e.type === undefined ? e.message : 'Gagal menyimpan. Coba lagi.' });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/call' || !isOwnPage(req)) return socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    wss.handleUpgrade(req, socket, head, (ws) => onCall(ws, url.searchParams.get('id'), url.searchParams.get('rapat') === '1', url.searchParams.get('jadwal')));
  });

  function onCall(ws, id, startMeeting = false, planId = null) {
    // panggilan dari jadwal: AI yang menelepon duluan; rapat langsung memakai mode rapat
    const plan = planId ? schedule?.get(planId) ?? null : null;
    let used = [], meeting = startMeeting || plan?.kind === 'Rapat', camera = false, opened = false;
    const send = (m) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); if (m.type === 'error') ws.close(); };
    const fail = (message) => send({ type: 'error', message });
    async function open(c, { others, ...rest }) {
      // '' = otomatis (suara Indonesia pertama), 'umum' = suara umum; suara dalam satu panggilan dibuat berbeda
      // suara tersimpan yang jenis kelaminnya tidak cocok (misalnya kelamin karakter diganti) diperlakukan seperti otomatis
      const list = sortVoices(await voices(c.gender), c.birth);
      let voice = c.voice === 'umum' || !fitsGender(c.voice ?? '', c.gender) || (c.voice && list.length && !list.some((v) => v.id === c.voice)) ? '' : c.voice;
      const taken = used.filter((u) => u.id !== c.id);
      if (!voice || taken.some((u) => u.voice === voice)) {
        const free = list.find((v) => !taken.some((u) => u.voice === v.id));
        if (c.voice !== 'umum' || taken.length) voice = free?.id ?? voice;
      }
      const mine = { id: c.id, voice };
      used = [...used.filter((u) => u.id !== c.id), mine];
      try { return await openLive({ apiKey, instruction: buildInstruction(c, others, { memory: memory?.context(c.id) ?? '', now: tanggal(Date.now()), soul: soul?.describe(c.id), user: user?.get(), life: life?.describe(c.id, soul?.get(c.id).bond), lessons: c.learner ? lessons?.describe(c.id) : '', meeting, camera, plan }), common: commonVoice(c, process.env.SUARA?.trim() || undefined), voice, ...rest }); }
      catch (e) { used = used.filter((u) => u !== mine); throw e; }
    }
    const room = createRoom({ open, send, recall: (c, q) => memory?.search(c.id, q) ?? '' });
    const record = memory?.begin();
    const safely = (fn) => { try { return fn(); } catch (e) { console.error('Ingatan gagal disimpan:', e.message); } };
    let held = meeting; // pernah jadi rapat: notulen dibuat setelah panggilan
    const saver = setInterval(() => safely(() => record?.save(...room.record(), { meeting: held })), 15000);
    const timers = [];
    async function add(charId, note = '') {
      const c = store.get(charId);
      if (!c) return false;
      const role = c.learner && lessons?.role(c.id);
      // pembuka telepon dari keadaannya sekarang, supaya tidak seperti kalimat baku
      const feel = soul?.view(c.id), last = memory?.list(c.id)[0]?.start;
      const first = !opened; opened = true;
      const start = plan && first ? callingOut(plan, { mood: feel?.label, closeness: feel?.closeness }) : opening({ activity: life?.activity(c.id), mood: feel?.label, closeness: feel?.closeness, unresolved: feel?.unresolved, last: last && kapan(last).replace(/, sebut "tadi"$/, ''), note, meeting });
      await room.add({ ...c, ...(role && { profession: role }), rate: rate(c), opening: start });
      return true;
    }
    ws.on('error', () => {});
    const meter = setInterval(() => { const list = room.models(); if (list.length) send({ type: 'quota', left: Object.fromEntries(list.map((m) => [m, left(m)])) }); }, 1500);
    ws.on('close', () => { clearInterval(saver); clearInterval(meter); timers.forEach(clearTimeout); safely(() => record?.finish(...room.record(), { meeting: held })); room.close(); });
    ws.on('message', (raw) => {
      try {
        const m = JSON.parse(raw);
        if (m.type === 'audio' && typeof m.data === 'string') room.audio(m.data);
        if (m.type === 'text' && typeof m.text === 'string') room.text(m.text);
        if (m.type === 'stopped') room.stopped();
        if (m.type === 'add') add(m.id).catch((e) => console.error('Gagal menambah:', e.message));
        if (m.type === 'meeting' && typeof m.on === 'boolean' && m.on !== meeting) { meeting = m.on; held ||= meeting; room.rule(meeting ? MEETING_ON : MEETING_OFF); }
        // gambar kamera tidak pernah disimpan, hanya diteruskan ke AI
        if (m.type === 'video' && camera && typeof m.data === 'string' && m.data.length < 900000) room.video(m.data);
        if (m.type === 'camera' && typeof m.on === 'boolean' && m.on !== camera) { camera = m.on; room.rule(camera ? CAMERA_ON : CAMERA_OFF); }
        if (m.type === 'remove') { room.remove(m.id); used = used.filter((u) => u.id !== m.id); }
      } catch (e) { console.error('Pesan diabaikan:', e.message); }
    });
    if (!apiKey) return fail('API key belum diisi. Buka file .env lalu isi GEMINI_API_KEY.');
    const who = store.get(id);
    if (!who) return fail('Karakter tidak ditemukan.');
    // berdering dulu; kalau tidak diangkat, AI tidak dihubungi sama sekali (hemat kuota)
    const dialing = plan ? { answer: true, ring: 0, note: '' } : ring({ activity: life?.activity(id) ?? '', missedAt: missed.get(id) ?? 0, meeting });
    timers.push(setTimeout(() => {
      if (ws.readyState !== ws.OPEN) return;
      if (!dialing.answer) { missed.set(id, Date.now()); return fail(`Tidak diangkat. Kayaknya ${who.name} ${dialing.why ?? 'lagi sibuk'}. Coba telepon lagi sebentar.`); }
      missed.delete(id);
      add(id, dialing.note).then((ok) => {
        if (!ok) return fail('Karakter tidak ditemukan.');
        if (ws.readyState !== ws.OPEN) return; // sudah ditutup selagi menyambung
        // menjelang ditutup otomatis: AI diberi tahu supaya bisa pamit sendiri
        timers.push(setTimeout(() => room.rule(wrapUp(meeting)), limits.wrap), setTimeout(() => room.info(LAST_CALL), limits.last));
      }, (e) => {
        console.error('Gagal tersambung:', e.message);
        fail(e.quota ? e.message : `Tidak bisa tersambung ke AI. Cek internet dan API key. (Detail: ${e.message})`);
      });
    }, dialing.ring));
  }
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* .env belum ada: pesan muncul di layar */ }
  const { openLive, listVoices, personality, analyze, learn, makeDepth, makeDay } = await import('./live.js');
  const store = createStore(path.join(ROOT, 'data', 'karakter.json'));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const soul = createSoul(path.join(ROOT, 'data', 'jiwa.json'));
  const user = createUser(path.join(ROOT, 'data', 'pengguna.json'));
  const lessons = createLessons(path.join(ROOT, 'data', 'pelajaran.json'));
  const teach = apiKey && (async (c, text) => lessons.merge(c.id, await learn({ apiKey, c, known: lessons.list(c.id), text })));
  const life = createLife(path.join(ROOT, 'data', 'hidup.json'), {
    people: () => store.list(), nudge: (id, mood) => soul.nudge(id, mood),
    ...(apiKey && { makeDepth: (list) => makeDepth({ apiKey, list }), makeDay: (list, info) => makeDay({ apiKey, list, ...info }) }),
  });
  const memory = createMemory(path.join(ROOT, 'data', 'panggilan'), {
    analyze: apiKey && (async (ids, text, at, { meeting } = {}) => {
      const people = ids.map((id) => store.get(id)).filter(Boolean).map((c) => ({ c, state: soul.get(c.id, at), known: c.learner ? lessons.list(c.id) : [] }));
      return people.length ? analyze({ apiKey, people, text, meeting }) : {};
    }),
    apply(id, d, at) {
      const c = store.get(id);
      if (!c) return;
      soul.apply(id, d, c.temper, at);
      life.drift(id, d.traits);
      if (c.learner) lessons.merge(id, d.lessons, at);
    },
  });
  const fill = apiKey ? createEnricher({ store, personality: (c) => personality({ apiKey, c }) }) : undefined;
  // lengkapi kepribadian dulu, baru susun kehidupannya
  const enrich = fill && (() => fill().then(() => life.ensure()));
  if (apiKey) setInterval(() => life.ensure(), 30 * 60000).unref();
  const photos = createPhotos(path.join(ROOT, 'data', 'foto'), {
    paint: createPainter(),
    people: () => store.list().map((c) => ({ id: c.id, name: c.name, gender: c.gender, birth: c.birth, role: c.profession, temper: c.temper, look: c.background ?? '', traits: c.traits })),
  });
  const schedule = createSchedule(path.join(ROOT, 'data', 'jadwal.json'));
  const server = createApp({ photos, openLive, listVoices, store, memory, soul, lessons, teach, user, life, schedule, apiKey, enrich, ring: pickup });
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? 'Aplikasi sudah berjalan di jendela lain.' : e.message); process.exit(1); });
  const port = Number(process.env.PORT) || 3100;
  server.listen(port, '127.0.0.1', () => console.log(`\nSiap! Buka http://localhost:${port} di Chrome atau Edge.\nJangan tutup jendela ini selama menelepon.\n`));
  server.once('listening', () => { memory.tidy(); enrich?.(); photos.run(); });
}
