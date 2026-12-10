import { startCall, addToCall, callState, onCallChange, color } from './app.js';
import { dress, photoUrl, ownPhoto, reloadPhotos } from './photo.js';

const $ = (id) => document.getElementById(id);
const form = $('charForm');
const EXTRA = ['expertise', 'background', 'likes', 'dislikes'];
let charPhoto, user = {}, photo = '', people = [], editing = null, skills = [], voiceRequest = 0;

async function api(url, method = 'GET', body) {
  let res;
  try { res = await fetch(url, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('Aplikasi tidak berjalan. Buka lagi Mulai.bat.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? 'Terjadi kesalahan. Coba lagi.');
  return data;
}
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }

async function refresh() {
  try {
    people = await api('api/characters');
    $('listError').textContent = '';
    draw();
  } catch (e) { $('listError').textContent = e.message; }
}
const icon = (name) => { const t = document.createElement('template'); t.innerHTML = `<svg><use href="icons.svg#${name}"/></svg>`; return t.content.firstChild; };
function face(name, id, photo) {
  const o = el('div', { className: 'orb', textContent: photo ? '' : [...(name || '?')][0].toUpperCase() });
  o.style.setProperty('--c', id ? color(id) : 'var(--deep)');
  if (id) dress(o, id, name);
  if (photo) o.style.backgroundImage = `url("${photo}")`;
  return o;
}
const subtitle = (c) => c.role ?? c.profession;

function draw() {
  const q = $('search').value.trim().toLowerCase();
  const list = people.filter((c) => `${c.name} ${c.role ?? c.profession} ${c.skills.join(' ')}`.toLowerCase().includes(q));
  $('list').replaceChildren(...(list.length ? list.map(card) : [el('p', { textContent: people.length ? 'Tidak ada kontak yang cocok.' : 'Belum ada kontak. Klik ikon biru di atas untuk membuat karakter pertama.' })]));
  // wajah di halaman utama; klik untuk menelepon
  $('faces').replaceChildren(...people.map((c) => el('button', { title: `Telepon ${c.name}`, onclick: () => startCall(c) }, face(c.name, c.id), el('b', { textContent: c.name }), el('span', { textContent: subtitle(c) }))), el('button', { className: 'new', onclick: () => edit() }, el('div', { className: 'orb' }, icon('plus')), el('b', { textContent: 'Karakter baru' })));
  $('hello').textContent = people.length ? `${user.nick || user.name ? `${user.nick || user.name}, mau` : 'Mau'} ngobrol dengan siapa?` : 'Buat karakter AI pertamamu';
  $('me').replaceChildren(face(user.name || user.nick || 'K', null, user.photo), el('span', {}, el('b', { textContent: user.name || user.nick || 'Kamu' }), el('small', { textContent: user.name || user.nick ? 'Ubah profil' : 'Isi profil kamu' })));
}
$('search').oninput = draw;

export function openMenu(button, items) {
  $('menu').replaceChildren(...items.map(([name, text, onclick, props]) => el('button', { ...props, onclick: () => { $('menu').hidePopover(); onclick(); } }, icon(name), text)));
  $('menu').showPopover();
  const r = button.getBoundingClientRect(), h = $('menu').offsetHeight;
  $('menu').style.left = `${Math.max(8, Math.min(r.left, innerWidth - $('menu').offsetWidth - 12))}px`;
  $('menu').style.top = `${r.bottom + h + 8 > innerHeight ? r.top - h - 4 : r.bottom + 4}px`;
}

function card(c) {
  const state = callState(c.id);
  const [name, label] = { diam: ['phone', 'Telepon'], masuk: ['check', 'Sudah bergabung:'], 'sedang menyambung': ['loader-circle', 'Menyambung:'], penuh: ['plus', 'Tambahkan'], 'bisa ditambah': ['plus', 'Tambahkan'] }[state];
  const go = el('button', { className: 'icon go', title: `${label} ${c.name}`, ariaLabel: `${label} ${c.name}`, disabled: !['diam', 'bisa ditambah'].includes(state), onclick: () => (state === 'diam' ? startCall(c) : addToCall(c)) }, icon(name));
  if (state === 'sedang menyambung') go.firstChild.classList.add('spin');
  const more = el('button', { className: 'icon', title: 'Menu', ariaLabel: `Menu ${c.name}` }, icon('ellipsis'));
  more.onclick = () => openMenu(more, [
    ['heart', 'Batin', () => showMemory(c)],
    ['pencil', 'Ubah', async () => { await refresh(); edit(people.find((x) => x.id === c.id) ?? c); }],
    ['trash-2', 'Hapus', () => askDelete(c), { className: 'soft', disabled: ['masuk', 'sedang menyambung'].includes(state) }],
  ]);
  const calm = !c.mood || c.mood === 'Biasa aja';
  return el('article', { className: `contact${state === 'masuk' ? ' in' : ''}` }, face(c.name, c.id),
    el('div', { className: 'info' }, el('h2', { textContent: c.name }), el('p', { textContent: subtitle(c) }), ...(calm && !c.stage ? (c.activity ? [el('p', { textContent: c.activity })] : []) : [el('p', { className: 'mood', textContent: [calm ? '' : c.mood, c.stage].filter(Boolean).join(', ') })])), more, go);
}

function ask(title, noteText, action, errorBox, yes = 'Hapus') {
  $('yes').textContent = yes;
  $('confirmText').textContent = title; $('confirmNote').textContent = noteText;
  $('yes').onclick = async () => { $('confirm').close(); try { await action(); } catch (e) { errorBox.textContent = e.message; } };
  $('confirm').showModal();
}
const askDelete = (c) => ask(`Hapus ${c.name}?`, 'Karakter dan ingatannya tidak bisa dikembalikan.', async () => { await api(`api/characters/${encodeURIComponent(c.id)}`, 'DELETE'); await refresh(); }, $('listError'));

// Notulen rapat: keputusan, tugas, dan yang masih terbuka
function notesBox(n) {
  const part = (title, list) => (list?.length ? [el('b', { textContent: title }), el('ul', {}, ...list.map((x) => el('li', { textContent: x })))] : []);
  return el('section', { className: 'notes' }, el('h3', { textContent: 'Notulen rapat' }), ...part('Keputusan', n.keputusan), ...part('Tugas', n.tugas), ...part('Masih terbuka', n.terbuka));
}

async function showMemory(c) {
  const url = `api/characters/${encodeURIComponent(c.id)}/memory`;
  $('memTitle').textContent = `Batin ${c.name}`; $('soul').replaceChildren(); $('life').hidden = true; $('school').hidden = !c.learner; $('teachNote').textContent = ''; $('lesson').value = ''; $('memError').textContent = ''; $('memList').replaceChildren(); $('memAll').hidden = true;
  if (!$('memory').open) $('memory').showModal();
  try {
    if (c.learner) await showLessons(c);
    const [list, s] = await Promise.all([api(url), api(`api/characters/${encodeURIComponent(c.id)}/soul`)]);
    $('soul').replaceChildren(el('b', { textContent: `Suasana hati: ${s.label.toLowerCase()}` }),
      ...[['senang', s.mood.senang], ...s.strong].map(([k, v]) => { const bar = el('i'); bar.style.setProperty('--v', `${v}%`); return el('div', { className: 'feel' }, el('span', { textContent: k[0].toUpperCase() + k.slice(1) }), bar, el('span', { textContent: v })); }),
      el('p', { textContent: `Denganmu: ${s.closeness}, ${s.trust}, ${s.affection}` }),
      ...(s.reason ? [el('p', { textContent: s.reason })] : []), ...(s.unresolved ? [el('p', { textContent: `Masih mengganjal: ${s.unresolved}` })] : []),
      ...s.growth.map((g) => el('p', { textContent: `Berubah: ${g}` })),
      el('button', { textContent: 'Pulihkan perasaan', onclick: () => ask(`Pulihkan perasaan ${c.name}?`, 'Suasana hati, kedekatan, dan perubahan sifatnya kembali ke awal. Ingatannya tetap ada.', async () => { await api(`api/characters/${encodeURIComponent(c.id)}/soul`, 'DELETE'); showMemory(c); refresh(); }, $('memError'), 'Pulihkan') }));
    drawLife(c, s.life);
    $('memAll').hidden = !list.length;
    $('memAll').onclick = () => ask(`Hapus semua ingatan ${c.name}?`, `${c.name} akan lupa semua obrolan${c.learner ? ' dan jati dirinya' : ''}, dan perasaannya kembali ke awal. Ini tidak bisa dibatalkan.`, async () => { await api(url, 'DELETE'); showMemory(c); }, $('memError'));
    $('memList').replaceChildren(...(list.length ? list.map((m) => {
      const others = m.members.filter((x) => x.id !== c.id).map((x) => x.name).join(', ');
      return el('article', { className: 'memItem' },
        el('header', {}, el('b', { textContent: m.date }), el('button', { textContent: 'Hapus', onclick: () => ask('Hapus ingatan ini?', `${c.name} akan lupa obrolan ${m.date}.`, async () => { await api(`${url}/${m.id}`, 'DELETE'); showMemory(c); }, $('memError')) })),
        ...(others ? [el('p', { textContent: `Bersama ${others}` })] : []),
        el('pre', { textContent: m.summary ?? 'Ringkasan belum dibuat. Isi obrolannya tetap diingat.' }),
        ...(m.notes ? [notesBox(m.notes)] : m.meeting && !m.summary ? [el('p', { textContent: 'Notulen rapat sedang dibuat. Buka lagi sebentar.' })] : []),
        el('details', {}, el('summary', { textContent: 'Lihat percakapan' }), el('pre', { textContent: m.lines.map((l) => `${l.who}: ${l.text}`).join('\n\n') })));
    }) : [el('p', { textContent: 'Belum ada. Ingatan dibuat setelah kalian selesai menelepon.' })]));
  } catch (e) { $('memError').textContent = e.message; }
}
const TRAIT = { terbuka: ['Suka yang biasa', 'Suka hal baru'], disiplin: ['Spontan', 'Teratur'], supel: ['Pendiam', 'Supel'], ramah: ['Blak-blakan', 'Lembut'], cemas: ['Santai', 'Gampang kepikiran'] };
function drawLife(c, l) {
  $('life').hidden = !l;
  if (!l) return;
  const row = (k, v) => (v ? [el('p', {}, el('b', { textContent: `${k} ` }), v)] : []);
  $('life').replaceChildren(el('h3', { textContent: 'Kehidupannya' }),
    ...row('Jam segini:', l.activity), ...l.today.map((e) => el('p', { textContent: `${e.jam} ${e.teks}` })),
    ...row('Sedang dijalani:', l.threads.join('; ')), ...row('Impian:', l.dream), ...row('Prinsip:', l.values), ...row('Kebiasaan:', l.habits), ...row('Orang dekat:', l.circle.join('; ')),
    ...row('Takut:', l.fear), ...row('Rahasia:', l.secret), ...(l.locked ? [el('p', { className: 'mood', textContent: 'Masih ada yang dia simpan. Makin dekat dan dipercaya, makin banyak yang dia buka.' })] : []),
    el('button', { textContent: 'Susun ulang hidupnya', onclick: () => ask(`Susun ulang hidup ${c.name}?`, 'Sifat dasar, rutinitas, orang dekat, dan ceritanya diganti baru. Ingatan dan perasaannya tetap ada.', async () => { await api(`api/characters/${encodeURIComponent(c.id)}/life`, 'DELETE'); showMemory(c); }, $('memError'), 'Susun ulang') }));
}
let traits = null, moved = false;
async function drawSliders(c) {
  const id = c?.id ?? null, put = () => {
    $('sliders').replaceChildren(...Object.entries(TRAIT).map(([k, [a, b]]) => el('label', { className: 'slide' }, el('span', { textContent: a }), el('input', { type: 'range', min: 0, max: 100, value: traits?.[k] ?? 50, ariaLabel: `${a} sampai ${b}`, oninput: (e) => { traits = { terbuka: 50, disiplin: 50, supel: 50, ramah: 50, cemas: 50, ...traits, [k]: +e.target.value }; moved = true; $('sliderNote').textContent = 'Sifat ini dipakai mulai panggilan berikutnya, dan bisa bergeser pelan lewat obrolan.'; } }), el('span', { textContent: b }))));
  };
  traits = c?.traits ?? null; moved = false; put();
  $('sliderNote').textContent = traits ? 'Bisa bergeser pelan lewat obrolan.' : 'Geser untuk menentukan sifatnya. Kalau dibiarkan, AI yang menentukan.';
  if (!c || c.learner) return;
  const s = await api(`api/characters/${encodeURIComponent(c.id)}/soul`).catch(() => null);
  if (s?.life && editing === id && !moved) { traits = s.life.traits; put(); }
}
const LEVEL = ['', 'baru dengar', 'mulai paham', 'paham', 'lancar', 'mahir'];
async function showLessons(c) {
  const url = `api/characters/${encodeURIComponent(c.id)}/lessons`, list = await api(url);
  $('schoolTitle').textContent = list.length ? `Dirinya sejauh ini (${list.length})` : 'Dirinya masih kosong';
  $('lessons').replaceChildren(...list.reverse().map((l) => el('div', { className: 'lesson' },
    el('div', {}, el('span', { textContent: `${l.topic}: ${l.fact}` }), el('p', { textContent: l.kind === 'pengetahuan' ? `${l.kind}, ${LEVEL[l.level]}` : l.kind })),
    el('button', { textContent: 'Hapus', ariaLabel: `Hapus ${l.topic}`, onclick: async () => { try { await api(`${url}/${l.id}`, 'DELETE'); await showLessons(c); } catch (e) { $('memError').textContent = e.message; } } }))));
  $('teach').onsubmit = async (e) => {
    e.preventDefault();
    const b = $('teach').querySelector('button');
    b.disabled = true; $('teachNote').textContent = `Membentuk ${c.name}…`;
    try {
      const { count } = await api(url, 'POST', { text: $('lesson').value });
      $('teachNote').textContent = count ? `${count} hal diterapkan ke ${c.name}. Berlaku di panggilan berikutnya.` : 'Belum ada yang bisa diterapkan dari tulisan itu. Coba lebih jelas.';
      if (count) { $('lesson').value = ''; await showLessons(c); refresh(); }
    } catch (err) { $('teachNote').textContent = err.message; }
    b.disabled = false;
  };
}
$('memClose').onclick = () => $('memory').close();
$('no').onclick = () => $('confirm').close();

function drawSkills() {
  $('skills').replaceChildren(...skills.map((s) => el('span', { className: 'tag' }, s,
    el('button', { type: 'button', textContent: '×', ariaLabel: `Hapus skill ${s}`, onclick: () => { skills = skills.filter((x) => x !== s); drawSkills(); } }))));
}
function takeSkill() {
  for (const s of $('skill').value.split(',').map((x) => x.trim()).filter(Boolean)) if (!skills.some((x) => x.toLowerCase() === s.toLowerCase())) skills.push(s);
  $('skill').value = ''; drawSkills();
}
$('skill').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); takeSkill(); } };

