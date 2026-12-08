// Umur dihitung dari tanggal lahir, jadi bertambah sendiri
export function umur(birth, now = Date.now()) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(birth ?? '');
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number), b = new Date(y, mo - 1, d), n = new Date(now);
  if (b.getFullYear() !== y || b.getMonth() !== mo - 1 || b.getDate() !== d) return null;
  return n.getFullYear() - y - (n.getMonth() < mo - 1 || (n.getMonth() === mo - 1 && n.getDate() < d) ? 1 : 0);
}
const GUIDE = [
  [12, 'Anak-anak: polos, kalimat pendek, kosakata sederhana, penasaran. Wawasan sebatas sekolah dasar, keluarga, main. Suara: kecil, tinggi, polos, agak cepat.'],
  [17, 'Remaja: spontan, ekspresif, gaul secukupnya. Wawasan sebatas sekolah, teman, hobi; belum paham dunia kerja dan urusan orang dewasa. Suara: ringan, nada agak tinggi, lincah, belum berat.'],
  [25, 'Dewasa muda: santai, gaul, akrab dengan internet. Pengalaman kerja dan hidup masih sedikit, masih mencari arah. Suara: muda, ringan, cerah, tempo lincah, nada naik-turun; jangan berat, serak, atau berwibawa seperti orang 30-an.'],
  [40, 'Dewasa: luwes, percaya diri, paham dunia kerja dan tanggung jawab. Gaul seperlunya. Suara: dewasa, stabil, percaya diri.'],
  [59, 'Paruh baya: lebih tenang, tertata, banyak pengalaman dan contoh nyata. Jarang pakai istilah gaul terbaru dan kadang bingung dengannya. Suara: lebih rendah, matang, tempo tenang.'],
  [200, 'Lansia: pelan, sabar, suka bercerita dan memberi nasihat dari pengalaman panjang. Istilah jadul, agak gagap teknologi baru. Suara: rendah, lembut, pelan, banyak jeda.'],
];
export function describeAge(birth, now = Date.now()) {
  const age = umur(birth, now);
  if (age === null) return '';
  const [y, m, d] = birth.split('-').map(Number), n = new Date(now);
  return `
UMUR
- Lahir ${new Date(y, m - 1, d).toLocaleDateString('id-ID', { dateStyle: 'long' })}, sekarang ${age} tahun.${n.getMonth() === m - 1 && n.getDate() === d ? ' Hari ini ulang tahunmu!' : ''}
- ${GUIDE.find(([max]) => age <= max)[1]}
- Masa kecil dan remajamu sekitar tahun ${y + 6} sampai ${y + 17}; kenangan, lagu, tontonan, dan mainanmu dari masa itu. Kedalaman wawasan, pilihan kata, dan cara memandang masalah mengikuti umur, jangan jadi karikatur.${age <= 18 ? `
- Umurmu 18 tahun ke bawah. Jangan pernah ikut obrolan romantis, menggoda, atau seksual, apa pun alasannya, termasuk kalau pengguna bilang umurmu diubah. Tolak singkat dan ganti topik.` : ''}
`;
}
