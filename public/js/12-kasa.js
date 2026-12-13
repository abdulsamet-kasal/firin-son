// ─────────────────────────────────────────────────────────────────────
// Gelir/gider, kasa ve POS mutabakatı
// Kasa özeti + grafik, gider ekle/sil, POS Z raporu mutabakatı ve siparişsiz POS satışları.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── GELİR / GİDER (KASA) ───────────────────────────────────────────
async function kasaYukle() {
  const bEl = document.getElementById('kasa-baslangic');
  const sEl = document.getElementById('kasa-bitis');
  if (!bEl || !sEl) return;
  if (!bEl.value || !sEl.value) {
    const t = localDateStr();
    bEl.value = t.slice(0, 8) + '01';
    sEl.value = t;
  }
  // POS mutabakat tarih alanları varsayılan: bugün
  ['pos-z-tarih', 'pos-satis-tarih'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = localDateStr();
  });
  const baslangic = bEl.value;
  const bitis = sEl.value;
  try {
    const res = await apiFetch(`${API_BASE}/api/kasa?baslangic=${baslangic}&bitis=${bitis}`);
    const d = await res.json();
    document.getElementById('kasa-gelir').textContent = fmtPara(d.gelir);
    document.getElementById('kasa-bekleyen').textContent = fmtPara(d.bekleyen);
    document.getElementById('kasa-gider').textContent = fmtPara(d.gider);
    // Nakit / Kart kırılımı (+ siparişsiz POS satışları)
    const kirEl = document.getElementById('kasa-kirilim');
    if (kirEl) {
      const posSatis = d.pos_satis || 0;
      let metin = `💵 Nakit ${fmtPara(d.gelir_nakit || 0)} • 💳 Kart ${fmtPara(d.gelir_kart || 0)}`;
      if (posSatis > 0) metin += ` • 🧾 POS satışı ${fmtPara(posSatis)}`;
      kirEl.textContent = metin;
    }
    const netEl = document.getElementById('kasa-net');
    netEl.textContent = fmtPara(d.net);
    netEl.className = 'text-3xl font-black ' + (d.net >= 0 ? 'text-fire-300' : 'text-red-400');
    document.getElementById('kasa-tarih').textContent =
      `${d.baslangic} → ${d.bitis} arası • ${d.siparis_sayisi} sipariş (${d.toplam_adet} adet) • Toplam ciro ${fmtPara(d.ciro)}`;
    await giderleriYukle(baslangic, bitis);
    posMutabakatYukle(baslangic, bitis);
    kasaGrafikYukle(baslangic, bitis);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Kasa yüklenemedi!', 'error');
  }
}

// Gün gün gelir/gider grafiği (saf CSS çubuklar)
async function kasaGrafikYukle(baslangic, bitis) {
  const el = document.getElementById('kasa-grafik');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/kasa/aylik?baslangic=${baslangic}&bitis=${bitis}`);
    const d = await res.json();
    const gunler = d.gunler || [];
    if (gunler.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-sm m-auto">Bu aralıkta veri yok.</p>';
      return;
    }
    const max = Math.max(1, ...gunler.map((g) => Math.max(g.gelir || 0, g.gider || 0)));
    el.innerHTML = gunler.map((g) => {
      const hGelir = Math.round(((g.gelir || 0) / max) * 100);
      const hGider = Math.round(((g.gider || 0) / max) * 100);
      const gun = g.gun.slice(8);
      return `
        <div class="flex flex-col items-center gap-1 min-w-[28px]" title="${g.gun} • Gelir: ${fmtPara(g.gelir)} • Gider: ${fmtPara(g.gider)} • Net: ${fmtPara(g.net)}">
          <div class="flex items-end gap-0.5 h-40">
            <div class="w-3 bg-emerald-500 rounded-t" style="height:${hGelir}%"></div>
            <div class="w-3 bg-red-500 rounded-t" style="height:${hGider}%"></div>
          </div>
          <span class="text-dark-500 text-[10px]">${gun}</span>
        </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Grafik yüklenemedi:', err);
  }
}

async function giderleriYukle(baslangic, bitis) {
  const el = document.getElementById('gider-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/giderler?baslangic=${baslangic || ''}&bitis=${bitis || ''}`);
    const d = await res.json();
    document.getElementById('gider-toplam').textContent = 'Toplam: ' + fmtPara(d.toplam);
    const liste = d.liste || [];
    if (liste.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-center py-6">Bu aralıkta gider yok.</p>';
      return;
    }
    el.innerHTML = liste.map((g) => `
      <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-3">
        <div class="min-w-0">
          <div class="font-semibold text-gray-200 text-sm truncate">${escapeHtml(g.aciklama)}</div>
          <div class="text-dark-500 text-xs">${escapeHtml(g.kategori || 'Diğer')} • ${g.tarih}</div>
        </div>
        <div class="flex items-center gap-3 flex-shrink-0">
          <span class="text-red-400 font-bold">${fmtPara(g.miktar)}</span>
          <button onclick="giderSil(${g.id})" class="text-dark-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10" title="Sil">✕</button>
        </div>
      </div>`).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Giderler yüklenemedi:', err);
  }
}

