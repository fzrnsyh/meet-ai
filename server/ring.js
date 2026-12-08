// Nada sambung: berapa lama berdering dan apakah diangkat, dari kegiatannya jam segini
const ASLEEP = /tidur|terlelap/i;
const BUSY = /rapat|meeting|kerja|kantor|mengajar|ngajar|kuliah|kelas|nyetir|menyetir|perjalanan|ibadah|sholat|salat|misa|praktik|operasi|shift|melayani/i;
export const MISSED_FOR = 10 * 60000; // setelah tak terangkat, telepon berikutnya dalam 10 menit pasti diangkat

export function pickup({ activity = '', missedAt = 0, meeting = false, now = Date.now(), random = Math.random } = {}) {
  const sec = (a, b) => Math.round((a + random() * (b - a)) * 1000);
  // seperti orang yang melihat panggilan tak terjawab lalu mengangkat telepon berikutnya
  if (now - missedAt < MISSED_FOR) return { answer: true, ring: sec(2, 5), note: 'tadi dia sudah meneleponmu tapi tidak sempat kamu angkat' };
  if (meeting) return { answer: true, ring: sec(2, 5), note: '' }; // rapat sudah dijanjikan
  if (ASLEEP.test(activity)) {
    return random() < 0.4 ? { answer: true, ring: sec(10, 18), note: 'kamu baru terbangun karena telepon ini dan masih ngantuk' } : { answer: false, ring: 25000, why: 'lagi tidur' };
  }
  if (BUSY.test(activity)) {
    return random() < 0.75 ? { answer: true, ring: sec(6, 14), note: 'kamu sedang di tengah kegiatan itu, jadi mengangkat sambil agak buru-buru' } : { answer: false, ring: 25000, why: 'lagi sibuk' };
  }
  return { answer: true, ring: sec(3, 9), note: '' };
}
