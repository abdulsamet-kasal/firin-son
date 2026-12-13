// ─────────────────────────────────────────────────────────────────────
// Sipariş listeleri ve tamamlama
// Aktif siparişleri çiz, adet/tutar güncelle, fırından çıktı (otomatik WhatsApp + fallback), ödeme ve iptal.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── AKTİF SİPARİŞLERİ LİSTELEME ──────────────────────────────────
async function aktifSiparisleriYukle() {
  try {
    const res = await apiFetch(`${API_BASE}/api/siparisler/aktif`);
    const siparisler = await res.json();

    const grid = document.getElementById('siparisler-grid');
    const emptyState = document.getElementById('empty-state');

    // Kullanıcının yazdığı adetleri kaydet (yeniden çizimde silinmesin)
    const adetler = {};
    document.querySelectorAll('#siparisler-grid input[id^="adet-"]').forEach((inp) => {
      if (inp.value !== '') adetler[inp.id] = inp.value;
    });

    document.getElementById('active-count').textContent = siparisler.length;
    document.getElementById('stat-bekleyen').textContent = siparisler.length;

    // Yeni sipariş geldiyse sesli + masaüstü uyar
    if (oncekiAktifSayi !== null && siparisler.length > oncekiAktifSayi) {
      kisaBip();
      maasustuBildirim('🔥 Yeni sipariş girdi', `Fırında ${siparisler.length} sipariş bekliyor.`);
    }
    oncekiAktifSayi = siparisler.length;

    if (siparisler.length === 0) {
      grid.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    // Kullanıcı adet yazarken listeyi yeniden çizme (focus/yazı kaybolmasın)
    const aktifEl = document.activeElement;
    if (aktifEl && /^adet-/.test(aktifEl.id || '')) return;

    aktifUrunMap = {};
    grid.innerHTML = siparisler.map((s, i) => {
      aktifUrunMap[s.id] = s.urun_turu;
      const girisZaman = new Date(s.giris_zamani).toLocaleTimeString('tr-TR', { hour:'2-digit', minute:'2-digit' });
      const farkDk = Math.max(0, Math.floor((new Date() - new Date(s.giris_zamani)) / 60000));
      const sure = farkDk < 1 ? 'Az önce' : `${farkDk} dk`;
      const sureRenk = farkDk >= 15 ? 'text-red-400 font-bold' : (farkDk >= 10 ? 'text-amber-400 font-semibold' : 'text-fire-400/70 font-medium');
      const odendi = (s.odeme_durumu === 'Ödendi');
      return `
        <div class="slide-in bg-dark-900/80 backdrop-blur-sm rounded-2xl border ${odendi ? 'border-emerald-500/30' : 'border-dark-700/40'} overflow-hidden hover:border-fire-500/30 transition-all duration-300"
             style="animation-delay:${i*0.05}s" id="card-${s.id}">
          <div class="p-5">
            <div class="flex items-start justify-between mb-3">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 bg-fire-500/10 rounded-xl flex items-center justify-center text-2xl fire-pulse">${getUrunEmoji(s.urun_turu)}</div>
                <div>
                  <h3 class="font-bold text-gray-100 text-lg leading-tight">${escapeHtml(s.musteri_adi)}</h3>
                  <p class="text-fire-400 font-semibold text-sm">${escapeHtml(s.urun_turu)}</p>
                </div>
              </div>
              <div class="flex flex-col items-end gap-2">
                <button onclick="siparisIptal(${s.id})" class="text-dark-500 hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-red-500/10" title="Sil">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
                ${odemeButonu(s)}
              </div>
            </div>
            <div class="flex items-center gap-4 text-sm text-dark-400">
              <span class="flex items-center gap-1.5">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                ${girisZaman}
              </span>
              <span class="${sureRenk}">${sure}</span>
              <span class="flex items-center gap-1.5">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
                ${escapeHtml(formatTelefon(s.telefon))}
              </span>
            </div>
          </div>
          <div class="border-t border-dark-700/30 p-4 bg-dark-800/30">
            <div class="flex items-center gap-3">
              <div class="flex-shrink-0">
                <label class="text-xs text-dark-400 font-semibold mb-1 block">Adet</label>
                <input type="number" id="adet-${s.id}" min="1" max="999" placeholder="?"
                  oninput="fiyatGuncelle(${s.id})"
                  class="w-20 h-12 px-3 bg-dark-700 border border-dark-600/50 rounded-xl text-center text-xl font-bold text-gray-100
                         focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all" />
              </div>
              <div class="flex-shrink-0 text-center min-w-[70px]">
                <label class="text-xs text-dark-400 font-semibold mb-1 block">Tutar</label>
                <div id="fiyat-${s.id}" class="h-12 flex items-center justify-center text-lg font-black text-fire-400">— ₺</div>
              </div>
              <button onclick="siparisiTamamla(${s.id}, '${escapeJs(s.musteri_adi)}', '${s.telefon}', '${escapeJs(s.urun_turu)}')"
                class="btn-press flex-1 h-12 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600
                       text-white font-bold text-sm rounded-xl shadow-lg shadow-emerald-600/20
                       transition-all duration-200 flex items-center justify-center gap-2">
                <span class="text-lg">✅</span> FIRINDAN ÇIKTI
              </button>
            </div>
          </div>
        </div>`;
    }).join('');

    // Yazılan adetleri geri yükle
    Object.entries(adetler).forEach(([inpId, val]) => {
      const inp = document.getElementById(inpId);
      if (inp) {
        inp.value = val;
        const id = inpId.replace('adet-', '');
        fiyatGuncelle(Number(id));
      }
    });
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Siparişler yüklenemedi!', 'error');
  }
}

// ─── FİYAT GÜNCELLE ─────────────────────────────────────────────────
// Buradaki fiyat önizlemedir. Kalıcı birim fiyatı sunucu tamamlama anında belirler.
function fiyatGuncelle(id) {
  const adetInput = document.getElementById(`adet-${id}`);
  const fiyatDiv = document.getElementById(`fiyat-${id}`);
  if (!fiyatDiv) return;
  const adet = parseInt(adetInput?.value);
  const birim = urunBirimFiyat(aktifUrunMap[id]);
  fiyatDiv.textContent = (adet && adet > 0) ? `${adet * birim} ₺` : '— ₺';
}

// ─── SİPARİŞİ TAMAMLA + OTOMATİK WHATSAPP ──────────────────────────
async function siparisiTamamla(id, musteriAdi, telefon, urunTuru) {
  const adetInput = document.getElementById(`adet-${id}`);
  const adet = parseInt(adetInput?.value);

  if (!adet || adet < 1) {
    showToast('Lütfen adet giriniz!', 'warning');
    adetInput?.focus();
    adetInput?.classList.add('ring-2', 'ring-red-500');
    setTimeout(() => adetInput?.classList.remove('ring-2', 'ring-red-500'), 2000);
    return;
  }

  try {
    // 1) Siparişi veritabanında tamamla
    const res = await apiFetch(`${API_BASE}/api/siparis/${id}/tamamla`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adet })
    });
    const data = await res.json();

    if (!data.success) {
      showToast(data.error || 'Bir hata oluştu!', 'error');
      return;
    }

    // Kartı animasyonla kaldır
    const card = document.getElementById(`card-${id}`);
    if (card) {
      card.classList.add('fade-out');
      setTimeout(() => aktifSiparisleriYukle(), 350);
    }

    const toplamFiyat = (data.tutar != null) ? data.tutar : adet * urunBirimFiyat(urunTuru);
    const sablon = AYARLAR.mesaj_sablonu || 'Sayın {musteri}, getirmiş olduğunuz iç malzeme ile hazırlanan {adet} adet {urun} fırınımızdan taze çıkmıştır, hazırdır. Toplam hamur ve işçilik bedeli {tutar} TL\'dir. Ödeyip teslim alabilirsiniz. Afiyet olsun! 🔥';
    const mesaj = sablon
      .replace(/\{musteri\}/g, musteriAdi)
      .replace(/\{adet\}/g, adet)
      .replace(/\{urun\}/g, urunTuru)
      .replace(/\{tutar\}/g, toplamFiyat)
      .replace(/\{isletme\}/g, AYARLAR.isletme_adi || 'Fırın');

    // 2) WhatsApp'tan mesaj gönder
    if (waConnected) {
      try {
        const waRes = await apiFetch(`${API_BASE}/api/whatsapp/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ telefon, mesaj, siparis_id: id })
        });
        const waData = await waRes.json();

        if (waData.success) {
          showToast(`${musteriAdi} - ${adet} adet ${urunTuru} = ${toplamFiyat} ₺ — WhatsApp gönderildi! ✅`, 'success');
        } else {
          showToast(`Sipariş tamamlandı ama WA hatası: ${waData.error}`, 'warning');
          whatsappFallback(telefon, mesaj, musteriAdi);
        }
      } catch (waErr) {
        if (waErr.message !== 'UNAUTHORIZED') {
          showToast('Sipariş tamamlandı ama WA bağlantı hatası.', 'warning');
          whatsappFallback(telefon, mesaj, musteriAdi);
        }
      }
    } else {
      showToast(`${musteriAdi} - ${adet} adet = ${toplamFiyat} ₺`, 'info');
      whatsappFallback(telefon, mesaj, musteriAdi);
    }

    gunlukIstatistikleriGuncelle();
    cikanlariYukle();
    if (Array.isArray(data.dusuk_stok) && data.dusuk_stok.length > 0) {
      showToast('⚠️ Kritik stok seviyesi: ' + data.dusuk_stok.join(', '), 'warning');
    }

  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') {
      console.error('Sipariş tamamlama hatası:', err);
      showToast('Sunucu bağlantı hatası!', 'error');
    }
  }
}

// WhatsApp bağlı değilse: popup engellenmesin diye tıklanabilir buton göster
function whatsappFallback(telefon, mesaj, musteriAdi) {
  const url = `https://api.whatsapp.com/send/?phone=90${telefon}&text=${encodeURIComponent(mesaj)}&type=phone_number&app_absent=0`;
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast-enter flex flex-col gap-2 px-5 py-4 rounded-xl border bg-amber-600/90 border-amber-500/50 text-white font-medium min-w-[300px] max-w-sm shadow-2xl';

  const text = document.createElement('div');
  text.className = 'text-sm';
  text.textContent = `${musteriAdi || 'Müşteri'} için otomatik WhatsApp gönderilemedi. Manuel göndermek için butona tıklayın:`;

  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.className = 'btn-press text-center px-4 py-2.5 bg-white text-green-700 font-bold rounded-lg';
  link.textContent = '📲 WhatsApp Mesajını Aç';

  toast.appendChild(text);
  toast.appendChild(link);
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100px)';
    toast.style.transition = 'all 0.3s ease-in';
    setTimeout(() => toast.remove(), 300);
  }, 20000);
}

