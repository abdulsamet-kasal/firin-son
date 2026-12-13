// ─────────────────────────────────────────────────────────────────────
// Çıkanlar ve stok takibi
// Fırından çıkanlar listesi + arama; stok kartları, giriş/çıkış/fire hareketleri, malzeme ekle/düzenle/sil.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── FIRINDAN ÇIKANLAR + ARAMA ──────────────────────────────────────
let cikanlarTimeout = null;

async function cikanlariYukle() {
  const el = document.getElementById('cikanlar-list');
  if (!el) return;
  const countEl = document.getElementById('cikanlar-count');
  const tarih = (document.getElementById('cikanlar-tarih')?.value) || localDateStr();
  const q = (document.getElementById('cikanlar-arama')?.value || '').trim();
  try {
    const res = await apiFetch(`${API_BASE}/api/siparisler/tamamlanan?tarih=${tarih}&q=${encodeURIComponent(q)}`);
    const liste = await res.json();
    if (countEl) countEl.textContent = Array.isArray(liste) ? liste.length : 0;
    if (!Array.isArray(liste) || liste.length === 0) {
      el.innerHTML = `<p class="text-dark-500 text-center py-6">${q ? 'Bu isim/telefonla sonuç bulunamadı.' : 'Bugün henüz sipariş çıkmadı.'}</p>`;
      return;
    }
    el.innerHTML = liste.map((s) => {
      const saat = new Date(s.cikis_zamani).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      const odendi = s.odeme_durumu === 'Ödendi';
      return `
        <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-3 hover:bg-dark-800/70 transition-colors">
          <div class="flex items-center gap-3 min-w-0">
            <span class="text-xl">${getUrunEmoji(s.urun_turu)}</span>
            <div class="min-w-0">
              <div class="font-semibold text-gray-200 text-sm truncate">${escapeHtml(s.musteri_adi)}</div>
              <div class="text-dark-500 text-xs truncate">${escapeHtml(s.urun_turu)} • ${escapeHtml(formatTelefon(s.telefon))} • ${saat}</div>
            </div>
          </div>
          <div class="flex items-center gap-3 flex-shrink-0">
            <span><span class="text-fire-400 font-bold">${s.adet || 0}</span> <span class="text-dark-500 text-xs">adet</span></span>
            <span class="text-emerald-400 font-bold text-sm">${fmtPara(siparisTutar(s))}</span>
            ${odemeButonu(s)}
          </div>
        </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Çıkanlar yüklenemedi:', err);
  }
}

// ─── STOK TAKİP ─────────────────────────────────────────────────────
let stokListe = [];
let receteHaritasi = {};

async function stokYukle() {
  try {
    const res = await apiFetch(`${API_BASE}/api/stok`);
    const liste = await res.json();
    stokListe = Array.isArray(liste) ? liste : [];
    stokCiz();
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Stok yüklenemedi:', err);
  }
}

function stokCiz() {
  const el = document.getElementById('stok-list');
  if (!el) return;
  if (stokListe.length === 0) {
    el.innerHTML = '<p class="text-dark-500 text-center py-8 col-span-full">Henüz malzeme yok. Yukarıdan ekleyin (un, maya, kıyma...).</p>';
    return;
  }
  el.innerHTML = stokListe.map((s) => {
    const dusuk = s.dusuk;
    const maliyet = Number(s.birim_maliyet) || 0;
    const stokDeger = (Number(s.miktar) || 0) * maliyet;
    const altSatir = [];
    if (maliyet > 0) altSatir.push(`Alış: ${fmtPara(maliyet)}/${escapeHtml(s.birim)}`);
    if (s.tedarikci) altSatir.push(`🏭 ${escapeHtml(s.tedarikci)}`);
    if (maliyet > 0) altSatir.push(`Stok değeri: ${fmtPara(stokDeger)}`);
    return `
      <div class="bg-dark-900/80 rounded-2xl border ${dusuk ? 'border-red-500/40' : 'border-dark-700/40'} p-5">
        <div class="flex items-start justify-between mb-3">
          <div class="min-w-0">
            <div class="font-bold text-gray-100 text-lg flex items-center gap-2 flex-wrap">${escapeHtml(s.ad)}
              ${dusuk ? '<span class="text-[10px] bg-red-600/20 text-red-400 px-2 py-0.5 rounded-full font-bold">KRİTİK</span>' : ''}
            </div>
            <div class="text-dark-500 text-xs">Kritik: ${fmtMiktar(s.kritik)} ${escapeHtml(s.birim)}</div>
            ${altSatir.length ? `<div class="text-dark-500 text-xs mt-0.5">${altSatir.join(' • ')}</div>` : ''}
          </div>
          <div class="text-right flex-shrink-0">
            <div class="text-2xl font-black ${dusuk ? 'text-red-400' : 'text-sky-400'}">${fmtMiktar(s.miktar)}</div>
            <div class="text-dark-500 text-xs">${escapeHtml(s.birim)}</div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="stokHareketModal(${s.id}, 'giris')" class="btn-press flex-1 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 font-bold rounded-lg text-sm">+ Alış</button>
          <button onclick="stokHareketModal(${s.id}, 'cikis')" class="btn-press flex-1 py-2 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-400 font-bold rounded-lg text-sm">− Çıkış</button>
          <button onclick="stokHareketModal(${s.id}, 'fire')" class="btn-press w-9 h-9 bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/30 text-orange-400 rounded-lg" title="Fire / zayi">🔥</button>
          <button onclick="stokDuzenleModal(${s.id})" class="btn-press w-9 h-9 bg-dark-700 hover:bg-dark-600 text-gray-300 rounded-lg" title="Düzenle">✏️</button>
          <button onclick="stokSil(${s.id})" class="btn-press w-9 h-9 bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-400 rounded-lg" title="Sil">🗑</button>
        </div>
      </div>`;
  }).join('');
}

async function stokEkle() {
  const ad = document.getElementById('stok-yeni-ad').value.trim();
  const birim = document.getElementById('stok-yeni-birim').value.trim() || 'kg';
  const miktar = document.getElementById('stok-yeni-miktar').value;
  const kritik = document.getElementById('stok-yeni-kritik').value;
  const birim_maliyet = document.getElementById('stok-yeni-maliyet').value;
  const tedarikci = document.getElementById('stok-yeni-tedarikci').value.trim();
  if (!ad) { showToast('Malzeme adını giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/stok`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ad, birim, miktar, kritik, birim_maliyet, tedarikci })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Malzeme eklendi. ✅', 'success');
      ['stok-yeni-ad', 'stok-yeni-miktar', 'stok-yeni-kritik', 'stok-yeni-maliyet', 'stok-yeni-tedarikci']
        .forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
      await stokYukle();
      hareketleriYukle();
      receteleriYukle();
    } else showToast(data.error || 'Eklenemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

function stokHareketModal(id, tip) {
  const s = stokListe.find((x) => x.id === id);
  if (!s) return;
  const basliklar = { giris: '➕ Malzeme Alışı (Stok Girişi)', cikis: '➖ Stok Çıkışı', fire: '🔥 Fire / Zayi' };
  document.getElementById('stok-hareket-id').value = id;
  document.getElementById('stok-hareket-tip').value = tip;
  document.getElementById('stok-hareket-baslik').textContent = basliklar[tip] || 'Stok Hareketi';
  document.getElementById('stok-hareket-aciklama').textContent = `${s.ad} — mevcut: ${fmtMiktar(s.miktar)} ${s.birim}`;
  document.getElementById('stok-hareket-miktar').value = '';
  document.getElementById('stok-hareket-not').value = '';
  const tutarEl = document.getElementById('stok-hareket-tutar');
  if (tutarEl) tutarEl.value = '';
  document.getElementById('stok-hareket-tutar-kutu').classList.toggle('hidden', tip !== 'giris');
  const m = document.getElementById('stok-hareket-modal');
  m.classList.remove('hidden'); m.classList.add('flex');
  setTimeout(() => document.getElementById('stok-hareket-miktar').focus(), 60);
}

function stokHareketKapat() {
  const m = document.getElementById('stok-hareket-modal');
  m.classList.add('hidden'); m.classList.remove('flex');
}

async function stokHareketKaydet() {
  const id = document.getElementById('stok-hareket-id').value;
  const tip = document.getElementById('stok-hareket-tip').value;
  const miktar = parseFloat(document.getElementById('stok-hareket-miktar').value);
  const aciklama = document.getElementById('stok-hareket-not').value.trim();
  const tutarEl = document.getElementById('stok-hareket-tutar');
  const tutarKutu = document.getElementById('stok-hareket-tutar-kutu');
  const tutar = (tutarEl && tutarKutu && !tutarKutu.classList.contains('hidden')) ? parseFloat(tutarEl.value) : undefined;
  if (!Number.isFinite(miktar) || miktar <= 0) { showToast('Geçerli bir miktar giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/stok/${id}/hareket`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tip, miktar, aciklama, tutar: Number.isFinite(tutar) ? tutar : undefined })
    });
    const data = await res.json();
    if (data.success) {
      stokHareketKapat();
      showToast(data.gider ? `Stok güncellendi, kasaya ${fmtPara(data.gider)} gider eklendi. ✅` : 'Stok güncellendi. ✅', 'success');
      await stokYukle();
      hareketleriYukle();
    } else showToast(data.error || 'Güncellenemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

function stokDuzenleModal(id) {
  const s = stokListe.find((x) => x.id === id);
  if (!s) return;
  document.getElementById('stok-duzenle-id').value = id;
  document.getElementById('stok-duzenle-ad').value = s.ad;
  document.getElementById('stok-duzenle-birim').value = s.birim;
  document.getElementById('stok-duzenle-kritik').value = s.kritik;
  const mal = document.getElementById('stok-duzenle-maliyet');
  if (mal) mal.value = s.birim_maliyet || '';
  const ted = document.getElementById('stok-duzenle-tedarikci');
  if (ted) ted.value = s.tedarikci || '';
  const m = document.getElementById('stok-duzenle-modal');
  m.classList.remove('hidden'); m.classList.add('flex');
}

function stokDuzenleKapat() {
  const m = document.getElementById('stok-duzenle-modal');
  m.classList.add('hidden'); m.classList.remove('flex');
}

async function stokDuzenleKaydet() {
  const id = document.getElementById('stok-duzenle-id').value;
  const ad = document.getElementById('stok-duzenle-ad').value.trim();
  const birim = document.getElementById('stok-duzenle-birim').value.trim() || 'kg';
  const kritik = document.getElementById('stok-duzenle-kritik').value;
  const birim_maliyet = document.getElementById('stok-duzenle-maliyet') ? document.getElementById('stok-duzenle-maliyet').value : 0;
  const tedarikci = document.getElementById('stok-duzenle-tedarikci') ? document.getElementById('stok-duzenle-tedarikci').value.trim() : '';
  if (!ad) { showToast('Malzeme adını giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/stok/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ad, birim, kritik, birim_maliyet, tedarikci })
    });
    const data = await res.json();
    if (data.success) {
      stokDuzenleKapat();
      showToast('Malzeme güncellendi. ✅', 'success');
      await stokYukle();
      hareketleriYukle();
      receteleriYukle();
    } else showToast(data.error || 'Güncellenemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function stokSil(id) {
  const s = stokListe.find((x) => x.id === id);
  if (!confirm(`"${s ? s.ad : 'Bu malzeme'}" silinsin mi? Reçetelerden de kaldırılır.`)) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/stok/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Malzeme silindi.', 'info');
      await stokYukle();
      hareketleriYukle();
      receteleriYukle();
    } else showToast(data.error || 'Silinemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function hareketleriYukle() {
  const el = document.getElementById('stok-hareket-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/stok/hareketler?limit=60`);
    const liste = await res.json();
    if (!Array.isArray(liste) || liste.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-center py-4 text-sm">Henüz hareket yok.</p>';
      return;
    }
    el.innerHTML = liste.map((h) => {
      const giris = h.tip === 'giris';
      const zaman = new Date(h.zaman).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      return `
        <div class="flex items-center justify-between bg-dark-800/40 rounded-lg px-3 py-2 text-sm">
          <div class="min-w-0">
            <span class="font-semibold text-gray-200">${escapeHtml(h.stok_ad || 'Silinmiş malzeme')}</span>
            ${h.aciklama ? `<span class="text-dark-500 text-xs ml-1">• ${escapeHtml(h.aciklama)}</span>` : ''}
          </div>
          <div class="text-right flex-shrink-0 ml-2">
            <span class="${giris ? 'text-emerald-400' : 'text-amber-400'} font-bold">${giris ? '+' : '−'}${fmtMiktar(h.miktar)} ${escapeHtml(h.birim || '')}</span>
            <span class="text-dark-600 text-[11px] block">${zaman}</span>
          </div>
        </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Hareketler yüklenemedi:', err);
  }
}

