// Papan informasi di kanan halaman utama: kartu jam dan kalender sebulan dengan tanggal merah dan jadwal
import { onPlans, occursOn, newPlan, editPlan } from './schedule.js';
import { holiday } from './holidays.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const menu = $('dayMenu');
let shown = new Date(), today = ymdOf(new Date()), events = [];
shown.setDate(1);

// ---------- jam ----------
function tick() {
  const d = new Date();
  $('clockTime').textContent = `${pad(d.getHours())}.${pad(d.getMinutes())}`;
  $('clockSec').textContent = pad(d.getSeconds());
  $('clockDay').textContent = d.toLocaleDateString('id-ID', { weekday: 'long' });
  $('clockDate').textContent = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  $('clock').dateTime = d.toISOString();
  // lewat tengah malam: kalender pindah ke hari baru
  if (ymdOf(d) !== today) { today = ymdOf(d); shown = new Date(d.getFullYear(), d.getMonth(), 1); draw(); }
  setTimeout(tick, 1000 - d.getMilliseconds());
}

// ---------- kalender ----------
function draw() {
  const y = shown.getFullYear(), m = shown.getMonth(), total = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
  $('calTitle').textContent = shown.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  $('calToday').hidden = y === new Date().getFullYear() && m === new Date().getMonth();
  const cells = DAYS.map((d, i) => el('span', { className: `dow${i === 6 ? ' off' : ''}`, textContent: d }));
  for (let i = 0; i < lead; i++) cells.push(el('span'));
  for (let day = 1; day <= total; day++) {
    const ymd = `${y}-${pad(m + 1)}-${pad(day)}`, h = holiday(ymd), sunday = new Date(y, m, day).getDay() === 0, has = events.some((e) => occursOn(e, ymd));
    const label = [new Date(y, m, day).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }), h.off, h.leave, has && 'ada jadwal'].filter(Boolean).join(', ');
    cells.push(el('button', {
      className: ['day', ymd === today && 'today', (h.off || sunday) && 'off', h.leave && 'leave', has && 'has', ymd < today && 'past'].filter(Boolean).join(' '),
      textContent: day, title: h.off || h.leave || '', ariaLabel: label, onclick: (ev) => open(ymd, ev.currentTarget),
    }));
  }
  $('calGrid').replaceChildren(...cells);
}

// menu kecil saat tanggal diklik: libur, jadwal hari itu, dan tombol tambah jadwal
function open(ymd, cell) {
  const [y, m, d] = ymd.split('-').map(Number), h = holiday(ymd);
  const list = events.filter((e) => occursOn(e, ymd)).sort((a, b) => a.time.localeCompare(b.time));
  const close = () => menu.hidePopover();
  menu.replaceChildren(
    el('b', { className: 'dayTitle', textContent: new Date(y, m - 1, d).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }),
    ...(h.off ? [el('p', { className: 'red', textContent: h.off })] : []),
    ...(h.leave ? [el('p', { className: 'soft', textContent: h.leave })] : []),
    ...list.map((e) => el('button', { className: 'dayPlan', onclick: () => { close(); editPlan(e); } }, el('b', { textContent: e.time.replace(':', '.') }), el('span', { textContent: e.title }), el('small', { textContent: e.kind }))),
    ...(!list.length && !h.off && !h.leave ? [el('p', { className: 'soft', textContent: 'Belum ada jadwal.' })] : []),
    ymd < today ? el('p', { className: 'soft', textContent: 'Tanggal ini sudah lewat.' })
      : el('button', { className: 'primary', onclick: () => { close(); newPlan(ymd); } }, el('span', { textContent: '+ Tambah jadwal' })),
  );
  menu.showPopover();
  const r = cell.getBoundingClientRect(), w = menu.offsetWidth, hgt = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px`;
  menu.style.top = `${r.bottom + 6 + hgt > innerHeight - 8 ? Math.max(8, r.top - hgt - 6) : r.bottom + 6}px`;
}

const move = (n) => { shown = new Date(shown.getFullYear(), shown.getMonth() + n, 1); draw(); };
$('calPrev').onclick = () => move(-1);
$('calNext').onclick = () => move(1);
$('calToday').onclick = () => { const d = new Date(); shown = new Date(d.getFullYear(), d.getMonth(), 1); draw(); };
onPlans((list) => { events = list; draw(); });
tick();