// ─── ÖDEME DURUMU ───────────────────────────────────────────────────
// Ödeme durumunu ayarla (ödeme alındı / geri al). Tip: 'Nakit' | 'Kart' (veya null = geri al)
async function odemeAyarla(id, yeni, tip) {
  try {
    const govde = yeni === 'Ödendi' ? { odeme_durumu: yeni, odeme_tipi: tip || 'Nakit' } : { odeme_durumu: yeni };
    const res = await apiFetch(`${API_BASE}/api/siparis/${id}/odeme`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(govde)
    });
    const data = await res.json();
    if (data.success) {
      showToast(yeni === 'Ödendi'
        ? `Ödeme alındı (${govde.odeme_tipi === 'Kart' ? '💳 Kart (POS)' : '💵 Nakit'}) olarak işaretlendi.`
        : 'Ödeme "bekliyor" olarak işaretlendi.', 'info');
      aktifSiparisleriYukle();
      cikanlariYukle();
      if (raporVerisi) raporYukle(raporModu);
    } else {
      showToast(data.error || 'Ödeme güncellenemedi!', 'error');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

// Ödeme kontrolü: ödenmemişse "Nakit"/"Kart (POS)" seçim butonları, ödenmişse "Ödendi" rozeti gösterir
function odemeButonu(s) {
  const odendi = s.odeme_durumu === 'Ödendi';
  if (odendi) {
    const ikon = s.odeme_tipi === 'Kart' ? '💳' : (s.odeme_tipi === 'Nakit' ? '💵' : '');
    const etiket = s.odeme_tipi === 'Kart' ? 'Kart (POS)' : (s.odeme_tipi === 'Nakit' ? 'Nakit' : '');
    return `<span class="inline-flex items-center gap-2">
      <span class="text-[11px] font-bold px-2 py-1 rounded-lg border bg-emerald-600/20 border-emerald-500/40 text-emerald-400" title="${etiket ? 'Ödeme tipi: ' + etiket : ''}">✅ Ödendi${ikon ? ' ' + ikon : ''}</span>
      <button onclick="odemeAyarla(${s.id}, 'Bekliyor')" class="text-[10px] text-dark-500 hover:text-amber-400 underline" title="Yanlışlıkla işaretlendiyse geri al (tekrar ödeyerek tipi değiştirebilirsiniz)">geri al</button>
    </span>`;
  }
  return `<span class="inline-flex items-center gap-1">
    <button onclick="odemeAyarla(${s.id}, 'Ödendi', 'Nakit')" class="btn-press text-[11px] font-bold px-2.5 py-1.5 rounded-lg border bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 transition-all" title="Nakit ödeme alındı">💵 Nakit</button>
    <button onclick="odemeAyarla(${s.id}, 'Ödendi', 'Kart')" class="btn-press text-[11px] font-bold px-2.5 py-1.5 rounded-lg border bg-sky-600 hover:bg-sky-500 text-white border-sky-500 transition-all" title="POS'tan kart ile ödeme alındı">💳 Kart</button>
  </span>`;
}

// ─── SİPARİŞ SİL ────────────────────────────────────────────────────
async function siparisIptal(id) {
  if (!confirm('Bu siparişi silmek istediğinize emin misiniz?')) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/siparis/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      const card = document.getElementById(`card-${id}`);
      if (card) { card.classList.add('fade-out'); setTimeout(() => aktifSiparisleriYukle(), 350); }
      showToast('Sipariş silindi.', 'info');
    } else { showToast(data.error || 'Silinemedi!', 'error'); }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

// ─── GÜNLÜK İSTATİSTİKLER ───────────────────────────────────────────
async function gunlukIstatistikleriGuncelle() {
  try {
    const res = await apiFetch(`${API_BASE}/api/rapor/gunluk`);
    const data = await res.json();
    document.getElementById('stat-tamamlanan').textContent = data.toplam?.toplam_siparis || 0;
  } catch (err) {}
}

