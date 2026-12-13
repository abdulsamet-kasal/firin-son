// ─────────────────────────────────────────────────────────────────────
// Ayarlar ve ürün listesi
// İşletme adı, ürün (ikon+ad+fiyat) listesi, sahip telefonu, stok/oto-cevap anahtarları; ayar modalı ve kaydetme.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── AYARLAR (birim fiyat & ürünler) ────────────────────────────────
let AYARLAR = {};

async function ayarlariYukle() {
  try {
    const res = await apiFetch(`${API_BASE}/api/ayarlar`);
    const data = await res.json();
    AYARLAR = data || {};
    if (typeof data.birim_fiyat === 'number') BIRIM_FIYAT = data.birim_fiyat;
    if (Array.isArray(data.urunler) && data.urunler.length > 0) URUNLER = data.urunler;
    urunHaritasiniKur();
    uygulaRol();
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Ayarlar yüklenemedi:', err);
  }
}

// Ürün emoji + fiyat haritalarını kur
function urunHaritasiniKur() {
  urunEmoji = {};
  urunFiyatMap = {};
  URUNLER.forEach((u) => {
    urunEmoji[u.ad] = u.ikon || '📦';
    urunFiyatMap[u.ad] = (typeof u.fiyat === 'number' && u.fiyat >= 0) ? u.fiyat : BIRIM_FIYAT;
  });
  seciliUrunFiyatiniGuncelle();
}

// Bir ürünün güncel birim fiyatı
function urunBirimFiyat(ad) {
  return typeof urunFiyatMap[ad] === 'number' ? urunFiyatMap[ad] : BIRIM_FIYAT;
}

// Formda seçili ürünün fiyatını göster
function seciliUrunFiyatiniGuncelle() {
  const el = document.getElementById('form-birim-fiyat');
  if (!el) return;
  const sec = document.getElementById('urun-turu');
  const ad = sec ? sec.value : '';
  el.textContent = (ad && urunFiyatMap[ad] !== undefined) ? `${urunBirimFiyat(ad)} ₺` : '— ₺';
}

function urunSecenekleriniDoldur() {
  const select = document.getElementById('urun-turu');
  if (!select) return;
  const mevcut = select.value;
  select.innerHTML = '';
  const ilk = document.createElement('option');
  ilk.value = '';
  ilk.disabled = true;
  ilk.selected = true;
  ilk.textContent = 'Ürün seçiniz...';
  select.appendChild(ilk);
  URUNLER.forEach((u) => {
    const opt = document.createElement('option');
    opt.value = u.ad;
    opt.textContent = `${u.ikon || '📦'} ${u.ad}`;
    select.appendChild(opt);
  });
  if (URUNLER.some((u) => u.ad === mevcut)) select.value = mevcut;
  seciliUrunFiyatiniGuncelle();
}

