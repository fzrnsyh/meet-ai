// Berpindah halaman di panggung
const PAGES = ['idle', 'callView'];
let calling = false;
export function setView(name) {
  if (name === 'idle' && calling) name = 'callView';
  for (const p of PAGES) document.getElementById(p).hidden = p !== name;
  document.body.dataset.view = name;
}
export function inCall(on) { calling = on; document.body.classList.toggle('calling', on); }

