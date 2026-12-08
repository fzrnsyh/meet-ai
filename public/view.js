// Berpindah halaman di panggung
const PAGES = ['idle', 'callView'];
let calling = false;
export function setView(name) {
  if (name === 'idle' && calling) name = 'callView';
  for (const p of PAGES) document.getElementById(p).hidden = p !== name;
  document.body.dataset.view = name;
}
export function inCall(on) { calling = on; document.body.classList.toggle('calling', on); }

// Jam dan tanggal di kanan atas, sama dengan jam laptop
const now = document.getElementById('now');
function tick() {
  const d = new Date(), jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), hari = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  now.firstChild.textContent = jam; if (now.lastChild.textContent !== hari) now.lastChild.textContent = hari;
  now.dateTime = d.toISOString();
  setTimeout(tick, 1000 - d.getMilliseconds());
}
tick();
