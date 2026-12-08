// Mulut AI yang bergerak: letak bibir dan dagu dicari sekali dari fotonya (MediaPipe, jalan di browser),
// lalu saat bicara rahang bawah diturunkan dan rongga mulut digambar di antara bibir.
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
// nomor titik wajah MediaPipe
const UPPER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]; // garis dalam bibir atas, kiri ke kanan
const LOWER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]; // garis dalam bibir bawah, kiri ke kanan
const JAW = [172, 397], CHIN = 152, NOSE = 2;

let finder = null;
function landmarker() {
  finder ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import(`${LIB}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 });
  })();
  finder.catch(() => { finder = null; }); // gagal (misalnya internet putus): dicoba lagi di foto berikutnya
  return finder;
}

// Titik penting mulut dalam piksel foto, atau null kalau wajah tidak ketemu. Hasil disimpan di browser per foto.
export async function findMouth(img, key) {
  const store = `mulut:${key}`;
  try { const saved = localStorage[store]; if (saved) return JSON.parse(saved); } catch { /* tidak penting */ }
  const face = (await landmarker()).detect(img).faceLandmarks?.[0];
  const at = (i) => [face[i].x * img.naturalWidth, face[i].y * img.naturalHeight];
  const out = face ? { upper: UPPER.map(at), lower: LOWER.map(at), jaw: JAW.map(at), chin: at(CHIN), nose: at(NOSE) } : null;
  try { localStorage[store] = JSON.stringify(out); } catch { /* penyimpanan penuh: dihitung ulang lain kali */ }
  return out;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Garis pertemuan bibir di posisi x; bibir di foto sering miring, jadi tidak dianggap lurus
function lineAt(m, x) {
  const mid = m.upper.map(([ux, uy], i) => [(ux + m.lower[i][0]) / 2, (uy + m.lower[i][1]) / 2]);
  const [a, b] = [mid[0], mid.at(-1)], slope = (b[1] - a[1]) / (b[0] - a[0] || 1);
  if (x <= a[0]) return a[1] + slope * (x - a[0]);
  if (x >= b[0]) return b[1] + slope * (x - b[0]);
  const i = mid.findIndex((p) => p[0] >= x), [p, q] = [mid[i - 1] ?? mid[0], mid[i]];
  return q[0] === p[0] ? q[1] : p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
}

// Seberapa jauh titik (x, y) ikut turun bersama rahang, 0 sampai 1
function weight(m, x, y) {
  const cx = (m.upper[0][0] + m.upper.at(-1)[0]) / 2, half = (m.upper.at(-1)[0] - m.upper[0][0]) / 2;
  const line = lineAt(m, x), chin = m.chin[1], jawHalf = Math.abs(m.jaw[1][0] - m.jaw[0][0]) / 2;
  const u = Math.abs(x - cx) / half;
  // di dalam mulut: bibir bawah lepas dari bibir atas, membuka lonjong (sudut bibir tetap rapat),
  // makin ke bawah menuju dagu makin ikut turun penuh
  const lens = u < 1 ? (1 - u * u) ** 0.6 : 0, near = 1 - smooth(line, line + (chin - line) * 0.45, y);
  const sharp = y >= line ? lens * near + (1 - near) : 0;
  const soft = smooth(line - (chin - line) * 0.15, chin, y); // di pipi: meregang pelan
  const mix = smooth(0.85, 1.5, u);
  const vertical = sharp * (1 - mix) + soft * mix;
  const sides = 1 - smooth(jawHalf * 0.75, jawHalf * 1.08, Math.abs(x - cx));
  const neck = 1 - smooth(chin, chin + (chin - line) * 0.7, y);
  return vertical * sides * neck;
}

// Satu segitiga foto dipindah ke posisi barunya
function triangle(ctx, img, s, d) {
  const [[x0, y0], [x1, y1], [x2, y2]] = s, [[u0, v0], [u1, v1], [u2, v2]] = d;
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (!det) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / det;
  const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det, e = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / det;
  // diperbesar sedikit supaya tidak ada garis tipis di sambungan
  const gx = (u0 + u1 + u2) / 3, gy = (v0 + v1 + v2) / 3, grow = (p, q) => [p + Math.sign(p - gx) * 0.8, q + Math.sign(q - gy) * 0.8];
  ctx.save();
  ctx.beginPath(); ctx.moveTo(...grow(u0, v0)); ctx.lineTo(...grow(u1, v1)); ctx.lineTo(...grow(u2, v2)); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, e, u0 - a * x0 - c * y0, v0 - b * x0 - e * y0);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

// Menggambar rahang yang terbuka. ctx sudah dalam ukuran piksel foto; open 0 sampai 1.
export function drawMouth(ctx, img, m, open) {
  const width = m.upper.at(-1)[0] - m.upper[0][0], drop = open * width * 0.2;
  if (drop < 0.4) return;
  const cx = (m.upper[0][0] + m.upper.at(-1)[0]) / 2, jawHalf = Math.abs(m.jaw[1][0] - m.jaw[0][0]) / 2;
  const left = cx - jawHalf * 1.15, right = cx + jawHalf * 1.15, top = m.nose[1], bottom = m.chin[1] + (m.chin[1] - top) * 0.6;
  // Jaring dibelah tepat di garis bibir: bagian bawah bergeser utuh, jadi bibir tidak ikut melar
  const N = 12, ROWS = 8;
  const column = (i) => {
    const x = left + ((right - left) * i) / N, line = lineAt(m, x);
    const below = Array.from({ length: ROWS + 1 }, (_, j) => { const y = line + ((bottom - line) * j) / ROWS; return [x, y, y + drop * weight(m, x, Math.max(y, line + 0.5))]; });
    const above = Array.from({ length: ROWS + 1 }, (_, j) => { const y = top + ((line - top) * j) / ROWS; return [x, y, y + drop * weight(m, x, Math.min(y, line - 0.5))]; });
    return [above, below];
  };
  const cols = Array.from({ length: N + 1 }, (_, i) => column(i));
  for (let i = 0; i < N; i++) {
    for (const part of [0, 1]) {
      const a = cols[i][part], b = cols[i + 1][part];
      for (let j = 0; j < ROWS; j++) {
        const p = [a[j], b[j], b[j + 1], a[j + 1]];
        if (p.every((q) => q[2] === q[1])) continue; // bagian yang tidak bergerak sudah tergambar
        for (const t of [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]) triangle(ctx, img, t.map((q) => [q[0], q[1]]), t.map((q) => [q[0], q[2]]));
      }
    }
  }
  // rongga mulut: dari garis bibir atas sampai bibir bawah yang sudah turun
  // bibir bawah selalu ikut rahang (dihitung tepat di bawah garis bibir supaya tidak tertinggal)
  const lower = m.lower.map(([x, y]) => [x, y + drop * weight(m, x, Math.max(y, lineAt(m, x) + 0.5))]);
  ctx.save();
  ctx.beginPath(); m.upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); [...lower].reverse().forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath();
  ctx.clip();
  const y0 = Math.min(...m.upper.map((p) => p[1])), y1 = Math.max(...lower.map((p) => p[1]));
  const dark = ctx.createLinearGradient(0, y0, 0, y1); dark.addColorStop(0, '#3a1418'); dark.addColorStop(1, '#170608');
  ctx.fillStyle = dark; ctx.fillRect(m.upper[0][0] - 2, y0 - 2, width + 4, y1 - y0 + 4);
  // gigi atas, samar di bawah bibir atas; makin ke pinggir makin tertutup bayangan
  const teeth = Math.min(drop * 0.35, width * 0.08), mid = (m.upper[0][0] + m.upper.at(-1)[0]) / 2;
  const tone = ctx.createLinearGradient(m.upper[0][0], 0, m.upper.at(-1)[0], 0);
  tone.addColorStop(0, '#6e5f5600'); tone.addColorStop(0.3, '#b9ada1'); tone.addColorStop(0.5, '#cbc0b3'); tone.addColorStop(0.7, '#b9ada1'); tone.addColorStop(1, '#6e5f5600');
  ctx.filter = 'blur(1px)'; ctx.fillStyle = tone; ctx.globalAlpha = 0.6 * smooth(width * 0.06, width * 0.16, drop); // gigi baru terlihat kalau mulut cukup terbuka
  ctx.beginPath(); m.upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); [...m.upper].reverse().forEach(([x, y]) => ctx.lineTo(x, y + teeth * (1 - ((x - mid) / (width / 2)) ** 2 * 0.6))); ctx.closePath(); ctx.fill();
  // bayangan tipis di bawah bibir atas supaya rongga terlihat dalam
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#170608'; ctx.lineWidth = 1.2; ctx.strokeStyle = '#170608';
  ctx.beginPath(); m.upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  ctx.restore();
}
