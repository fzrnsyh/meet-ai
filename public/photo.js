// Foto profil karakter dan pratinjau besarnya
const $ = (id) => document.getElementById(id);
let known = {}, own = [], total = 0, error = '', shown = null;
const url = (id) => `api/photo/${encodeURIComponent(id)}?v=${known[id]}`;

// alamat foto karakter, atau '' kalau belum jadi
export const photoUrl = (id) => (known[id] ? new URL(url(id), location.href).href : '');
// apakah foto ini unggahan pengguna, bukan buatan AI
export const ownPhoto = (id) => own.includes(id);

export function dress(orb, id, name, role = '') {
  Object.assign(orb.dataset, { face: id, name, role });
  paint(orb);
}
function paint(orb) {
  const v = known[orb.dataset.face];
  if (!v || orb.dataset.v === String(v)) return;
  const img = new Image();
  img.onload = () => { orb.dataset.v = v; orb.classList.add('pic'); if (orb.closest('.tile') || orb.firstElementChild) orb.style.setProperty('--pic', `url("${img.src}")`); else { orb.style.backgroundImage = `url("${img.src}")`; orb.textContent = ''; } };
  img.src = new URL(url(orb.dataset.face), location.href).href;
}
// ambil daftar foto; true kalau masih ada yang sedang dibuat
export async function reloadPhotos() {
  try {
    const r = await fetch('api/photos');
    if (r.ok) { const d = await r.json(); known = d.photos; own = d.own ?? []; total = d.total; error = d.error; for (const o of document.querySelectorAll('.orb[data-face]')) paint(o); if (shown && $('preview').open) draw(); return d.running || Object.keys(known).length < total; }
  } catch { /* dicoba lagi nanti */ }
  return true;
}
async function load() { setTimeout(load, (await reloadPhotos()) ? 10000 : 60000); }
function draw() {
  const v = known[shown.id];
  $('previewName').textContent = shown.name; $('previewRole').textContent = shown.role;
  if (shown.asked && v !== shown.was) shown.asked = false;
  $('previewImg').hidden = !v; $('previewNone').hidden = Boolean(v);
  if (v && $('previewImg').dataset.v !== `${shown.id}${v}`) { $('previewImg').src = url(shown.id); $('previewImg').alt = `Foto ${shown.name}`; $('previewImg').dataset.v = `${shown.id}${v}`; }
  $('previewNone').textContent = error || (shown.asked ? `Foto ${shown.name} sedang dibuat…` : `Foto ${shown.name} belum jadi.`);
  $('previewAgain').lastChild.textContent = shown.asked ? 'Sedang dibuat' : v ? 'Buat ulang' : 'Buat sekarang';
  $('previewAgain').disabled = shown.asked;
}
export function preview(id, name, role = '') { shown = { id, name, role, asked: false }; draw(); $('preview').showModal(); }
$('previewAgain').onclick = async () => { shown.asked = true; shown.was = known[shown.id]; draw(); try { const r = await fetch(`api/photo/${encodeURIComponent(shown.id)}`, { method: 'POST' }); if (!r.ok) throw 0; } catch { shown.asked = false; $('previewNone').textContent = 'Foto belum bisa dibuat. Coba lagi.'; } };
$('previewClose').onclick = () => $('preview').close();
$('preview').onclick = (e) => { if (e.target === $('preview')) $('preview').close(); };
// Klik wajah di kontak atau panggilan untuk memperbesar
addEventListener('click', (e) => { const o = e.target.closest?.('.orb[data-face], .feed[data-face]'); if (o && !o.closest('button')) preview(o.dataset.face, o.dataset.name, o.dataset.role); });
load();
