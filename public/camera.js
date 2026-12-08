// Kamera pengguna: tampil di layar dan dikirim ke AI sebagai gambar kecil, paling sering sekali per detik
const WIDTH = 640, EVERY = 1000, KEEP = 4000; // gambar yang hampir sama dilewati, tapi tetap dikirim tiap 4 detik

export async function startCamera(video, onFrame) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' } });
  video.srcObject = stream;
  await video.play().catch(() => {});
  const big = document.createElement('canvas'), small = document.createElement('canvas');
  small.width = 32; small.height = 24;
  const tiny = small.getContext('2d', { willReadFrequently: true });
  let last = null, sentAt = 0;
  const timer = setInterval(() => {
    if (!video.videoWidth) return;
    // bandingkan dengan gambar sebelumnya dalam ukuran sangat kecil supaya hemat kuota
    tiny.drawImage(video, 0, 0, 32, 24);
    const px = tiny.getImageData(0, 0, 32, 24).data, gray = new Uint8Array(768);
    for (let i = 0; i < 768; i++) gray[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3;
    const diff = last ? gray.reduce((a, v, i) => a + Math.abs(v - last[i]), 0) / 768 : 255;
    if (diff < 4 && Date.now() - sentAt < KEEP) return;
    last = gray; sentAt = Date.now();
    const scale = Math.min(1, WIDTH / video.videoWidth);
    big.width = Math.round(video.videoWidth * scale); big.height = Math.round(video.videoHeight * scale);
    big.getContext('2d').drawImage(video, 0, 0, big.width, big.height);
    onFrame(big.toDataURL('image/jpeg', 0.6).split(',')[1]);
  }, EVERY);
  return { stop() { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; } };
}