function ayarModalAc() {
  const liste = document.getElementById('ayar-urunler-list');
  liste.innerHTML = '';
  URUNLER.forEach((u) => ayarUrunSatiriEkle(u.ikon, u.ad, u.fiyat));
  // İşletme & bildirim alanları
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  set('ayar-isletme-adi', AYARLAR.isletme_adi || 'Fırın');
  set('ayar-sahip-telefon', AYARLAR.sahip_telefon || '');
  set('ayar-hazirlik-dk', AYARLAR.hazirlik_dk || 15);
  set('ayar-mesaj-sablonu', AYARLAR.mesaj_sablonu || '');
  const kritik = document.getElementById('ayar-kritik-uyari');
  if (kritik) kritik.checked = AYARLAR.kritik_uyari !== false;
  const stokChk = document.getElementById('ayar-stok-aktif');
  if (stokChk) stokChk.checked = AYARLAR.stok_aktif !== false;
  const oto = document.getElementById('ayar-oto-cevap');
  if (oto) oto.checked = AYARLAR.oto_cevap !== false;

  const modal = document.getElementById('settings-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (ROL === 'admin') { kullanicilariYukle(); yedekleriYukle(); loglariYukle(); }
}

function ayarModalKapat() {
  const modal = document.getElementById('settings-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function ayarUrunSatiriEkle(ikon = '', ad = '', fiyat = BIRIM_FIYAT) {
  const liste = document.getElementById('ayar-urunler-list');
  const row = document.createElement('div');
  row.className = 'flex items-center gap-2';

  const ikonInp = document.createElement('input');
  ikonInp.type = 'text';
  ikonInp.className = 'ayar-ikon w-14 px-2 py-2.5 bg-dark-800 border border-dark-600/50 rounded-lg text-center text-lg';
  ikonInp.maxLength = 4;
  ikonInp.value = ikon || '';
  ikonInp.placeholder = '📦';

  const adInp = document.createElement('input');
  adInp.type = 'text';
  adInp.className = 'ayar-ad flex-1 min-w-0 px-3 py-2.5 bg-dark-800 border border-dark-600/50 rounded-lg text-gray-100';
  adInp.maxLength = 40;
  adInp.value = ad || '';
  adInp.placeholder = 'Ürün adı';

  const fiyatWrap = document.createElement('div');
  fiyatWrap.className = 'relative flex-shrink-0';
  const fiyatInp = document.createElement('input');
  fiyatInp.type = 'number';
  fiyatInp.className = 'ayar-fiyat w-24 px-2 py-2.5 pr-7 bg-dark-800 border border-dark-600/50 rounded-lg text-gray-100 text-right';
  fiyatInp.min = '0';
  fiyatInp.step = '0.5';
  fiyatInp.value = (typeof fiyat === 'number' && fiyat >= 0) ? fiyat : BIRIM_FIYAT;
  const birim = document.createElement('span');
  birim.className = 'absolute right-2 top-1/2 -translate-y-1/2 text-dark-500 text-sm pointer-events-none';
  birim.textContent = '₺';
  fiyatWrap.appendChild(fiyatInp);
  fiyatWrap.appendChild(birim);

  const sil = document.createElement('button');
  sil.type = 'button';
  sil.className = 'btn-press w-10 h-10 flex-shrink-0 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-400';
  sil.textContent = '✕';
  sil.addEventListener('click', () => row.remove());

  row.appendChild(ikonInp);
  row.appendChild(adInp);
  row.appendChild(fiyatWrap);
  row.appendChild(sil);
  liste.appendChild(row);
}

async function ayarlariKaydet() {
  const satirlar = Array.from(document.querySelectorAll('#ayar-urunler-list > div'));
  const urunler = [];
  satirlar.forEach((r) => {
    const ad = r.querySelector('.ayar-ad').value.trim();
    if (!ad) return;
    const f = parseFloat(r.querySelector('.ayar-fiyat').value);
    urunler.push({
      ikon: r.querySelector('.ayar-ikon').value.trim() || '📦',
      ad,
      fiyat: Number.isFinite(f) && f >= 0 ? f : BIRIM_FIYAT
    });
  });

  if (urunler.length === 0) {
    showToast('En az bir ürün eklemelisiniz!', 'warning');
    return;
  }

  try {
    const res = await apiFetch(`${API_BASE}/api/ayarlar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        urunler,
        isletme_adi: document.getElementById('ayar-isletme-adi').value.trim(),
        sahip_telefon: document.getElementById('ayar-sahip-telefon').value.trim(),
        hazirlik_dk: parseInt(document.getElementById('ayar-hazirlik-dk').value, 10) || 15,
        kritik_uyari: document.getElementById('ayar-kritik-uyari').checked,
        stok_aktif: document.getElementById('ayar-stok-aktif').checked,
        oto_cevap: document.getElementById('ayar-oto-cevap').checked,
        mesaj_sablonu: document.getElementById('ayar-mesaj-sablonu').value
      })
    });
    const data = await res.json();
    if (data.success) {
      AYARLAR = data;
      BIRIM_FIYAT = data.birim_fiyat;
      URUNLER = data.urunler;
      urunHaritasiniKur();
      urunSecenekleriniDoldur();
      uygulaRol();
      ayarModalKapat();
      showToast('Ayarlar kaydedildi. ✅', 'success');
      aktifSiparisleriYukle();
      if (raporVerisi) raporYukle(raporModu);
    } else {
      showToast(data.error || 'Ayarlar kaydedilemedi!', 'error');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

