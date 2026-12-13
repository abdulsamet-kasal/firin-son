// ─────────────────────────────────────────────────────────────────────
// Kârlılık ve stok aç/kapat
// Ürün bazlı kârlılık analizi ve stok takibini arayüzden açma/kapama.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── KÂRLILIK & ANALİZ ──────────────────────────────────────────────
async function karlilikYukle() {
  const bEl = document.getElementById('karlilik-baslangic');
  const sEl = document.getElementById('karlilik-bitis');
  if (!bEl || !sEl) return;
  if (!bEl.value || !sEl.value) {
    const t = localDateStr();
    bEl.value = t.slice(0, 8) + '01';
    sEl.value = t;
  }
  const baslangic = bEl.value, bitis = sEl.value;
  try {
    const res = await apiFetch(`${API_BASE}/api/rapor/detayli?baslangic=${baslangic}&bitis=${bitis}`);
    const r = await res.json();
    if (r.error) { showToast(r.error, 'error'); return; }
    const o = r.ozet || {};

    document.getElementById('karlilik-tarih').textContent = `${r.baslangic} → ${r.bitis} arası`;
    document.getElementById('kar-ciro').textContent = fmtPara(o.ciro || 0);
    document.getElementById('kar-maliyet').textContent = fmtPara(o.malzeme_maliyeti || 0);
    const karEl = document.getElementById('kar-kar');
    karEl.textContent = fmtPara(o.brut_kar || 0);
    karEl.className = 'text-3xl font-black ' + ((o.brut_kar || 0) >= 0 ? 'text-emerald-400' : 'text-red-400');
    document.getElementById('kar-marj').textContent = `${o.brut_marj || 0}%`;

    // İkinci satır: gider, net kâr, bekleyen, ortalama sepet, sipariş/adet
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('kar-gider', fmtPara(o.gider_diger || 0));
    setTxt('kar-gider-toplam', `Toplam gider: ${fmtPara(o.gider_toplam || 0)}`);
    const netEl = document.getElementById('kar-net');
    if (netEl) {
      netEl.textContent = fmtPara(o.net_kar || 0);
      netEl.className = 'text-3xl font-black ' + ((o.net_kar || 0) >= 0 ? 'text-emerald-400' : 'text-red-400');
    }
    setTxt('kar-net-marj', `Net marj: ${o.net_marj || 0}%`);
    setTxt('kar-bekleyen', fmtPara(o.bekleyen || 0));
    setTxt('kar-ortalama-sepet', fmtPara(o.ortalama_sepet || 0));
    setTxt('kar-siparis-adet', `${o.siparis_sayisi || 0} sipariş • ${o.toplam_adet || 0} adet`);
    setTxt('kar-tahsil', fmtPara(o.tahsil || 0));

    const urunEl = document.getElementById('kar-urun-list');
    const liste = r.urunler || [];
    urunEl.innerHTML = liste.length ? liste.map((u) => {
      const karPozitif = (u.kar || 0) >= 0;
      return `
        <div class="bg-dark-800/50 rounded-xl px-3.5 py-3">
          <div class="flex items-center justify-between mb-1.5">
            <span class="font-semibold text-gray-200 text-sm">${getUrunEmoji(u.urun_turu)} ${escapeHtml(u.urun_turu)}</span>
            <span class="${karPozitif ? 'text-emerald-400' : 'text-red-400'} font-bold text-sm">${fmtPara(u.kar)}</span>
          </div>
          <div class="grid grid-cols-4 gap-1 text-[11px] text-dark-400">
            <span>Adet: <b class="text-gray-300">${u.adet}</b></span>
            <span>Ciro: <b class="text-fire-400">${u.ciro}</b></span>
            <span>Maliyet: <b class="text-amber-400">${u.maliyet}</b></span>
            <span>Marj: <b class="text-gray-300">${u.marj}%</b></span>
          </div>
        </div>`;
    }).join('') : '<p class="text-dark-500 text-center py-4">Bu aralıkta satış yok.</p>';

    const musEl = document.getElementById('kar-musteri-list');
    const mliste = r.musteriler || [];
    musEl.innerHTML = mliste.length ? mliste.map((m, i) => `
      <div class="flex items-center justify-between bg-dark-800/50 rounded-xl px-3.5 py-2.5">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-dark-500 text-xs w-5">${i + 1}.</span>
          <div class="min-w-0">
            <div class="font-semibold text-gray-200 text-sm truncate">${escapeHtml(m.musteri_adi)}</div>
            <div class="text-dark-500 text-[11px]">${escapeHtml(formatTelefon(m.telefon))} • ${m.siparis} sipariş • ${m.adet} adet</div>
          </div>
        </div>
        <div class="text-right flex-shrink-0">
          <div class="text-emerald-400 font-bold text-sm">${fmtPara(m.ciro)}</div>
          ${m.bekleyen > 0 ? `<div class="text-amber-400 text-[10px]">bekleyen ${fmtPara(m.bekleyen)}</div>` : ''}
        </div>
      </div>`).join('') : '<p class="text-dark-500 text-center py-4">Bu aralıkta müşteri yok.</p>';

    const saatEl = document.getElementById('kar-saatlik');
    const sliste = (r.saatlik || [])
      .map((s) => ({ saat: s.saat, adet: s.adet || 0, siparis: s.siparis || 0 }))
      .filter((s) => s.adet > 0);
    if (sliste.length === 0) {
      saatEl.innerHTML = '<p class="text-dark-500 text-sm m-auto">Bu aralıkta veri yok.</p>';
    } else {
      const maxA = Math.max(1, ...sliste.map((s) => s.adet));
      saatEl.innerHTML = sliste.map((s) => {
        const h = Math.round((s.adet / maxA) * 100);
        return `
          <div class="flex flex-col items-center gap-1 min-w-[26px]" title="${s.saat}:00 • ${s.adet} adet / ${s.siparis} sipariş">
            <div class="w-5 bg-gradient-to-t from-fire-600 to-fire-400 rounded-t" style="height:${h}%;min-height:3px"></div>
            <span class="text-dark-500 text-[10px]">${s.saat}</span>
          </div>`;
      }).join('');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Kârlılık verisi yüklenemedi!', 'error');
  }
}

function karlilikHizli(tip) {
  const t = localDateStr();
  const bEl = document.getElementById('karlilik-baslangic');
  const sEl = document.getElementById('karlilik-bitis');
  if (tip === 'bugun') { bEl.value = t; sEl.value = t; }
  else { bEl.value = t.slice(0, 8) + '01'; sEl.value = t; }
  karlilikYukle();
}

// ─── STOK TAKİBİ AÇ / KAPAT ─────────────────────────────────────────
function stokTakibiniKapat() {
  if (!confirm('Stok takibini kapatmak istediğine emin misin?\n\n• Siparişte malzeme düşümü durur\n• Kritik stok uyarıları gönderilmez\n• Kârlılıkta maliyet 0 kabul edilir\n\nMevcut stok/reçete kayıtların SİLİNMEZ; istediğin zaman tekrar açabilirsin.')) return;
  stokDurumDegistir(false);
}

function stokTakibiniAc() {
  stokDurumDegistir(true);
}

async function stokDurumDegistir(aktif) {
  try {
    const res = await apiFetch(`${API_BASE}/api/ayarlar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stok_aktif: aktif })
    });
    const data = await res.json();
    if (!data.success) { showToast(data.error || 'İşlem başarısız!', 'error'); return; }
    AYARLAR = data;
    uygulaRol();
    if (aktif) {
      showToast('Stok takibi AÇILDI. ✅', 'success');
      stokYukle(); hareketleriYukle(); receteleriYukle();
    } else {
      showToast('Stok takibi kapatıldı. İstediğin zaman "Stok" sekmesinden tekrar açabilirsin.', 'info');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