async function loadVoices(selected = '') {
  const mine = ++voiceRequest, gender = form.gender.value, box = form.voice;
  const fill = (list) => {
    box.replaceChildren(new Option('Otomatis, sesuai umur', ''), ...list.map((v) => new Option(v.fit ? `${v.label} (cocok umur)` : v.label, v.id)), new Option('Suara umum', 'umum'));
    if (selected && ![...box.options].some((o) => o.value === selected)) box.add(new Option(selected, selected));
    box.value = selected;
  };
  fill([]);
  const list = await api(`api/voices?gender=${gender}&birth=${form.birth.value}`).catch(() => []);
  if (mine === voiceRequest) { selected = box.value; fill(list); }
}
form.querySelectorAll('[name=gender]').forEach((r) => { r.onchange = () => loadVoices(); });

function learnerMode() {
  const on = form.learner.checked;
  $('goalBox').hidden = !on;
  form.querySelector('[data-tab=keahlian]').hidden = on;
  $('sliderBox').hidden = on;
}
form.learner.onchange = learnerMode;
form.birth.onchange = () => loadVoices(form.voice.value);

function showTab(name) {
  form.querySelectorAll('[data-tab]').forEach((t) => { t.ariaSelected = String(t.dataset.tab === name); });
  form.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
}
form.querySelectorAll('[data-tab]').forEach((t) => { t.onclick = () => showTab(t.dataset.tab); });

