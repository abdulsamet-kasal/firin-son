// ─────────────────────────────────────────────────────────────────────
// Reçete yönetimi
// Ürün reçetelerini yükle ve düzenle (ürün başına malzeme miktarları).
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── REÇETELER ──────────────────────────────────────────────────────
async function receteleriYukle() {
  const el = document.getElementById('recete-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/recete`);
    const rows = await res.json();
    receteHaritasi = {};
    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!receteHaritasi[r.urun_turu]) receteHaritasi[r.urun_turu] = [];
      receteHaritasi[r.urun_turu].push(r);
    });
    el.innerHTML = URUNLER.map((u) => {
      const kalem = receteHaritasi[u.ad] || [];
      const ozet = kalem.length
        ? kalem.map((k) => `${fmtMiktar(k.miktar)} ${escapeHtml(k.birim || '')} ${escapeHtml(k.stok_ad || '')}`).join(', ')
        : '<span class="text-dark-500">Reçete tanımlı değil</span>';
      return `
        <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-3">
          <div class="min-w-0">
            <div class="font-semibold text-gray-200 text-sm">${u.ikon || '📦'} ${escapeHtml(u.ad)}</div>
            <div class="text-dark-500 text-xs truncate">${ozet}</div>
          </div>
          <button onclick="receteDuzenleModal('${escapeJs(u.ad)}')" class="btn-press px-3 py-1.5 bg-dark-700 hover:bg-dark-600 text-gray-200 text-xs font-semibold rounded-lg flex-shrink-0 ml-2">Düzenle</button>
        </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Reçeteler yüklenemedi:', err);
  }
}

function receteDuzenleModal(urun) {
  document.getElementById('recete-urun').value = urun;
  document.getElementById('recete-urun-adi').textContent = urun;
  const el = document.getElementById('recete-kalemler');
  el.innerHTML = '';
  const kalemler = receteHaritasi[urun] || [];
  if (kalemler.length === 0) receteSatiriEkle();
  else kalemler.forEach((k) => receteSatiriEkle(k.stok_id, k.miktar));
  const m = document.getElementById('recete-modal');
  m.classList.remove('hidden'); m.classList.add('flex');
}

function receteKapat() {
  const m = document.getElementById('recete-modal');
  m.classList.add('hidden'); m.classList.remove('flex');
}

function receteSatiriEkle(stokId = '', miktar = '') {
  const el = document.getElementById('recete-kalemler');
  const row = document.createElement('div');
  row.className = 'flex items-center gap-2';

  const sec = document.createElement('select');
  sec.className = 'recete-stok flex-1 min-w-0 px-3 py-2.5 bg-dark-800 border border-dark-600/50 rounded-xl text-gray-100';
  const bos = document.createElement('option');
  bos.value = ''; bos.textContent = 'Malzeme seçin...';
  sec.appendChild(bos);
  stokListe.forEach((s) => {
    const o = document.createElement('option');
    o.value = s.id; o.textContent = `${s.ad} (${s.birim})`;
    sec.appendChild(o);
  });
  if (stokId) sec.value = stokId;

  const inp = document.createElement('input');
  inp.type = 'number'; inp.min = '0'; inp.step = '0.01';
  inp.className = 'recete-miktar w-24 px-3 py-2.5 bg-dark-800 border border-dark-600/50 rounded-xl text-gray-100 text-right';
  inp.placeholder = 'Miktar';
  inp.value = miktar;

  const sil = document.createElement('button');
  sil.type = 'button';
  sil.className = 'btn-press w-10 h-10 flex-shrink-0 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-400';
  sil.textContent = '✕';
  sil.addEventListener('click', () => row.remove());

  row.appendChild(sec); row.appendChild(inp); row.appendChild(sil);
  el.appendChild(row);
}

async function receteKaydet() {
  const urun = document.getElementById('recete-urun').value;
  const rows = Array.from(document.querySelectorAll('#recete-kalemler > div'));
  const kalemler = [];
  rows.forEach((r) => {
    const stokId = parseInt(r.querySelector('.recete-stok').value, 10);
    const mik = parseFloat(r.querySelector('.recete-miktar').value);
    if (Number.isInteger(stokId) && Number.isFinite(mik) && mik > 0) kalemler.push({ stok_id: stokId, miktar: mik });
  });
  try {
    const res = await apiFetch(`${API_BASE}/api/recete/${encodeURIComponent(urun)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kalemler })
    });
    const data = await res.json();
    if (data.success) {
      receteKapat();
      showToast(data.message || 'Reçete kaydedildi. ✅', 'success');
      receteleriYukle();
    } else showToast(data.error || 'Kaydedilemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

