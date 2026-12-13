// ─────────────────────────────────────────────────────────────────────
// Yönetim: yedek, kullanıcı, loglar
// Yedek al/indir/yükle, kullanıcı ekle/sil, işlem ve mesaj geçmişi (yalnızca admin).
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── YEDEK YÖNETİMİ ─────────────────────────────────────────────────
async function yedekleriYukle() {
  const el = document.getElementById('ayar-yedek-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/yedekler`);
    const liste = await res.json();
    if (!Array.isArray(liste) || liste.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-xs">Henüz yedek yok.</p>';
      return;
    }
    el.innerHTML = liste.map((y) => {
      const kb = Math.round((y.boyut || 0) / 1024);
      const zaman = new Date(y.zaman).toLocaleString('tr-TR', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
      return `
        <div class="flex items-center justify-between bg-dark-800/50 rounded-lg px-3 py-2">
          <span class="text-dark-300 text-xs truncate">${escapeHtml(y.dosya)} <span class="text-dark-500">(${kb} KB • ${zaman})</span></span>
          <button type="button" onclick="yedekIndir('${escapeJs(y.dosya)}')" class="text-fire-400 hover:text-fire-300 text-xs font-semibold ml-2">İndir</button>
        </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Yedekler yüklenemedi:', err);
  }
}

function yedekIndir(dosya) {
  window.open(`${API_BASE}/api/yedek/indir?dosya=${encodeURIComponent(dosya)}`, '_blank');
}

async function yedekAl() {
  try {
    const res = await apiFetch(`${API_BASE}/api/yedek/al`, { method: 'POST' });
    const d = await res.json();
    if (d.success) { showToast('Yedek alındı. ✅', 'success'); yedekleriYukle(); }
    else showToast(d.error || 'Yedek alınamadı!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function yedekYukle(input) {
  const dosya = input.files && input.files[0];
  if (!dosya) return;
  if (!confirm('Mevcut verilerin üzerine yazılacak. Devam edilsin mi? (Yükleme öncesi otomatik güvenlik yedeği alınır.)')) {
    input.value = ''; return;
  }
  try {
    const buf = await dosya.arrayBuffer();
    const res = await fetch(`${API_BASE}/api/yedek/yukle`, {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf
    });
    const d = await res.json();
    if (d.success) {
      showToast('Yedek geri yüklendi. Sayfa yenileniyor...', 'success');
      setTimeout(() => location.reload(), 1500);
    } else showToast(d.error || 'Yedek yüklenemedi!', 'error');
  } catch (err) {
    showToast('Yedek yüklenirken hata oluştu!', 'error');
  } finally {
    input.value = '';
  }
}

// ─── KULLANICILAR ───────────────────────────────────────────────────
async function kullanicilariYukle() {
  const el = document.getElementById('ayar-kullanicilar-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/kullanicilar`);
    const liste = await res.json();
    if (!Array.isArray(liste) || liste.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-xs">Henüz kullanıcı yok. Sistem şu an girişsiz çalışıyor.</p>';
      return;
    }
    el.innerHTML = liste.map((u) => `
      <div class="flex items-center justify-between bg-dark-800/50 rounded-lg px-3 py-2">
        <span class="text-dark-200 text-sm">${escapeHtml(u.kullanici)}
          <span class="text-[10px] px-1.5 py-0.5 rounded ${u.rol === 'admin' ? 'bg-fire-600/20 text-fire-400' : 'bg-sky-600/20 text-sky-400'}">${u.rol}</span>
          ${u.aktif ? '' : '<span class="text-[10px] text-red-400">pasif</span>'}
        </span>
        <button type="button" onclick="kullaniciSil(${u.id}, '${escapeJs(u.kullanici)}')" class="text-dark-500 hover:text-red-400 text-xs ml-2">Sil</button>
      </div>`).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Kullanıcılar yüklenemedi:', err);
  }
}

async function kullaniciEkle() {
  const kullanici = document.getElementById('ayar-yeni-kullanici').value.trim();
  const sifre = document.getElementById('ayar-yeni-sifre').value;
  const rol = document.getElementById('ayar-yeni-rol').value;
  if (kullanici.length < 3) { showToast('Kullanıcı adı en az 3 karakter olmalı!', 'warning'); return; }
  if (sifre.length < 4) { showToast('Şifre en az 4 karakter olmalı!', 'warning'); return; }
  try {
    const res = await apiFetch(`${API_BASE}/api/kullanicilar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kullanici, sifre, rol })
    });
    const d = await res.json();
    if (d.success) {
      document.getElementById('ayar-yeni-kullanici').value = '';
      document.getElementById('ayar-yeni-sifre').value = '';
      if (d.ilkKullanici) {
        showToast('İlk kullanıcı yönetici olarak eklendi. Artık giriş gerekli — sayfa yenileniyor...', 'warning');
        setTimeout(() => location.reload(), 2500);
      } else {
        showToast('Kullanıcı eklendi. ✅', 'success');
        kullanicilariYukle();
      }
    } else showToast(d.error || 'Kullanıcı eklenemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

async function kullaniciSil(id, ad) {
  if (!confirm(`"${ad}" kullanıcısı silinsin mi?`)) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/kullanicilar/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (d.success) { showToast('Kullanıcı silindi.', 'info'); kullanicilariYukle(); }
    else showToast(d.error || 'Silinemedi!', 'error');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
}

// ─── İŞLEM / MESAJ GEÇMİŞİ ──────────────────────────────────────────
async function loglariYukle() {
  const el = document.getElementById('ayar-log-list');
  if (!el) return;
  try {
    const res = await apiFetch(`${API_BASE}/api/loglar?limit=40`);
    const liste = await res.json();
    if (!Array.isArray(liste) || liste.length === 0) {
      el.innerHTML = '<p class="text-dark-500 text-xs">Henüz kayıt yok.</p>';
      return;
    }
    el.innerHTML = liste.map((l) => {
      const zaman = new Date(l.zaman).toLocaleString('tr-TR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
      return `<div class="text-xs text-dark-400 flex items-center justify-between bg-dark-800/40 rounded-lg px-3 py-1.5">
        <span class="truncate">${escapeHtml(l.kullanici)} • ${escapeHtml(l.islem)}${l.detay ? ' • ' + escapeHtml(l.detay) : ''}</span>
        <span class="text-dark-600 ml-2 flex-shrink-0">${zaman}</span>
      </div>`;
    }).join('');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') console.error('Loglar yüklenemedi:', err);
  }
}

async function mesajlariGoster() {
  try {
    const res = await apiFetch(`${API_BASE}/api/mesajlar?limit=60`);
    const liste = await res.json();
    if (!Array.isArray(liste) || liste.length === 0) { showToast('Henüz mesaj kaydı yok.', 'info'); return; }
    const ozet = liste.map((m) => {
      const zaman = new Date(m.zaman).toLocaleString('tr-TR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
      const yon = m.yon === 'gelen' ? '[GELEN]' : '[GIDEN]';
      return `${yon} ${zaman} +${m.telefon} (${m.durum})\n${(m.mesaj || '').slice(0, 120)}`;
    }).join('\n\n');
    alert('SON WHATSAPP MESAJLARI\n\n' + ozet);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Mesaj geçmişi yüklenemedi!', 'error');
  }
}