function edit(c) {
  editing = c?.id ?? null;
  $('formTitle').textContent = c ? `Ubah ${c.name}` : 'Tambah karakter';
  form.reset(); $('formError').textContent = '';
  form.elements.name.value = c?.name ?? ''; form.gender.value = c?.gender ?? 'P'; form.profession.value = c?.profession ?? '';
  form.relation.value = c?.relation ?? 'Mengalir saja'; form.attach.value = c?.attach ?? 'Aman'; form.love.value = c?.love ?? 'Waktu bareng';
  form.tone.value = c?.tone ?? 'Sesuai umur'; form.temper.value = c?.temper ?? 'Seimbang'; form.level.value = c?.level ?? 'Ahli'; form.elements.style.value = c?.style ?? 'Santai';
  form.learner.checked = c?.learner ?? false; form.birth.value = c?.birth ?? ''; form.goal.value = c?.goal ?? ''; learnerMode();
  for (const k of EXTRA) form.elements[k].value = c?.[k] ?? '';
  showTab('identitas'); drawSliders(c);
  skills = [...(c?.skills ?? [])]; drawSkills(); loadVoices(c?.voice);
  charPhoto = undefined; drawCharPhoto();
  $('editor').showModal();
}

// Foto karakter: charPhoto undefined = tidak diubah, data URL = foto pilihan, '' = kembali ke foto buatan AI
function drawCharPhoto() {
  const own = editing && ownPhoto(editing), src = charPhoto ?? (editing ? photoUrl(editing) : '');
  $('charPhoto').style.backgroundImage = src ? `url("${src}")` : '';
  $('charPhoto').textContent = src ? '' : [...(form.elements.name.value || 'K')][0].toUpperCase();
  $('charPhotoAi').hidden = !(charPhoto || (charPhoto === undefined && own));
  $('charPhotoNote').textContent = charPhoto ? 'Foto pilihanmu. Tersimpan setelah klik Simpan.'
    : charPhoto === '' ? 'Foto buatan AI akan dibuat ulang setelah disimpan.'
    : own ? 'Foto pilihanmu. Fotonya hanya tampil di aplikasi, tidak dikirim ke AI.'
    : 'Foto dibuat otomatis oleh AI sesuai identitasnya. Kamu juga bisa memakai foto sendiri.';
}
$('charPhotoAi').onclick = () => { charPhoto = charPhoto && !(editing && ownPhoto(editing)) ? undefined : ''; drawCharPhoto(); };
form.elements.name.addEventListener('input', () => { if (!$('charPhoto').style.backgroundImage) drawCharPhoto(); });
$('charPhotoFile').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { // dipotong persegi, sedikit ke atas supaya wajah tidak terpotong, lalu dikecilkan
    const img = await createImageBitmap(file), n = Math.min(img.width, img.height), cv = Object.assign(document.createElement('canvas'), { width: 640, height: 640 });
    cv.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) * 0.25, n, n, 0, 0, 640, 640);
    charPhoto = cv.toDataURL('image/jpeg', 0.88); $('formError').textContent = ''; drawCharPhoto();
  } catch { $('formError').textContent = 'Foto tidak bisa dibuka. Coba foto lain.'; }
};
$('add').onclick = () => edit();
$('cancel').onclick = () => $('editor').close();
form.onsubmit = async (e) => {
  e.preventDefault(); takeSkill();
  const save = form.querySelector('.save');
  save.disabled = true;
  try {
    const data = { name: form.elements.name.value, gender: form.gender.value, profession: form.profession.value, skills, level: form.level.value, style: form.elements.style.value, voice: form.voice.value, temper: form.temper.value, tone: form.tone.value, relation: form.relation.value, attach: form.attach.value, love: form.love.value, ...(traits && !form.learner.checked && { traits, traitsChanged: moved }), learner: form.learner.checked, birth: form.birth.value, goal: form.goal.value, ...Object.fromEntries(EXTRA.map((k) => [k, form.elements[k].value])) };
    if (charPhoto !== undefined) data.photo = charPhoto;
    await api(editing ? `api/characters/${encodeURIComponent(editing)}` : 'api/characters', editing ? 'PUT' : 'POST', data);
    $('editor').close(); await reloadPhotos(); await refresh();
  } catch (err) { $('formError').textContent = err.message; showTab(/^(Profesi|Skill|Isi minimal|Tingkat)/.test(err.message) ? 'keahlian' : /^(Nama|Jenis|Tanggal)/.test(err.message) ? 'identitas' : /romantis/.test(err.message) ? 'perasaan' : form.querySelector('[aria-selected=true]').dataset.tab); }
  save.disabled = false;
};

