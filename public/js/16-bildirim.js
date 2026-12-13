// ─────────────────────────────────────────────────────────────────────
// Masaüstü bildirimleri
// Tarayıcı bildirim izni durumu ve masaüstü bildirimi gönderme.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── MASAÜSTÜ BİLDİRİMİ ─────────────────────────────────────────────
function bildirimDestekleniyor() {
  return typeof Notification !== 'undefined';
}

function bildirimDurumunuGuncelle() {
  const btn = document.getElementById('btn-bildirim');
  if (!btn) return;
  if (!bildirimDestekleniyor()) { btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');
  if (Notification.permission === 'granted') {
    btn.textContent = '🔔';
    btn.title = 'Masaüstü bildirimleri AÇIK';
    btn.classList.add('text-emerald-400');
  } else {
    btn.textContent = '🔕';
    btn.title = 'Masaüstü bildirimlerini aç';
    btn.classList.remove('text-emerald-400');
  }
}

async function bildirimDurumunuDegistir() {
  if (!bildirimDestekleniyor()) { showToast('Tarayıcınız masaüstü bildirimini desteklemiyor.', 'warning'); return; }
  if (Notification.permission === 'granted') {
    maasustuBildirim('Bildirimler açık', 'Yeni sipariş geldiğinde burada göreceksiniz. 🔥');
    showToast('Masaüstü bildirimleri zaten açık. ✅', 'info');
    return;
  }
  const izin = await Notification.requestPermission();
  bildirimDurumunuGuncelle();
  if (izin === 'granted') {
    showToast('Masaüstü bildirimleri açıldı. ✅', 'success');
    maasustuBildirim('Bildirimler açıldı', 'Yeni sipariş geldiğinde haber vereceğiz. 🔥');
  } else {
    showToast('Bildirim izni verilmedi.', 'warning');
  }
}

function maasustuBildirim(baslik, govde) {
  try {
    if (!bildirimDestekleniyor() || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'visible') return; // sekme açıkken gereksiz
    new Notification(baslik, { body: govde });
  } catch (e) {}
}

