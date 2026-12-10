// Jadwal meeting dan kelas: daftar, formulir, pengingat, dan telepon masuk dari AI saat jamnya tiba
import { startCall, callState, color } from './app.js';
import { dress } from './photo.js';

const $ = (id) => document.getElementById(id);
const form = $('planForm');
const RING_FOR = 45000; // telepon masuk berdering paling lama 45 detik
let events = [], people = [], options = null, editing = null, ringing = null;

async function api(url, method = 'GET', body) {
  let res;
  try { res = await fetch(url, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('Aplikasi tidak berjalan. Buka lagi Mulai.bat.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? 'Terjadi kesalahan. Coba lagi.');
  return data;
}
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const icon = (name) => { const t = document.createElement('template'); t.innerHTML = `<svg><use href="icons.svg#${name}"/></svg>`; return t.content.firstChild; };
const who = (e) => e.people.map((id) => people.find((c) => c.id === id)).filter(Boolean);
const names = (e) => who(e).map((c) => c.name).join(', ') || 'Karakter sudah dihapus';

// "Hari ini, 19.00", "Besok, 08.00", atau "Kamis, 11 Des, 19.00"
function when(t) {
  const d = new Date(t), today = new Date(), jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return `Hari ini, ${jam}`;
  if (days === 1) return `Besok, ${jam}`;
  return `${d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })}, ${jam}`;
}

async function load() {
  try {
    [events, people] = await Promise.all([api('api/schedule'), api('api/characters')]);
    options ??= await api('api/options');
    $('planError').textContent = '';
  } catch (e) { $('planError').textContent = e.message; }
  draw();
}

// untuk kalender di papan info
const listeners = [];
export const onPlans = (fn) => { listeners.push(fn); fn(events); };
export const editPlan = (e) => edit(e);
export const newPlan = (date) => edit(null, date);
const weekday = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
// apakah jadwal ini berlangsung pada tanggal "YYYY-MM-DD"
export function occursOn(e, ymd) {
  if (ymd < e.date) return false;
  const w = weekday(ymd);
  if (e.repeat === 'Setiap hari') return true;
  if (e.repeat === 'Hari kerja') return w > 0 && w < 6;
  if (e.repeat === 'Setiap minggu') return w === weekday(e.date);
  return ymd === e.date;
}

function draw() {
  $('planList').replaceChildren(...(events.length ? events.map((e) => el('article', { className: `planItem${e.next ? '' : ' done'}` },
    el('div', { className: 'when' }, el('b', { textContent: e.next ? when(e.next) : 'Sudah lewat' }), el('span', { textContent: e.repeat === 'Sekali' ? e.kind : `${e.kind} · ${e.repeat.toLowerCase()}` })),
    el('div', { className: 'what' }, el('b', { textContent: e.title }), el('span', { textContent: `Bersama ${names(e)}` })),
    el('button', { className: 'icon', title: 'Ubah jadwal', ariaLabel: `Ubah ${e.title}`, onclick: () => edit(e) }, icon('pencil')),
  )) : [el('p', { className: 'hint', textContent: 'Belum ada jadwal. Buat jadwal rapat, kelas, atau ngobrol, nanti AI yang menelepon kamu.' })]));
  // kartu jadwal terdekat di halaman utama
  const soon = events.find((e) => e.next && e.next - Date.now() < 7 * 86400000);
  $('upcoming').hidden = !soon;
  if (soon) $('upcoming').replaceChildren(icon('calendar'), el('span', {}, el('small', { textContent: 'Jadwal berikutnya' }), el('b', { textContent: `${soon.title} · ${when(soon.next)}` }), el('small', { textContent: `${soon.kind} bersama ${names(soon)}` })));
  listeners.forEach((fn) => fn(events));
}

async function edit(e = null, date = '') {
  if (!options) await load();
  if (!options) return;
  editing = e?.id ?? null;
  const pad = (n) => String(n).padStart(2, '0'), soon = new Date(Date.now() + 3600000), today = `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}`;
  $('planFormTitle').textContent = e ? 'Ubah jadwal' : 'Buat jadwal';
  $('planFormError').textContent = '';
  $('planDelete').hidden = !e;
  const fill = (name, list, label = (x) => x) => form.elements[name].replaceChildren(...list.map((x) => el('option', { value: x, textContent: label(x) })));
  fill('kind', options.kinds); fill('repeat', options.repeats);
  fill('remind', options.reminds, (m) => (m ? `${m} menit sebelumnya` : 'Tidak usah'));
  form.elements.title.value = e?.title ?? ''; form.elements.kind.value = e?.kind ?? 'Kelas'; form.elements.repeat.value = e?.repeat ?? 'Sekali'; form.elements.remind.value = String(e?.remind ?? 10);
  form.elements.date.value = e?.date ?? (date || today);
  form.elements.time.value = e?.time ?? (!date || date === today ? `${pad(soon.getHours())}:00` : '09:00');
  form.elements.agenda.value = e?.agenda ?? '';
  $('planPeople').replaceChildren(...(people.length ? people.map((c) => el('label', { className: 'check' }, el('input', { type: 'checkbox', value: c.id, checked: e ? e.people.includes(c.id) : people[0] === c }), el('span', { textContent: `${c.name} (${c.profession})` }))) : [el('p', { className: 'hint', textContent: 'Buat karakter dulu.' })]));
  $('planEditor').showModal();
}

form.onsubmit = async (ev) => {
  ev.preventDefault();
  const body = { title: form.elements.title.value, kind: form.elements.kind.value, repeat: form.elements.repeat.value, remind: +form.elements.remind.value, date: form.elements.date.value, time: form.elements.time.value, agenda: form.elements.agenda.value, people: [...$('planPeople').querySelectorAll('input:checked')].map((i) => i.value) };
  try {
    await api(editing ? `api/schedule/${encodeURIComponent(editing)}` : 'api/schedule', editing ? 'PUT' : 'POST', body);
    // izin notifikasi diminta saat membuat jadwal, supaya pengingat bisa muncul walau jendela lain sedang dipakai
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    $('planEditor').close(); load();
  } catch (e) { $('planFormError').textContent = e.message; }
};
$('planDelete').onclick = async () => {
  try { await api(`api/schedule/${encodeURIComponent(editing)}`, 'DELETE'); $('planEditor').close(); load(); }
  catch (e) { $('planFormError').textContent = e.message; }
};
$('planCancel').onclick = () => $('planEditor').close();
$('planNew').onclick = () => edit();
$('plan').onclick = $('upcoming').onclick = () => { load(); $('schedule').showModal(); };
$('planClose').onclick = () => $('schedule').close();

// ---------- pengingat dan telepon masuk ----------
const seen = (key) => { try { return localStorage[key] === '1'; } catch { return false; } };
const mark = (key) => { try { localStorage[key] = '1'; } catch { /* tidak penting */ } };
let toastTimer = 0;
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 12000); }
function notify(title, body, sticky = false) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return null;
  const n = new Notification(title, { body, requireInteraction: sticky, tag: title });
  n.onclick = () => { focus(); n.close(); };
  return n;
}

