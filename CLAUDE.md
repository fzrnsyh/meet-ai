# Meet AI: catatan proyek

Ringkasan dari sesi panjang di claude.ai (Desember 2026) tempat aplikasi ini dibuat. Baca ini sebagai ingatan proyek.

## Pemilik dan cara membantunya
- Pengguna berbahasa Indonesia, santai ("bro"), awam soal kode. Laptop Windows, i5-7300U, RAM 8 GB.
- Balas dalam bahasa Indonesia yang tenang, jelas, tidak kaku, dan ringkas. Mulai dari jawabannya. Hindari istilah teknis tanpa penjelasan.
- Kerjakan langsung perubahan kodenya. Kalau dia yang harus mengubah sendiri, tunjukkan **Kode sebelumnya** dan **Diganti menjadi**.
- Jangan mengubah yang tidak diminta. Kalau melihat potensi error, beri tahu terus terang.
- Tutup dengan langkah singkat: perlu tutup dan buka lagi `Mulai.bat` (kalau `server/` berubah) atau cukup Ctrl+F5 (kalau hanya `public/`).
- Jujur kalau baru diuji dengan AI tiruan, belum dengan Gemini asli.

## Apa ini
Aplikasi meeting suara dengan karakter AI, mirip Zoom, jalan di laptop sendiri. Pengguna membuat karakter lalu mengatur kepribadian dan keahliannya. Maksimal tiga AI dalam satu meeting.

## Riwayat dan keputusan
1. Ide awal: video call di PC dengan lawan bicara AI. Sekarang tiap AI tampil di kotak kamera seperti Zoom: fotonya diam (atas permintaan pengguna, 10 Des 2026: jangan goyang), hanya bibir yang bergerak (`public/face.js`). Mulutnya ikut membuka (`public/mouth.js`): letak bibir dicari sekali per foto dengan MediaPipe dari CDN, hasilnya disimpan di browser.
2. Proyek itu melebar jadi simulasi "Kota Luwuk" (peta, warga, uang, motor, agenda, chat HP). Itu aplikasi lain, folder `video-call-ai`, port 3000. Jangan disentuh dari sini.
3. Pada 8 Desember 2026 pengguna minta kembali ke tujuan awal: **hanya Meet AI**, dengan desain dan sistem kepribadian yang sama. Jangan menambah lagi fitur kota kecuali diminta.
4. Tambahan di Meet AI 1.0: tab Keahlian, kolom Catatan keahlian, dan geseran sifat yang bisa diatur sejak karakter dibuat.

## Menjalankan
- Pengguna: klik dua kali `Mulai.bat`, lalu http://localhost:3100.
- Uji: `npm install` sekali, lalu `npm test`. Semua tes (103) harus lulus sebelum bilang selesai.
- Node 20.12 ke atas, ES modules, Express, `ws`, `@google/genai`. Frontend JavaScript polos tanpa framework dan tanpa proses build.

## Peta file
- `server/index.js` rute API, WebSocket `/call`, dan penyalaan server.
- `server/live.js` satu-satunya yang mengenal Gemini: suara langsung, daftar suara, analisis setelah panggilan.
- `server/persona.js` menyusun instruksi karakter. Tempat utama untuk mengubah cara AI berpikir dan bicara.
- `server/room.js` giliran bicara sampai tiga AI. `server/ring.js` nada sambung dan kapan telepon tidak diangkat. `server/quota.js` kuota gratis dan model cadangan.
- `server/store.js` validasi dan simpan karakter (`expertise`, `traits`, skill, dan lainnya).
- `server/soul.js` perasaan dan kedekatan. `feelings.js` pola hubungan. `life.js` sifat dasar dan keseharian. `lessons.js` karakter polos yang dibentuk lewat obrolan. `memory.js` ingatan panggilan.
- `server/schedule.js` jadwal rapat, kelas, atau ngobrol (`data/jadwal.json`); saat jamnya tiba AI yang menelepon duluan, tanpa nada sambung.
- `server/tone.js` nada dan pilihan suara; `voiceGender`/`fitsGender` menjaga suara selalu sesuai jenis kelamin. `age.js` umur. `user.js` profil pengguna. `photo.js` foto karakter (Pollinations, gratis), atau foto unggahan pengguna (`own` di `data/foto/foto.json`, tidak ditimpa foto AI).
- `public/app.js` panggilan. `contacts.js` daftar, formulir karakter, Batin, profil. `audio.js` mic, pemutar, dan nada sambung. `camera.js` kamera pengguna (gambar ke AI, tidak disimpan). `interrupt.js` selaan. `view.js` halaman dan jam. `photo.js` foto. `face.js` layar kamera AI (foto diam, hanya bibir bergerak). `mouth.js` gerak mulut. `schedule.js` menu Jadwal, pengingat, dan telepon masuk (hanya jalan selama halaman terbuka). `board.js` papan info kanan (jam, kalender sebulan, dan kartu obrolan saat panggilan); tanggal merah dari `holidays.js` (SKB 2026–2027, tambah tahun baru di sana).
- `data/` buatan aplikasi: `karakter.json`, `jiwa.json`, `hidup.json`, `pelajaran.json`, `pengguna.json`, `jadwal.json`, `panggilan/`, `foto/`.

## Yang mudah salah
- Geseran sifat disimpan di karakter (`traits`) dan di `hidup.json`. `traitsChanged` menandai pengguna yang menggeser; tanpa itu sifat yang tumbuh dari obrolan tidak boleh ditimpa.
- Mengganti nama, kelamin, profesi, atau tanggal lahir membuat kehidupan karakter disusun ulang, tapi `traits` yang diatur pengguna tetap dipakai.
- Kuota Gemini gratis terbatas. Jangan menambah panggilan AI tanpa alasan; satu panggilan cukup satu analisis di akhir.
- Panggilan ditutup otomatis di menit ke-14.
- Server hanya menerima localhost, dengan cek Host dan Origin. Jangan dilonggarkan.
- `Mulai.bat` harus memakai akhir baris CRLF.

## Desain
Biru-putih: biru `#1a4fff`, biru tua `#1238c4`, teks `#0c1f4f`, latar `#eef4ff`. Huruf Plus Jakarta Sans (sudah disertakan). Ikon Lucide di `public/icons.svg`; ikon baru ditambahkan sebagai `<symbol>`. Kalimat di layar pendek dan bahasa Indonesia.

## Keamanan dan batas isi
- Kunci API hanya di `.env`. Jangan pernah membaca, menampilkan, atau meminta pengguna menempelkannya di chat.
- `data/` berisi obrolan pribadi. Buka hanya kalau perlu untuk memperbaiki masalah, dan jangan menghapusnya tanpa izin.
- Karakter jujur bahwa ia AI kalau ditanya serius. Tidak ada isi seksual eksplisit, dan tidak ada romansa kalau karakter atau pengguna 18 tahun ke bawah. Karakter tidak menahan atau membuat pengguna merasa bersalah saat mau pergi.
