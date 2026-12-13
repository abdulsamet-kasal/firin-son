// ─────────────────────────────────────────────────────────────────────
// WhatsApp durum takibi
// WA durumunu 3 sn'de bir yoklar; başlangıç overlay'i ve QR modalını yönetir; yeniden bağlan / oturumu kapat.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── WHATSAPP DURUM TAKİBİ ─────────────────────────────────────────
let waConnected = false;
let waPollingInterval = null;
let waDurumSon = null;

function baslangicOverlayGizli() {
  const overlay = document.getElementById('start-overlay');
  if (!overlay) return true;
  return overlay.style.display === 'none' || overlay.classList.contains('overlay-exit');
}

function waQrModalAc() {
  const m = document.getElementById('wa-qr-modal');
  if (m) m.classList.remove('hidden');
}

function waQrModalKapat() {
  const m = document.getElementById('wa-qr-modal');
  if (m) m.classList.add('hidden');
}

function waBadgeTikla() {
  if (waDurumSon === 'disabled') return showToast('Otomatik WhatsApp kapalı.', 'info');
  if (waDurumSon && waDurumSon !== 'connected') waQrModalAc();
  else switchTab('main');
}

async function whatsappDurumKontrol() {
  try {
    const res = await apiFetch(`${API_BASE}/api/whatsapp/status`);
    const data = await res.json();

    const stateInit = document.getElementById('wa-state-init');
    const stateQr = document.getElementById('wa-state-qr');
    const stateConnected = document.getElementById('wa-state-connected');
    const stateError = document.getElementById('wa-state-error');
    const badgeDot = document.getElementById('wa-badge-dot');
    const badgeText = document.getElementById('wa-badge-text');
    const baslatUyari = document.getElementById('wa-baslat-uyari');
    const btnLogout = document.getElementById('btn-wa-logout');

    // Hepsini gizle
    stateInit.classList.add('hidden');
    stateQr.classList.add('hidden');
    stateConnected.classList.add('hidden');
    stateError.classList.add('hidden');
    if (btnLogout) btnLogout.classList.add('hidden');

    switch (data.status) {
      case 'disabled':
        // Sunumda QR beklemeyiz. Siparişler yine kaydedilir.
        badgeDot.className = 'w-2.5 h-2.5 bg-gray-400 rounded-full';
        badgeText.textContent = 'WhatsApp kapalı';
        baslatUyari?.classList.remove('hidden');
        waConnected = false;
        break;
      case 'initializing':
        stateInit.classList.remove('hidden');
        badgeDot.className = 'w-2.5 h-2.5 bg-amber-400 rounded-full live-pulse';
        badgeText.textContent = 'WA Başlatılıyor';
        badgeText.className = 'text-amber-400 text-sm font-medium';
        baslatUyari?.classList.add('hidden');
        waConnected = false;
        break;

      case 'qr':
        stateQr.classList.remove('hidden');
        if (data.qr) {
          document.getElementById('wa-qr-img').src = data.qr;
          const qrModalImg = document.getElementById('wa-qr-img-modal');
          if (qrModalImg) qrModalImg.src = data.qr;
        }
        // Gün içinde (başlangıç overlay'i kapalıyken) QR oluşursa modalda göster
        if (baslangicOverlayGizli() && waDurumSon !== 'qr') waQrModalAc();
        badgeDot.className = 'w-2.5 h-2.5 bg-amber-400 rounded-full live-pulse';
        badgeText.textContent = 'QR Bekliyor';
        badgeText.className = 'text-amber-400 text-sm font-medium';
        baslatUyari?.classList.remove('hidden');
        waConnected = false;
        break;

      case 'connected':
        stateConnected.classList.remove('hidden');
        const infoText = data.info?.name
          ? `${data.info.name} (+90${data.info.number})`
          : `+90${data.info?.number || ''}`;
        document.getElementById('wa-connected-info').textContent = infoText;
        badgeDot.className = 'w-2.5 h-2.5 bg-wa-500 rounded-full';
        badgeText.textContent = `WA Bağlı`;
        badgeText.className = 'text-wa-500 text-sm font-medium';
        baslatUyari?.classList.add('hidden');
        if (btnLogout) btnLogout.classList.remove('hidden');
        waQrModalKapat();
        waConnected = true;
        break;

      case 'disconnected':
        stateError.classList.remove('hidden');
        const errDiscEl = document.getElementById('wa-error-text');
        if (errDiscEl) {
          if (data.error) {
            errDiscEl.textContent = data.error;
            errDiscEl.classList.remove('hidden');
          } else {
            errDiscEl.classList.add('hidden');
          }
        }
        badgeDot.className = 'w-2.5 h-2.5 bg-red-400 rounded-full live-pulse';
        badgeText.textContent = 'WA Yeniden Bağlanıyor';
        badgeText.className = 'text-red-400 text-sm font-medium';
        baslatUyari?.classList.remove('hidden');
        waConnected = false;
        break;

      case 'error':
        stateError.classList.remove('hidden');
        const errEl = document.getElementById('wa-error-text');
        if (errEl) {
          if (data.error) {
            errEl.textContent = data.error;
            errEl.classList.remove('hidden');
          } else {
            errEl.classList.add('hidden');
          }
        }
        badgeDot.className = 'w-2.5 h-2.5 bg-red-400 rounded-full';
        badgeText.textContent = 'WA Hata';
        badgeText.className = 'text-red-400 text-sm font-medium';
        baslatUyari?.classList.remove('hidden');
        waConnected = false;
        break;
    }
    waDurumSon = data.status;
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('WA durum kontrolü hatası:', err);
  }
}

async function whatsappOturumuKapat() {
  if (!confirm('WhatsApp bağlantısını kesmek ve oturumu kapatmak istediğinize emin misiniz?')) return;
  showToast('Bağlantı kesiliyor...', 'info');
  try {
    const res = await apiFetch(`${API_BASE}/api/whatsapp/logout`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('WhatsApp bağlantısı kesildi ve oturum temizlendi!', 'success');
      whatsappDurumKontrol();
    } else {
      showToast(data.error || 'Bağlantı kesilemedi!', 'error');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Bağlantı kesme hatası oluştu!', 'error');
  }
}

async function whatsappYenidenBaglan() {
  showToast('WhatsApp yeniden bağlanıyor...', 'info');
  try {
    await apiFetch(`${API_BASE}/api/whatsapp/reconnect`, { method: 'POST' });
    setTimeout(whatsappDurumKontrol, 2000);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Yeniden bağlanma hatası!', 'error');
  }
}

// WhatsApp durumunu her 3 saniyede kontrol et
function startWaPolling() {
  whatsappDurumKontrol();
  if (waPollingInterval) clearInterval(waPollingInterval);
  waPollingInterval = setInterval(whatsappDurumKontrol, 3000);
}

