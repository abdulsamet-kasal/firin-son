// ─────────────────────────────────────────────────────────────────────
// Kimlik doğrulama arayüzü
// apiFetch (401 yakalama), giriş ekranı göster/gizle, authKontrol ve rol bazlı bölüm görünürlüğü (uygulaRol).
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── API SARMALAYICI (401 → giriş ekranı) ───────────────────────────
async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (res.status === 401) {
    girisEkraniGoster();
    throw new Error('UNAUTHORIZED');
  }
  return res;
}

// ─── KİMLİK DOĞRULAMA ARAYÜZÜ ───────────────────────────────────────
function girisEkraniGoster() {
  const el = document.getElementById('login-overlay');
  if (el) el.classList.remove('hidden');
}

function girisEkraniGizle() {
  const el = document.getElementById('login-overlay');
  if (el) el.classList.add('hidden');
}

// Aktif kullanıcının rolü (personel ise finans/ayar bölümleri gizlenir)
let ROL = 'admin';

// Stok takibi açık mı? (ayarlardan kapatılabilir; varsayılan: açık)
function stokAktifMi() {
  return AYARLAR.stok_aktif !== false;
}

// Rol + stok ayarına göre sekmeleri/bölümleri göster-gizle
function uygulaRol() {
  const adminMi = ROL === 'admin';
  ['tab-kasa', 'tab-karlilik'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden', !adminMi);
  });
  ['ayar-kullanicilar-kutu', 'ayar-yedek-kutu', 'ayar-log-kutu'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden', !adminMi);
  });

  // Stok takibi durumu: içerik mi, "kapalı" bilgisi mi görünsün
  const stokVar = stokAktifMi();
  const goster = (id, kosul) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !kosul); };
  goster('stok-icerik', stokVar);
  goster('stok-kapali', !stokVar);
  goster('btn-stok-kapat', stokVar && adminMi);
  goster('btn-stok-ac', !stokVar && adminMi);
  goster('btn-stok-csv', stokVar);
  goster('kar-uyari-stok-kapali', !stokVar);
  const altBaslik = document.getElementById('stok-alt-baslik');
  if (altBaslik) altBaslik.textContent = stokVar
    ? 'Malzemeler, reçeteler ve kritik seviye uyarıları'
    : 'Stok takibi kapalı — istediğin zaman açabilirsin';

  const aktif = document.querySelector('main > div:not(.hidden)');
  if (!adminMi && aktif && ['panel-kasa', 'panel-karlilik'].includes(aktif.id)) switchTab('main');
}

async function girisYap() {
  const kullaniciEl = document.getElementById('login-kullanici');
  const input = document.getElementById('login-sifre');
  const hata = document.getElementById('login-hata');
  if (hata) hata.classList.add('hidden');
  const govde = { sifre: input ? input.value : '' };
  if (kullaniciEl && !kullaniciEl.classList.contains('hidden')) govde.kullanici = kullaniciEl.value.trim();
  try {
    const res = await fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(govde)
    });
    const data = await res.json();
    if (data.success) {
      ROL = data.rol || 'admin';
      uygulaRol();
      girisEkraniGizle();
      if (input) input.value = '';
      if (kullaniciEl) kullaniciEl.value = '';
      await baslangicAkisi();
    } else {
      if (hata) { hata.textContent = data.error || 'Giriş başarısız.'; hata.classList.remove('hidden'); }
    }
  } catch (err) {
    if (hata) { hata.textContent = 'Sunucu bağlantı hatası.'; hata.classList.remove('hidden'); }
  }
}

async function authKontrol() {
  try {
    const res = await fetch(`${API_BASE}/api/auth-durum`);
    const data = await res.json();
    ROL = data.rol || 'admin';
    const kullaniciEl = document.getElementById('login-kullanici');
    if (kullaniciEl) kullaniciEl.classList.toggle('hidden', !data.kullaniciGerekli);
    const aciklama = document.getElementById('login-aciklama');
    if (aciklama) aciklama.textContent = data.kullaniciGerekli
      ? 'Kullanıcı adı ve şifrenizle giriş yapın.'
      : 'Bu sistem şifre ile korunuyor.';
    if (data.authRequired && !data.authorized) {
      girisEkraniGoster();
      return false;
    }
    girisEkraniGizle();
    uygulaRol();
    return true;
  } catch (err) {
    return true; // sunucu yoksa normal akış devam etsin
  }
}

