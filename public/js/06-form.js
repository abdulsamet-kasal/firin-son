// ─────────────────────────────────────────────────────────────────────
// Sipariş formu dinleyicileri
// Telefon giriş maskesi ve sipariş formu submit dinleyicisi (DOM yüklendikten sonra çalışır).
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── TELEFON FORMATLAMA ──────────────────────────────────────────────
document.getElementById('telefon').addEventListener('input', function (e) {
  let val = e.target.value.replace(/\D/g, '');
  if (val.startsWith('0')) val = val.substring(1);
  if (val.length > 10) val = val.substring(0, 10);
  let formatted = '';
  for (let i = 0; i < val.length; i++) {
    if (i === 3 || i === 6 || i === 8) formatted += ' ';
    formatted += val[i];
  }
  e.target.value = formatted;
});

// ─── SİPARİŞ KAYDETME ───────────────────────────────────────────────
document.getElementById('siparis-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!gunAktif) { showToast('Gün kapatılmış. Önce "GÜNÜ BAŞLAT" ile başlayın.', 'warning'); return; }

  const musteriAdi = document.getElementById('musteri-adi').value.trim();
  const telefonRaw = document.getElementById('telefon').value.replace(/\s/g, '');
  const urunTuru = document.getElementById('urun-turu').value;

  if (!musteriAdi) { showToast('Müşteri adını giriniz!', 'warning'); return; }
  if (!/^\d{10}$/.test(telefonRaw)) { showToast('Telefon numarası 10 hane olmalıdır!', 'error'); return; }
  if (!urunTuru) { showToast('Ürün türü seçiniz!', 'warning'); return; }

  // src/routes/orders.js bu üç alanı tekrar doğrular. Adet, ürün fırından çıkınca girilir.
  try {
    const res = await apiFetch(`${API_BASE}/api/siparis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ musteri_adi: musteriAdi, telefon: telefonRaw, urun_turu: urunTuru })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`${musteriAdi} - ${urunTuru} fırına girdi! 🔥`, 'success');
      document.getElementById('siparis-form').reset();
      document.getElementById('musteri-adi').focus();
      aktifSiparisleriYukle();
    } else {
      showToast(data.error || 'Bir hata oluştu!', 'error');
    }
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Sunucu bağlantı hatası!', 'error');
  }
});

