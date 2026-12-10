import { startMic, createPlayer, ringback } from './audio.js';
import { setView, inCall } from './view.js';
import { photoUrl } from './photo.js';
import { liveFace } from './face.js';
import { judge, isEcho, enough, SELAAN } from './interrupt.js';
import { startCamera } from './camera.js';

const $ = (id) => document.getElementById(id);
const rule = () => SELAAN[$('ease').value] ?? SELAAN.Normal;
const VOICE = 0.012; // batas keras suara yang dianggap orang bicara
let call = null, person = null, plan = null, onChange = () => {}; // plan: jadwal yang membuat AI menelepon duluan

export const color = (id) => ['#1a4fff', '#0a6ebd', '#4457d6', '#087f9e', '#6a4be0', '#123c96'][[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 6];
export const onCallChange = (fn) => { onChange = fn; };
// 'diam' | 'masuk' | 'sedang menyambung' | 'penuh' | 'bisa ditambah'
export function callState(id) {
  if (!call) return 'diam';
  if (call.members.some((m) => m.id === id)) return 'masuk';
  if (call.joining.has(id)) return 'sedang menyambung';
  if (!call.ready || call.members.length + call.joining.size >= 3) return 'penuh';
  return 'bisa ditambah';
}

function bubble(who, text, name = '') {
  const last = $('log').lastElementChild;
  if (last?.dataset.who === who) last.lastChild.textContent += text;
  else {
    const d = document.createElement('div');
    d.dataset.who = who; d.className = who === 'user' ? 'user' : 'ai';
    if (name) { const b = document.createElement('b'); b.textContent = name; d.append(b); }
    d.append(document.createTextNode(text.trimStart())); $('log').append(d);
  }
  $('log').scrollTop = $('log').scrollHeight;
}

function drawTiles(list) {
  $('tiles').dataset.n = list.length;
  $('tiles').replaceChildren(...list.map((m) => {
    const tile = document.createElement('div'), feed = document.createElement('div'), p = document.createElement('p');
    tile.className = 'tile'; tile.dataset.id = m.id; tile.style.setProperty('--c', color(m.id));
    // layar kamera AI: huruf depan sampai fotonya siap, lalu foto yang bergerak
    const letter = document.createElement('span'), screen = document.createElement('canvas'), name = document.createElement('b');
    feed.className = 'feed'; Object.assign(feed.dataset, { face: m.id, name: m.name, role: m.profession });
    letter.className = 'letter'; letter.textContent = [...m.name][0].toUpperCase();
    name.className = 'name'; name.textContent = m.name;
    feed.append(letter, screen, name);
    liveFace(screen, { id: m.id, src: () => photoUrl(m.id), level: () => (call && call.player.speaker() === m.id ? call.player.level() * 6 : 0) });
    p.textContent = `${m.profession}, karakter AI`;
    tile.append(feed, p);
    if (m.model) {
      const s = document.createElement('small');
      // "gemini-3.8-live" -> "Gemini 3.8 Live"
      s.textContent = m.model.replace(/-preview.*$/, '').split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') + (m.model === 'gemini-4-live' ? '' : ', cadangan');
      s.className = 'model'; s.title = 'Model AI yang sedang dipakai';
      const q = document.createElement('div'), bar = document.createElement('meter'), t = document.createElement('small');
      q.className = 'quota'; q.dataset.model = m.model; q.title = 'Perkiraan sisa kuota gratis per menit. Pulih sendiri dan dipakai bersama karakter lain dengan model yang sama.';
      Object.assign(bar, { min: 0, max: 100, low: 25, high: 50, optimum: 100, value: 100, ariaLabel: 'Sisa kuota' });
      q.append(bar, t);
      tile.append(s, q);
    }
    if (list.length > 1) {
      const x = document.createElement('button');
      x.innerHTML = '<svg><use href="icons.svg#x"/></svg>'; x.ariaLabel = x.title = `Keluarkan ${m.name}`; x.className = 'icon kick';
      x.onclick = () => call?.ws.send(JSON.stringify({ type: 'remove', id: m.id }));
      tile.append(x);
    }
    return tile;
  }));
}

function drawQuota(c) {
  for (const q of document.querySelectorAll('.quota')) {
    const v = c.quota?.[q.dataset.model] ?? 100;
    q.firstChild.value = v;
    q.lastChild.textContent = v > 0 ? `Kuota ${v}%` : 'Kuota habis, ±1 menit';
  }
}

function end(message = '') {
  const c = call;
  if (!c) return;
  call = null;
  clearInterval(c.timer); clearTimeout(c.duckTimer); clearTimeout(c.heardTimer); c.stopRing();
  c.mic?.stop(); c.cam?.stop(); c.player.close(); c.ws.close();
  c.cam = null; drawCam(c); $('cam').hidden = true;
  $('error').textContent = message;
  $('status').textContent = ''; $('time').textContent = '';
  $('call').hidden = $('back').hidden = false; $('mute').hidden = $('end').hidden = true; $('text').disabled = true;
  if (!message) leave(); else drawTiles([person]);
  onChange();
}
function leave() { inCall(false); setView('idle'); }

function stopTalking(c) {
  c.player.flush(); c.player.duck(false);
  c.drop = c.generating; // sisa jawaban lama yang masih datang dibuang
  c.heard = ''; c.voiced = false; clearTimeout(c.duckTimer); clearTimeout(c.heardTimer);
}

function cutIn(c) {
  c.talk = 0; c.cutAt = Date.now();
  stopTalking(c);
  c.ws.send(JSON.stringify({ type: 'stopped' }));
}

function keepTalking(c) {
  clearTimeout(c.duckTimer);
  c.duckTimer = setTimeout(() => c.player.duck(false), 1200);
  // transkrip bisa datang telat, jadi tunggu lebih lama sebelum melupakan ucapan ini
  clearTimeout(c.heardTimer);
  c.heardTimer = setTimeout(() => { c.heard = ''; c.voiced = false; }, 3500);
}

function onMicChunk(c, data, rms) {
  if (c !== call || !c.ready || c.muted) return;
  c.ws.send(JSON.stringify({ type: 'audio', data }));
  c.loud = rms > VOICE ? c.loud + 1 : 0;
  if (c.loud >= 2 && !c.player.isPlaying()) { c.lastVoice = performance.now(); }
  // skor naik saat bicara, turun saat hening; bicara terus-menerus berarti menyela
  const [need, loud] = rule();
  // harus lebih keras daripada gema suara AI dari speaker
  const real = rms > Math.max(loud, c.player.level() * 0.25);
  c.talk = c.player.isPlaying() ? Math.max(0, (c.talk ?? 0) + (real ? 1 : -1)) : 0;
  if (c.talk >= need) return cutIn(c);
  // ~120 ms suara nyata saat AI bicara: kecilkan dulu, lalu tunggu isi ucapannya
  if (c.loud >= 3 && c.player.isPlaying()) { c.voiced = true; if (real) c.player.duck(true); keepTalking(c); }
}

function inviteNext(c) {
  c.inviting = null;
  while (c.pending?.length) {
    const o = c.pending.shift();
    if (callState(o.id) === 'bisa ditambah') { c.inviting = o.id; addToCall(o); return; }
  }
}

function onMessage(c, m) {
  if (c !== call) return;
  switch (m.type) {
    case 'ready':
      c.ready = true; c.start = Date.now(); c.stopRing(); $('text').disabled = false; onChange();
      // tombol rapat ditekan saat masih menyambung
      if (meeting !== c.meeting) sendMeeting(c);
      if (c.cam) c.ws.send(JSON.stringify({ type: 'camera', on: true })); // kamera dinyalakan saat masih berdering
      // peserta lain dari jadwal ikut diajak, satu per satu supaya sapaan mereka tidak bertabrakan
      c.pending = [...(c.plan?.others ?? [])]; inviteNext(c);
      break;
    case 'audio':
      if (!c.generating && !c.drop && c.lastVoice && !c.player.isPlaying()) { c.delay = (performance.now() - c.lastVoice) / 1000; c.lastVoice = 0; }
      c.generating = true;
      if (!c.drop) c.player.push(m.data, m.id, c.members.find((x) => x.id === m.id)?.rate ?? 1);
      break;
    case 'ai': c.aiText = (c.aiText + m.text).slice(-800); if (!c.drop) bubble(m.id, m.text, c.members.find((x) => x.id === m.id)?.name); break;
    case 'user':
      bubble('user', m.text);
      // `voiced` mencegah transkrip pertanyaan lama yang telat datang dikira selaan
      if (c.voiced && c.player.isPlaying()) {
        c.heard += m.text;
        if (isEcho(c.heard, c.aiText) || !enough(c.heard, rule()[2]) || judge(c.heard) === 'lanjut') keepTalking(c); else cutIn(c);
      }
      break;
    case 'turnEnd': c.generating = c.drop = false; break;
    case 'interrupted': stopTalking(c); c.generating = c.drop = false; break;
    case 'quota': c.quota = m.left; drawQuota(c); break;
    case 'floor': c.generating = c.drop = false; break;
    case 'members':
      c.members = m.list; m.list.forEach((x) => c.joining.delete(x.id));
      if (!m.list.some((x) => x.id === person.id)) person = m.list[0];
      drawTiles(m.list); drawQuota(c); $('error').textContent = ''; onChange();
      if (c.inviting && m.list.some((x) => x.id === c.inviting)) inviteNext(c);
      break;
    case 'notice': if (m.id) c.joining.delete(m.id); if (m.id && m.id === c.inviting) inviteNext(c); $('error').textContent = m.message; onChange(); break;
    case 'error': end(m.message); break;
  }
}

// opts.plan: jadwal; opts.others: karakter lain di jadwal itu, diajak setelah tersambung
export function startCall(character, opts = {}) {
  if (call) return;
  person = character; plan = opts.plan ? { ...opts.plan, others: opts.others ?? [] } : null;
  if (plan?.kind === 'Rapat') { meeting = true; drawMeeting(); } // rapat terjadwal langsung mode rapat (tidak disimpan)
  dial();
}
export function addToCall(character) {
  if (callState(character.id) !== 'bisa ditambah') return;
  call.joining.add(character.id);
  call.ws.send(JSON.stringify({ type: 'add', id: character.id }));
  onChange();
}

async function dial() {
  if (call) return;
  inCall(true); setView('callView');
  $('error').textContent = ''; $('log').replaceChildren(); drawTiles([person]);
  $('call').hidden = $('back').hidden = true; $('end').hidden = $('cam').hidden = false;
  const c = call = { player: createPlayer(), ws: new WebSocket(`ws://${location.host}/call?id=${encodeURIComponent(person.id)}${meeting ? '&rapat=1' : ''}${plan ? `&jadwal=${encodeURIComponent(plan.id)}` : ''}`), stopRing: plan ? () => {} : ringback(), plan, meeting, heard: '', aiText: '', loud: 0, members: [], joining: new Set() };
  onChange();
  c.ws.onmessage = (e) => onMessage(c, JSON.parse(e.data));
  c.ws.onclose = () => { if (c === call) end('Panggilan terputus.'); };
  c.timer = setInterval(() => {
    const talking = c.player.speaker(), level = Math.min(1, c.player.level() * 6);
    for (const t of $('tiles').children) { t.classList.toggle('talking', t.dataset.id === talking); t.style.setProperty('--l', t.dataset.id === talking ? level : 0); }
    $('status').textContent = !c.ready ? 'Memanggil…' : c.joining.size ? 'Menambahkan anggota…' : c.player.isPlaying() ? `${c.members.find((x) => x.id === talking)?.name ?? ''} bicara` : Date.now() - (c.cutAt ?? 0) < 3000 ? 'Berhenti karena mendengar suaramu' : 'Mendengarkan';
    if (!c.start) return;
    const s = Math.floor((Date.now() - c.start) / 1000);
    $('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${c.delay && c.delay < 20 ? `, jeda ${c.delay.toFixed(1).replace('.', ',')} detik` : ''}`;
    if (s >= 14 * 60) end('Panggilan ditutup karena sudah 14 menit. Kamu bisa menelepon lagi.');
  }, 80);
  try {
    const mic = await startMic((d, rms) => onMicChunk(c, d, rms));
    if (c !== call) return mic.stop();
    c.mic = mic; $('mute').hidden = false; drawMute(false);
  } catch (e) {
    if (c === call) $('error').textContent = e.name === 'NotFoundError' ? 'Mic tidak ditemukan. Kamu tetap bisa mengetik.'
      : 'Mic belum diizinkan. Klik ikon gembok di samping alamat, lalu izinkan mikrofon.';
  }
}
function drawMute(off) {
  $('mute').classList.toggle('off', off);
  $('mute').ariaLabel = $('mute').title = off ? 'Nyalakan mic' : 'Matikan mic';
  $('mute').querySelector('use').setAttribute('href', `icons.svg#${off ? 'mic-off' : 'mic'}`);
}
$('chat').onclick = () => {
  const hidden = $('callView').classList.toggle('nochat');
  $('chat').ariaLabel = $('chat').title = hidden ? 'Tampilkan obrolan' : 'Sembunyikan obrolan';
  $('chat').ariaPressed = String(!hidden);
};
$('call').onclick = dial;
$('back').onclick = leave;
$('end').onclick = () => end();
$('mute').onclick = () => {
  call.muted = !call.muted; call.mic.setMuted(call.muted);
  drawMute(call.muted);
  // hening singkat supaya AI tahu ucapan sudah selesai
  if (call.muted && call.ready) for (let i = 0; i < 25; i++) call.ws.send(JSON.stringify({ type: 'audio', data: btoa('\0'.repeat(1280)) }));
};
// Kamera: AI bisa melihatmu. Gambar hanya diteruskan ke AI, tidak disimpan.
function drawCam(c) {
  const on = Boolean(c?.cam);
  $('self').hidden = !on;
  $('cam').ariaPressed = String(on);
  $('cam').ariaLabel = on ? 'Matikan kamera' : 'Nyalakan kamera';
  $('cam').title = on ? 'Matikan kamera' : 'Nyalakan kamera: AI bisa melihatmu';
  $('cam').querySelector('use').setAttribute('href', `icons.svg#${on ? 'video' : 'video-off'}`);
}
$('cam').onclick = async () => {
  const c = call;
  if (!c || c.camBusy) return;
  if (c.cam) {
    c.cam.stop(); c.cam = null; drawCam(c);
    if (c.ready) c.ws.send(JSON.stringify({ type: 'camera', on: false }));
    return;
  }
  c.camBusy = true;
  try {
    const cam = await startCamera($('self'), (data) => { if (c === call && c.ready) c.ws.send(JSON.stringify({ type: 'video', data })); });
    if (c !== call) return cam.stop();
    c.cam = cam; drawCam(c);
    if (c.ready) c.ws.send(JSON.stringify({ type: 'camera', on: true }));
  } catch (e) {
    if (c === call) $('error').textContent = e.name === 'NotFoundError' ? 'Kamera tidak ditemukan.' : e.name === 'NotReadableError' ? 'Kamera sedang dipakai aplikasi lain.' : 'Kamera belum diizinkan. Klik ikon gembok di samping alamat, lalu izinkan kamera.';
  } finally { c.camBusy = false; }
};

$('form').onsubmit = (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text || !call?.ready) return;
  stopTalking(call);
  bubble('user', text); call.ws.send(JSON.stringify({ type: 'text', text })); $('text').value = '';
};

// Mode rapat: AI membahas serius dan mendalam; pilihan diingat di browser ini
let meeting = false;
try { meeting = localStorage.rapat === '1'; } catch { /* tidak penting */ }
function drawMeeting() {
  $('meeting').ariaPressed = String(meeting);
  $('meeting').title = meeting ? 'Mode rapat menyala. Klik untuk kembali ngobrol santai.' : 'Mode rapat: semua AI membahas serius dan mendalam, tetap boleh bercanda';
}
function sendMeeting(c) { c.meeting = meeting; c.ws.send(JSON.stringify({ type: 'meeting', on: meeting })); }
$('meeting').onclick = () => {
  meeting = !meeting; drawMeeting();
  try { localStorage.rapat = meeting ? '1' : '0'; } catch { /* tidak penting */ }
  if (call?.ready) sendMeeting(call);
};
drawMeeting();

// Seberapa mudah AI dipotong; pilihan diingat di browser ini
try { if (localStorage.selaan in SELAAN) $('ease').value = localStorage.selaan; } catch { /* tidak penting */ }
$('ease').onchange = () => { try { localStorage.selaan = $('ease').value; } catch { /* tidak penting */ } };