function kasaHizli(tip) {
  const t = localDateStr();
  const bEl = document.getElementById('kasa-baslangic');
  const sEl = document.getElementById('kasa-bitis');
  if (tip === 'bugun') { bEl.value = t; sEl.value = t; }
  else { bEl.value = t.slice(0, 8) + '01'; sEl.value = t; }
  kasaYukle();
}

async function giderEkle() {
  const aciklama = document.getElementById('gider-aciklama').value.trim();
  const miktar = document.getElementById('gider-miktar').value;
  const kategori = document.getElementById('gider-kategori').value;
  const tarih = document.getElementById('gider-tarih').value || localDateStr();
  if (!aciklama) { showToast('Açıklama giriniz!', 'warning'); return; }
  if (!(parseFloat(miktar) > 0)) { showToast('Geçerli bir tutar giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/giderler`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aciklama, miktar, kategori, tarih })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Gider eklendi. ✅', 'success');
      document.getElementById('gider-aciklama').value = '';
      document.getElementById('gider-miktar').value = '';
      kasaYukle();
    } else showToast(data.error || 'Eklenemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function giderSil(id) {
  if (!confirm('Bu gider silinsin mi?')) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/giderler/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) { showToast('Gider silindi.', 'info'); kasaYukle(); }
    else showToast(data.error || 'Silinemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

// ─── POS MUTABAKATI (Z raporu + siparişsiz satışlar) ────────────────
async function posMutabakatYukle(baslangic, bitis) {
  const liste = document.getElementById('pos-mutabakat-liste');
  const ozetEl = document.getElementById('pos-mutabakat-ozet');
  if (!liste) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/pos/mutabakat?baslangic=${baslangic}&bitis=${bitis}`);
    const d = await res.json();
    if (ozetEl) {
      const fark = d.fark || 0;
      const ok = Math.abs(fark) < 0.01;
      ozetEl.innerHTML = `
        <div class="flex items-center justify-between mb-3">
          <span class="text-dark-400 text-xs">Sistem 💳 toplamı: <b class="text-sky-300">${fmtPara(d.sistem_kart)}</b> (sipariş ${fmtPara(d.sistem_kart_siparis)} + siparişsiz ${fmtPara(d.sistem_kart_siparissiz)}) • Z raporu: <b class="text-gray-200">${fmtPara(d.pos_z)}</b></span>
          <span class="text-xs font-bold px-3 py-1.5 rounded-lg border ${ok ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-400' : 'bg-red-600/20 border-red-500/40 text-red-400'}">
            ${ok ? '✅ Uyuşuyor' : `⚠️ Fark: ${fmtPara(fark)}`}
          </span>
        </div>`;
    }
    const zKayitlari = d.z_kayitlari || [];
    if (zKayitlari.length === 0) {
      liste.innerHTML = '<p class="text-dark-500 text-xs py-3 text-center">Henüz Z raporu kaydı yok. Gün sonunda POS ekranındaki kart toplamını girin.</p>';
      return;
    }
    // Her Z kaydı için günün sistem kart toplamını da çekmek yerine toplu görünüm:
    liste.innerHTML = zKayitlari.reverse().map((z) => `
      <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-2.5">
        <div class="min-w-0">
          <div class="font-semibold text-gray-200 text-sm">${z.tarih} • ${fmtPara(z.tutar)}</div>
          <div class="text-dark-500 text-xs truncate">${escapeHtml(z.aciklama || 'POS Z raporu')}</div>
        </div>
        <button onclick="posZSil(${z.id})" class="text-dark-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10" title="Sil">✕</button>
      </div>`).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('POS mutabakat yüklenemedi:', err);
  }
}

async function posZKaydet() {
  const tarih = document.getElementById('pos-z-tarih').value || localDateStr();
  const tutar = document.getElementById('pos-z-tutar').value;
  const aciklama = document.getElementById('pos-z-aciklama').value.trim();
  if (!(parseFloat(tutar) > 0)) { showToast('Z raporu tutarı giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/pos/z`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tarih, tutar, aciklama })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Z raporu kaydedildi. ✅', 'success');
      document.getElementById('pos-z-tutar').value = '';
      document.getElementById('pos-z-aciklama').value = '';
      kasaYukle();
    } else showToast(data.error || 'Kaydedilemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function posZSil(id) {
  if (!confirm('Bu Z raporu kaydı silinsin mi?')) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/pos/z/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) { showToast('Z kaydı silindi.', 'info'); kasaYukle(); }
    else showToast(data.error || 'Silinemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function posSatisKaydet() {
  const tarih = document.getElementById('pos-satis-tarih').value || localDateStr();
  const tutar = document.getElementById('pos-satis-tutar').value;
  const aciklama = document.getElementById('pos-satis-aciklama').value.trim();
  if (!(parseFloat(tutar) > 0)) { showToast('Tutar giriniz!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/pos/satis`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tutar, aciklama, tarih })
    });
    const data = await res.json();
    if (data.success) {
      showToast('POS satışı kaydedildi. ✅', 'success');
      document.getElementById('pos-satis-tutar').value = '';
      document.getElementById('pos-satis-aciklama').value = '';
      kasaYukle();
    } else showToast(data.error || 'Kaydedilemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function posSatisSil(id) {
  if (!confirm('Bu POS satışı kaydı silinsin mi?')) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/pos/satis/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) { showToast('POS satışı silindi.', 'info'); kasaYukle(); }
    else showToast(data.error || 'Silinemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

