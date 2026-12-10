// Libur nasional dan cuti bersama Indonesia, dari SKB 3 Menteri (setneg.go.id) untuk 2026 dan 2027.
// Tahun lain hanya memakai libur bertanggal tetap. Tambahkan tahun baru di sini setelah SKB-nya terbit.
const OFF = {
  '2026-01-01': 'Tahun Baru 2026 Masehi', '2026-01-16': 'Isra Mikraj Nabi Muhammad saw.', '2026-02-17': 'Tahun Baru Imlek 2577 Kongzili',
  '2026-03-19': 'Hari Suci Nyepi (Tahun Baru Saka 1948)', '2026-03-21': 'Idulfitri 1447 H', '2026-03-22': 'Idulfitri 1447 H',
  '2026-04-03': 'Wafat Yesus Kristus', '2026-04-05': 'Paskah', '2026-05-01': 'Hari Buruh Internasional', '2026-05-14': 'Kenaikan Yesus Kristus',
  '2026-05-27': 'Iduladha 1447 H', '2026-05-31': 'Hari Raya Waisak 2570 BE', '2026-06-01': 'Hari Lahir Pancasila',
  '2026-06-16': 'Tahun Baru Islam 1448 H', '2026-08-17': 'Hari Kemerdekaan RI', '2026-08-25': 'Maulid Nabi Muhammad saw.', '2026-12-25': 'Hari Raya Natal',
  '2027-01-01': 'Tahun Baru 2027 Masehi', '2027-01-05': 'Isra Mikraj Nabi Muhammad saw.', '2027-02-06': 'Tahun Baru Imlek 2578 Kongzili',
  '2027-03-08': 'Hari Suci Nyepi (Tahun Baru Saka 1949)', '2027-03-10': 'Idulfitri 1448 H', '2027-03-11': 'Idulfitri 1448 H',
  '2027-03-26': 'Wafat Yesus Kristus', '2027-03-28': 'Paskah', '2027-05-01': 'Hari Buruh Internasional', '2027-05-06': 'Kenaikan Yesus Kristus',
  '2027-05-17': 'Iduladha 1448 H', '2027-05-20': 'Hari Raya Waisak 2571 BE', '2027-06-01': 'Hari Lahir Pancasila',
  '2027-06-06': 'Tahun Baru Islam 1449 H', '2027-08-15': 'Maulid Nabi Muhammad saw.', '2027-08-17': 'Hari Kemerdekaan RI',
  '2027-12-25': 'Hari Raya Natal', '2027-12-26': 'Isra Mikraj Nabi Muhammad saw.',
};
const LEAVE = {
  '2026-02-16': 'Imlek', '2026-03-18': 'Nyepi', '2026-03-20': 'Idulfitri', '2026-03-23': 'Idulfitri', '2026-03-24': 'Idulfitri',
  '2026-05-15': 'Kenaikan Yesus Kristus', '2026-05-28': 'Iduladha', '2026-12-24': 'Natal',
  '2027-02-05': 'Imlek', '2027-03-09': 'Idulfitri', '2027-03-12': 'Idulfitri', '2027-03-15': 'Idulfitri',
  '2027-03-25': 'Wafat Yesus Kristus', '2027-05-18': 'Iduladha', '2027-05-19': 'Waisak', '2027-12-24': 'Natal',
};
const FIXED = { '01-01': 'Tahun Baru Masehi', '05-01': 'Hari Buruh Internasional', '06-01': 'Hari Lahir Pancasila', '08-17': 'Hari Kemerdekaan RI', '12-25': 'Hari Raya Natal' };
const KNOWN = new Set(Object.keys(OFF).map((d) => d.slice(0, 4)));

// ymd "2026-12-25" -> { off: nama libur | '', leave: cuti bersama | '' }
export function holiday(ymd) {
  const off = OFF[ymd] ?? (KNOWN.has(ymd.slice(0, 4)) ? '' : FIXED[ymd.slice(5)] ?? '');
  return { off, leave: LEAVE[ymd] ? `Cuti bersama ${LEAVE[ymd]}` : '' };
}