// bunyi: ting pendek untuk pengingat, dering berulang untuk telepon masuk
let ctx = null;
function sound(pattern, repeat = 1) {
  try {
    ctx ??= new AudioContext();
    ctx.resume?.();
    const gain = ctx.createGain(); gain.connect(ctx.destination); gain.gain.value = 0;
    const t0 = ctx.currentTime + 0.05, period = pattern.at(-1)[1];
    const osc = pattern.map(([, , f]) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain); o.start(t0); o.stop(t0 + period * repeat); return o; });
    for (let r = 0; r < repeat; r++) for (const [a, b] of pattern) { gain.gain.setValueAtTime(0.12, t0 + r * period + a); gain.gain.setValueAtTime(0, t0 + r * period + b - 0.02); }
    return () => { osc.forEach((o) => { try { o.stop(); } catch { /* sudah berhenti */ } }); gain.disconnect(); };
  } catch { return () => {}; }
}
const chime = () => sound([[0, 0.18, 880], [0.22, 0.5, 660]]);
// dua dering pendek lalu jeda, seperti telepon
const ringtone = () => sound([[0, 0.4, 480], [0.6, 1.0, 480], [1.0, 3.0, 0]], Math.ceil(RING_FOR / 3000));

function incoming(e) {
  const list = who(e);
  if (!list.length) return;
  const [first, ...others] = list;
  $('incomingFaces').replaceChildren(...list.map((c) => { const o = el('div', { className: 'orb', textContent: [...c.name][0].toUpperCase() }); o.style.setProperty('--c', color(c.id)); dress(o, c.id, c.name); return o; }));
  $('incomingName').textContent = `${list.map((c) => c.name).join(', ')} menelepon`;
  $('incomingWhat').textContent = `${e.kind}: ${e.title}`;
  const stop = ringtone(), n = notify(`${first.name} menelepon`, `${e.kind}: ${e.title}`, true);
  const end = (missed) => {
    clearTimeout(ringing?.timer); stop(); n?.close(); ringing = null;
    if ($('incoming').open) $('incoming').close();
    if (missed) toast(`Panggilan tak terjawab dari ${first.name} (${e.title}).`);
  };
  ringing = { timer: setTimeout(() => end(true), RING_FOR) };
  $('answer').onclick = () => { end(false); startCall(first, { plan: e, others }); };
  $('decline').onclick = () => end(false);
  $('incoming').showModal();
}

// dicek berkala; kunci di localStorage mencegah pengingat atau dering yang sama muncul dua kali
function check() {
  const now = Date.now();
  for (const e of events) {
    if (!e.next) continue;
    const key = `jadwal:${e.id}:${e.next}`;
    if (e.remind && now >= e.next - e.remind * 60000 && now < e.next && !seen(`${key}:ingat`)) {
      mark(`${key}:ingat`);
      const text = `${e.kind} "${e.title}" bersama ${names(e)} mulai ${e.remind} menit lagi.`;
      toast(text); chime(); notify('Pengingat jadwal', text);
    }
    if (now >= e.next && now < e.next + 10 * 60000 && !seen(`${key}:dering`)) {
      mark(`${key}:dering`);
      if (callState('') !== 'diam' || ringing) toast(`${e.kind} "${e.title}" sudah mulai, tapi kamu sedang di panggilan lain.`);
      else incoming(e);
    }
  }
}
// daftar diambil ulang tiap menit supaya jadwal berulang dapat waktu berikutnya
setInterval(load, 60000);
setInterval(check, 5000);
document.addEventListener('visibilitychange', check);
$('toast').onclick = () => { $('toast').hidden = true; };
load().then(check);
