// ─────────────────────────────────────────────────────────────────────
// Başlangıç akışı
// DOMContentLoaded: ayarları yükler, auth kontrolü, WhatsApp yoklaması, oturum geri yükleme ve ilk çizim.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── BAŞLANGIÇ AKIŞI ────────────────────────────────────────────────
async function baslangicAkisi() {
  await ayarlariYukle();
  urunSecenekleriniDoldur();
  const bugun = localDateStr();
  const bInput = document.getElementById('rapor-baslangic');
  const sInput = document.getElementById('rapor-bitis');
  if (bInput && !bInput.value) bInput.value = bugun;
  if (sInput && !sInput.value) sInput.value = bugun;
  const cTarih = document.getElementById('cikanlar-tarih');
  if (cTarih && !cTarih.value) cTarih.value = bugun;
  const gTarih = document.getElementById('gider-tarih');
  if (gTarih && !gTarih.value) gTarih.value = bugun;
  const kb = document.getElementById('karlilik-baslangic');
  const ks = document.getElementById('karlilik-bitis');
  if (kb && !kb.value) kb.value = bugun.slice(0, 8) + '01';
  if (ks && !ks.value) ks.value = bugun;

  bildirimDurumunuGuncelle();

  await aktifSiparisleriYukle();
  await gunlukIstatistikleriGuncelle();
  await cikanlariYukle();
  startWaPolling();
  oturumGeriYukle();
}

// ─── SAYFA YÜKLENDIĞİNDE ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('login-sifre')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') girisYap();
  });
  document.getElementById('login-kullanici')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('login-sifre')?.focus();
  });

  // PWA: service worker kaydı (opsiyonel, hata olursa yok say)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  document.getElementById('urun-turu')?.addEventListener('change', seciliUrunFiyatiniGuncelle);

  // Fırından çıkanlar: isim araması (gecikmeli) + tarih değişimi
  document.getElementById('cikanlar-arama')?.addEventListener('input', () => {
    clearTimeout(cikanlarTimeout);
    cikanlarTimeout = setTimeout(cikanlariYukle, 350);
  });
  document.getElementById('cikanlar-tarih')?.addEventListener('change', cikanlariYukle);

  const yetkili = await authKontrol();
  if (yetkili) await baslangicAkisi();
});