// Profil pengguna
const uform = $('userForm'), USER = ['name', 'nick', 'gender', 'birth', 'city', 'job', 'hobbies', 'about', 'avoid'];
function drawPhoto() {
  $('photoView').style.backgroundImage = photo ? `url("${photo}")` : '';
  $('photoView').textContent = photo ? '' : [...(uform.elements.name.value || 'K')][0].toUpperCase();
  $('photoDrop').hidden = !photo;
}
function addExtra(x = {}) {
  const row = el('div', { className: 'extra' }, el('input', { placeholder: 'Nama info', ariaLabel: 'Nama info', maxLength: 40, value: x.label ?? '' }), el('input', { placeholder: 'Isinya', ariaLabel: 'Isi info', maxLength: 300, value: x.value ?? '' }));
  row.append(el('button', { type: 'button', className: 'icon', ariaLabel: 'Hapus info ini', onclick: () => row.remove() }, icon('x')));
  $('extras').append(row);
  return row;
}
$('extraAdd').onclick = () => addExtra().firstChild.focus();
$('me').onclick = () => {
  for (const k of USER) uform.elements[k].value = user[k] ?? '';
  photo = user.photo ?? ''; $('userError').textContent = ''; $('extras').replaceChildren(); (user.extra ?? []).forEach(addExtra);
  drawPhoto(); $('profile').showModal();
};
$('userClose').onclick = () => $('profile').close();
$('photoDrop').onclick = () => { photo = ''; drawPhoto(); };
$('photo').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { // dipotong persegi dan dikecilkan supaya ringan
    const img = await createImageBitmap(file), n = Math.min(img.width, img.height), cv = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    cv.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, 256, 256);
    photo = cv.toDataURL('image/jpeg', 0.85); $('userError').textContent = ''; drawPhoto();
  } catch { $('userError').textContent = 'Foto tidak bisa dibuka. Coba foto lain.'; }
};
uform.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const extra = [...$('extras').children].map((r) => ({ label: r.children[0].value, value: r.children[1].value }));
    user = await api('api/user', 'PUT', { ...Object.fromEntries(USER.map((k) => [k, uform.elements[k].value])), photo, extra });
    $('profile').close(); draw();
  } catch (err) { $('userError').textContent = err.message; }
};
try { user = await api('api/user'); } catch { /* refresh() menampilkan galatnya */ }

