// Memutuskan: ucapan pengguna saat AI bicara itu tanda menyimak, atau selaan?
const SAMBUTAN = /^(h+m+|m+|mhm+|i?ya+|yap|yep|yoi|oke+|ok|okay|o+h+|a+h+|gitu|begitu|heeh|(ha){2,}h?|(he){2,}h?|(wk)+|wa+h+|wow|sip+|siap|betul|bener|benar|mantap|ehem)$/;

export function judge(transcript) {
  const words = transcript.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\bhe eh\b/g, 'heeh').split(/\s+/).filter(Boolean);
  return !transcript.includes('?') && words.every((w) => SAMBUTAN.test(w)) ? 'lanjut' : 'berhenti';
}

const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const TEGAS = /^(tunggu|stop|bentar|sebentar|udah|cukup|diam|eh)$/;
export const tegas = (heard) => words(heard).some((w) => TEGAS.test(w));
// Suara AI sendiri yang masuk lagi lewat speaker
export function isEcho(heard, aiText) {
  const h = words(heard), ai = new Set(words(aiText));
  if (!h.length || !ai.size) return false;
  const same = h.filter((w) => ai.has(w)).length / h.length;
  return h.length >= 3 ? same >= 0.7 : same === 1 && !tegas(heard);
}
// [potongan suara 40 ms berturut-turut, batas keras, jumlah kata minimal]
export const SELAAN = { Mudah: [17, 0.025, 1], Normal: [30, 0.035, 2], Sulit: [55, 0.05, 4] };
export const enough = (heard, min) => tegas(heard) || words(heard).length >= min;
