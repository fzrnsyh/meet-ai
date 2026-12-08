// Wajah AI seperti di kamera video call: foto yang bernapas, bergoyang pelan, dan bergerak mengikuti suaranya
import { findMouth, drawMouth } from './mouth.js';

const TAU = Math.PI * 2, FPS = 30;

// angka acak tetap per karakter, supaya tiap orang punya gaya gerak sendiri
function seeded(id) {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// gerak halus tanpa pola: gabungan beberapa gelombang lambat, hasil -1 sampai 1
function drift(rand) {
  const w = Array.from({ length: 3 }, () => ({ f: 0.04 + rand() * 0.22, p: rand() * TAU, a: 0.4 + rand() * 0.6 }));
  const sum = w.reduce((a, x) => a + x.a, 0);
  return (t) => w.reduce((a, x) => a + x.a * Math.sin(t * x.f * TAU + x.p), 0) / sum;
}
// butiran halus kamera, dibuat sekali
let grain = null;
function noise() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 128;
  const g = grain.getContext('2d'), d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return grain;
}

// src() -> alamat foto atau ''; level() -> kerasnya suara karakter ini, 0 sampai 1
export function liveFace(canvas, { id, src, level }) {
  const ctx = canvas.getContext('2d'), rand = seeded(id);
  const sway = drift(rand), bob = drift(rand), tilt = drift(rand), breath = 3.6 + rand() * 1.6;
  const start = performance.now(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1; // pengguna yang minta gerak dikurangi
  let img = null, mouth = null, jaw = 0, wanted = '', talk = 0, beat = 0, last = start, drawn = 0, shade = null, pattern = null;
  function load(url) {
    if (!url || url === wanted) return;
    wanted = url;
    const i = new Image();
    i.onload = () => {
      if (wanted !== url) return;
      img = i; mouth = null; canvas.classList.add('on');
      // letak mulut dicari sekali per foto; kalau gagal, kepala tetap bergerak tanpa mulut
      findMouth(i, url).then((m) => { if (img === i) mouth = m; }, (e) => console.warn('Mulut belum bisa digerakkan:', e?.message ?? e));
    };
    i.src = url;
  }
  function frame(now) {
    if (!canvas.isConnected) return; // kotak sudah diganti
    requestAnimationFrame(frame);
    if (now - drawn < 1000 / FPS - 2) return; // hemat tenaga laptop
    drawn = now;
    const dt = Math.min(0.1, (now - last) / 1000), t = (now - start) / 1000;
    last = now;
    load(src());
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (!W || !H || !img) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; shade = null; }
    // suara diperhalus: naik cepat, turun pelan
    const l = Math.max(0, Math.min(1, level() || 0));
    talk += (l - talk) * (l > talk ? 0.5 : 0.12);
    jaw += (l ** 1.6 - jaw) * (l > jaw ? 0.65 : 0.35); // mulut lebih cepat mengikuti tiap suku kata
    beat += dt * (2.2 + talk * 5); // ritme gerak kira-kira mengikuti suku kata
    const zoom = Math.max(W / img.width, H / img.height) * (1.1 + 0.008 * Math.sin((t * TAU) / breath) + talk * 0.018);
    const w = img.width * zoom, h = img.height * zoom;
    const dx = sway(t) * W * 0.012 + Math.sin(beat * 1.3) * talk * W * 0.007;
    const dy = bob(t) * H * 0.01 + Math.sin(beat) * talk * H * 0.014;
    const turn = ((tilt(t) * 0.9 + Math.sin(beat * 0.7) * talk * 1.4) * Math.PI) / 180;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // wajah di foto ada di tengah agak ke atas; titik itu jadi poros gerak kepala
    ctx.translate(W / 2 + dx * calm, H * 0.42 + dy * calm); ctx.rotate(turn * calm);
    ctx.translate(-w / 2, -h * 0.4); ctx.scale(zoom, zoom); // mulai di sini ukurannya piksel foto
    ctx.drawImage(img, 0, 0);
    if (mouth) drawMouth(ctx, img, mouth, jaw);
    ctx.restore();
    // kesan kamera: butiran halus dan sudut sedikit gelap
    pattern ??= ctx.createPattern(noise(), 'repeat');
    ctx.save();
    ctx.globalAlpha = 0.06; ctx.globalCompositeOperation = 'overlay';
    ctx.translate(-Math.random() * 128, -Math.random() * 128); ctx.fillStyle = pattern; ctx.fillRect(0, 0, W + 128, H + 128);
    ctx.restore();
    if (!shade) { shade = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#0c1f4f59'); }
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(frame);
}