try {
  const { levels, styles, tempers, tones, attaches, loves, relations } = await api('api/options');
  const hint = { Aman: 'Bicara terbuka', Cemas: 'Minta diyakinkan', Menghindar: 'Diam dan gengsi', 'Tarik-ulur': 'Tarik-ulur' };
  form.attach.append(...attaches.map((x) => new Option(hint[x] ?? x, x))); form.love.append(...loves.map((x) => new Option(x))); form.relation.append(...relations.map((x) => new Option(x)));
  form.tone.append(...tones.map((x) => new Option(x))); form.temper.append(...tempers.map((x) => new Option(x))); form.level.append(...levels.map((x) => new Option(x))); form.elements.style.append(...styles.map((x) => new Option(x)));
} catch { /* refresh() menampilkan galatnya */ }
refresh();

// Perasaan baru selesai dihitung beberapa detik setelah panggilan ditutup
let wasCalling = false;
onCallChange(() => {
  draw();
  const calling = people.some((c) => callState(c.id) !== 'diam');
  if (wasCalling && !calling) [4000, 12000, 25000].forEach((t) => setTimeout(() => { if (!document.querySelector('dialog[open]')) refresh(); }, t));
  wasCalling = calling;
});
form.oninput = () => { $('formError').textContent = ''; };
