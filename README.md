# Meet AI

Aplikasi meeting suara dan video dengan karakter AI yang terasa seperti ngobrol dengan manusia sungguhan. Jalan di laptop sendiri, ditenagai Gemini Live, dan gratis dipakai dengan kunci API Gemini tanpa billing.

*A local voice and video meeting app with lifelike AI characters, powered by Gemini Live. The interface is in Indonesian.*

![Rapat dengan dua karakter AI: Bayu sedang bicara, obrolan tampil di samping](docs/preview-rapat.png)

## Fitur

- **Meeting sampai tiga AI sekaligus.** Giliran bicara diatur: AI bisa saling mengoper, menyela, dan membantah.
- **Layar kamera AI.** Foto karakter bernapas, kepalanya bergerak, dan mulutnya ikut membuka saat bicara.
- **Kamera kamu.** AI bisa melihat ekspresi dan barang yang kamu tunjukkan. Gambar tidak pernah disimpan.
- **Mode rapat.** Pembahasan serius dan mendalam, tetap boleh bercanda, lalu notulen otomatis: keputusan, tugas, dan yang masih terbuka.
- **Terasa manusiawi.** Nada sambung, kadang tidak diangkat kalau karakter sedang tidur atau sibuk, pembuka telepon sesuai suasana hati, dan pamit sendiri sebelum waktu habis.
- **Karakter yang hidup.** Kepribadian, keahlian, perasaan, kedekatan, ingatan antarpanggilan, dan kehidupan sehari-hari yang terus berkembang.
- **Privat.** Karakter dan obrolan tersimpan di laptop sendiri; server hanya menerima akses dari komputer itu.

| Beranda | Membuat karakter |
| --- | --- |
| ![Beranda dengan tiga karakter AI](docs/preview-beranda.png) | ![Formulir karakter dengan tab Identitas, Keahlian, Suara, Perasaan, dan Kepribadian](docs/preview-karakter.png) |

## Cara pakai (versi 1.0.1)

1. Pasang Node.js versi LTS dari https://nodejs.org
2. Buat API key di https://aistudio.google.com/apikey. Jangan aktifkan billing supaya tetap gratis.
3. Unduh proyek ini (tombol **Code → Download ZIP**), ekstrak, lalu klik dua kali `Mulai.bat`.
4. Saat Notepad terbuka, tempel API key setelah `GEMINI_API_KEY=`, simpan, lalu tutup.
5. Browser terbuka di http://localhost:3100. Klik wajah karakter dan izinkan mikrofon.

Pakai headset. Untuk berhenti, tutup jendela hitamnya.
Saat meeting, klik tanda tambah pada kontak untuk mengajak AI lain (maksimal tiga).
Ingatan percakapan ada di `data/panggilan`. Lihat atau hapus lewat menu Batin.
Untuk cek kode: `npm test`.

## Untuk pengembang

Meet AI adalah aplikasi meeting suara dengan karakter AI (Gemini Live) yang jalan di laptop sendiri. Kontribusi terbuka.

Aturan penting:
- Server hanya menerima localhost (cek Host dan Origin). Jangan dilonggarkan.
- Kuota Gemini gratis terbatas. Jangan menambah panggilan AI tanpa alasan.
- Karakter jujur bahwa ia AI kalau ditanya serius, tanpa isi seksual eksplisit, dan tanpa romansa kalau karakter atau pengguna 18 tahun ke bawah.
- `Mulai.bat` harus memakai akhir baris CRLF.

## Lisensi

MIT. Lihat file `LICENSE`.
