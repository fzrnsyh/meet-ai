// Wajah AI seperti di kamera video call: foto diam, hanya bibir yang bergerak mengikuti suaranya
import { findMouth, drawMouth } from './mouth.js';

const FPS = 30;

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
export function liveFace(canvas, { src, level }) {
  const ctx = canvas.getContext('2d');
  let img = null, mouth = null, jaw = 0, wanted = '', drawn = 0, shade = null, pattern = null;
  function load(url) {
    if (!url || url === wanted) return;
    wanted = url;
    const i = new Image();
    i.onload = () => {
      if (wanted !== url) return;
      img = i; mouth = null; canvas.classList.add('on');
      // letak mulut dicari sekali per foto; kalau gagal, foto tetap tampil tanpa gerak mulut
      findMouth(i, url).then((m) => { if (img === i) mouth = m; }, (e) => console.warn('Mulut belum bisa digerakkan:', e?.message ?? e));
    };
    i.src = url;
  }
  function frame(now) {
    if (!canvas.isConnected) return; // kotak sudah diganti
    requestAnimationFrame(frame);
    if (now - drawn < 1000 / FPS - 2) return; // hemat tenaga laptop
    drawn = now;
    load(src());
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (!W || !H || !img) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; shade = null; }
    // suara diperhalus: mulut cepat membuka tiap suku kata, menutup sedikit lebih pelan
    const l = Math.max(0, Math.min(1, level() || 0));
    jaw += (l ** 1.6 - jaw) * (l > jaw ? 0.65 : 0.35);
    // foto diam memenuhi kotak, wajah di tengah agak ke atas
    const zoom = Math.max(W / img.width, H / img.height) * 1.1, w = img.width * zoom, h = img.height * zoom;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2 - w / 2, H * 0.42 - h * 0.4); ctx.scale(zoom, zoom); // mulai di sini ukurannya piksel foto
    ctx.drawImage(img, 0, 0);
    if (mouth) drawMouth(ctx, img, mouth, jaw);
    ctx.restore();
    // kesan kamera: butiran halus yang diam dan sudut sedikit gelap
    pattern ??= ctx.createPattern(noise(), 'repeat');
    ctx.save();
    ctx.globalAlpha = 0.06; ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = pattern; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (!shade) { shade = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#0c1f4f59'); }
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(frame);
}
