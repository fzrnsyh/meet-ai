# Meet AI 1.0.1

1. Pasang Node.js versi LTS dari https://nodejs.org
2. Buat API key di https://aistudio.google.com/apikey. Jangan aktifkan billing supaya tetap gratis.
3. Ekstrak ZIP, lalu klik dua kali `Mulai.bat`.
4. Saat Notepad terbuka, tempel API key setelah `GEMINI_API_KEY=`, simpan, lalu tutup.
5. Browser terbuka di http://localhost:3100. Klik wajah karakter dan izinkan mikrofon.

Sudah punya aplikasi Kota Luwuk? Salin file `.env` dari folder lama ke folder ini supaya tidak perlu mengisi kunci lagi.
Kalau karakter lama mau ikut, salin juga folder `data`.

Pakai headset. Untuk berhenti, tutup jendela hitamnya.
Saat meeting, klik tanda tambah pada kontak untuk mengajak AI lain (maksimal tiga).
Ingatan percakapan ada di `data/panggilan`. Lihat atau hapus lewat menu Batin.
Untuk cek kode: `npm test`.
