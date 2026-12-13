// ─────────────────────────────────────────────────────────────────────
// Gün oturumu, bildirim çekirdeği ve sekmeler
// Günü başlat/durdur, otomatik yenileme, toast, kısa bip sesi, saat ve sekme değiştirme (switchTab).
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── GÜN OTURUMU ────────────────────────────────────────────────────
function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function gunuBaslat(sessiz = false) {
  sessionAktif = true;
  gunAktif = true;
  localStorage.setItem('emanet_gun', localDateStr());

  const overlay = document.getElementById('start-overlay');
  overlay.classList.remove('overlay-enter');
  overlay.classList.add('overlay-exit');
  setTimeout(() => { overlay.style.display = 'none'; }, 300);

  document.getElementById('btn-gun-durdur').classList.remove('hidden');
  document.getElementById('btn-gun-durdur').classList.add('flex');
  document.getElementById('session-indicator').classList.remove('hidden');
  document.getElementById('session-indicator').classList.add('flex');

  const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('session-start-time').textContent = saat + "'den beri";

  // Ses uyarısı için AudioContext'i kullanıcı etkileşimiyle hazırla
  try {
    if (!audioCtx && window.AudioContext) audioCtx = new AudioContext();
  } catch (e) {}

  if (!sessiz) {
    if (waConnected) {
      showToast('Günaydın! Sistem ve WhatsApp aktif. Hayırlı işler! ☀️', 'success');
    } else {
      showToast('Sistem başlatıldı. WhatsApp bağlanınca mesajlar otomatik gidecek.', 'warning');
    }
  }
  if (!waConnected && waDurumSon === 'qr') waQrModalAc();

  aktifSiparisleriYukle();
  gunlukIstatistikleriGuncelle();
  otomatikYenilemeyiBaslat();
}

async function gunuDurdur() {
  try {
    const res = await apiFetch(`${API_BASE}/api/siparisler/aktif`);
    const aktifler = await res.json();
    if (aktifler.length > 0) {
      if (!confirm(`Dikkat! Hâlâ fırında ${aktifler.length} aktif sipariş var.\n\nYine de günü kapatmak istiyor musunuz?`)) return;
    }
  } catch (e) {
    if (e.message === 'UNAUTHORIZED') return;
  }

  if (!confirm('Günü kapatmak ve gün sonu PDF raporunu indirmek istediğinize emin misiniz?')) return;

  showToast('Gün sonu raporu hazırlanıyor... 📄', 'info');
  await pdfIndir(true);

  sessionAktif = false;
  gunAktif = false;
  localStorage.removeItem('emanet_gun');
  otomatikYenilemeyiDurdur();

  const overlay = document.getElementById('start-overlay');
  overlay.style.display = 'flex';
  overlay.classList.remove('overlay-exit');
  overlay.classList.add('overlay-enter');

  document.getElementById('btn-gun-durdur').classList.add('hidden');
  document.getElementById('btn-gun-durdur').classList.remove('flex');
  document.getElementById('session-indicator').classList.add('hidden');
  document.getElementById('session-indicator').classList.remove('flex');

  showToast('Gün kapatıldı. Hayırlı akşamlar! 🌙', 'success');
}

function oturumGeriYukle() {
  if (localStorage.getItem('emanet_gun') === localDateStr()) {
    gunuBaslat(true);
  }
}

// ─── OTOMATİK YENİLEME ─────────────────────────────────────────────
function otomatikYenilemeyiBaslat() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (!gunAktif) return;
    aktifSiparisleriYukle();
    gunlukIstatistikleriGuncelle();
  }, 30000);
}

function otomatikYenilemeyiDurdur() {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
}

// ─── TOAST ──────────────────────────────────────────────────────────
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  const colors = {
    success: 'bg-emerald-600/90 border-emerald-500/50',
    error: 'bg-red-600/90 border-red-500/50',
    info: 'bg-sky-600/90 border-sky-500/50',
    warning: 'bg-amber-600/90 border-amber-500/50'
  };
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  toast.className = `toast-enter flex items-center gap-3 px-5 py-3.5 rounded-xl border backdrop-blur-sm shadow-2xl ${colors[type]} text-white font-medium min-w-[280px]`;
  toast.innerHTML = `<span class="text-lg">${icons[type]}</span><span class="flex-1"></span>`;
  // Kullanıcı verisini HTML olarak değil, metin olarak yaz (XSS koruması)
  toast.querySelector('span.flex-1').textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100px)';
    toast.style.transition = 'all 0.3s ease-in';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ─── SES UYARISI ────────────────────────────────────────────────────
function kisaBip() {
  try {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (e) {}
}

// ─── SAAT ────────────────────────────────────────────────────────────
function updateClock() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(updateClock, 1000);
updateClock();

// ─── TAB SİSTEMİ ────────────────────────────────────────────────────
function switchTab(tab) {
  ['main', 'report', 'stok', 'kasa', 'karlilik'].forEach(t => {
    const panel = document.getElementById(`panel-${t}`);
    const btn = document.getElementById(`tab-${t}`);
    if (!panel || !btn) return;
    if (t === tab) {
      panel.classList.remove('hidden');
      btn.classList.add('tab-active', 'bg-dark-800', 'text-fire-400');
      btn.classList.remove('text-dark-400');
    } else {
      panel.classList.add('hidden');
      btn.classList.remove('tab-active', 'bg-dark-800', 'text-fire-400');
      btn.classList.add('text-dark-400');
    }
  });
  if (tab === 'report') raporYukle(raporModu);
  if (tab === 'stok' && stokAktifMi()) { stokYukle(); hareketleriYukle(); receteleriYukle(); }
  if (tab === 'kasa') kasaYukle();
  if (tab === 'karlilik') karlilikYukle();
}

