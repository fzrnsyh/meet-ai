# Meet AI 1.0.1

1. Pasang Node.js versi LTS dari https://nodejs.org
2. Buat API key di https://aistudio.google.com/apikey. Jangan aktifkan billing supaya tetap gratis.
3. Ekstrak ZIP, lalu klik dua kali `Mulai.bat`.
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
