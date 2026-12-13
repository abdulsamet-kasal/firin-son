// ─────────────────────────────────────────────────────────────────────
// src/services/reports.js — detaylı dönem raporu motoru
// detayliRapor(): verilen tarih aralığı için kâr/zarar özeti + ürün,
// gider (kategori), gün, müşteri, saat ve teslim edilen sipariş
// dökümlerini tek nesnede toplar. PDF ve CSV dışa aktarımının kaynağı.
// Ayrıca Nakit/Kart kırılımı için ortak SQL parçalarını dışa verir.
// ─────────────────────────────────────────────────────────────────────
const { queryAll, queryOne } = require('../db');
const { stokAktif, ayarGetir } = require('./settings');
const { urunMaliyet } = require('./inventory');
const { yuvarla } = require('../utils/format');

// Ödeme tipi kırılımı için ortak SQL parçaları (Nakit / Kart)
const KART_TUTAR_SQL = `COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' AND odeme_tipi = 'Kart' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0)`;
const NAKIT_TUTAR_SQL = `COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' AND odeme_tipi = 'Nakit' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0)`;

// Detaylı dönem raporu: kâr/zarar özeti + ürün/gider/gün/müşteri/saat dökümleri
function detayliRapor(baslangic, bitis) {
  const aralik = [baslangic, bitis];

  // Ürün bazlı döküm
  const urunHam = queryAll(`
    SELECT urun_turu,
           COALESCE(SUM(adet),0) AS adet,
           COUNT(*) AS siparis,
           COALESCE(SUM(adet * COALESCE(birim_fiyat,0)),0) AS ciro,
           COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat,0) ELSE 0 END),0) AS tahsil
    FROM siparisler
    WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
    GROUP BY urun_turu`, aralik);

  const stokVar = stokAktif();
  const urunler = urunHam.map((u) => {
    const maliyetBirim = stokVar ? urunMaliyet(u.urun_turu) : 0;
    const maliyet = yuvarla(maliyetBirim * (u.adet || 0));
    const kar = yuvarla((u.ciro || 0) - maliyet);
    return {
      urun_turu: u.urun_turu, adet: yuvarla(u.adet), siparis: u.siparis,
      ciro: yuvarla(u.ciro), tahsil: yuvarla(u.tahsil), maliyet, kar,
      marj: u.ciro > 0 ? Math.round((kar / u.ciro) * 1000) / 10 : 0
    };
  }).sort((a, b) => b.kar - a.kar);

  // Giderler (kategori bazlı)
  const giderKategorileri = queryAll(`
    SELECT kategori, COUNT(*) AS adet, COALESCE(SUM(miktar),0) AS toplam
    FROM giderler WHERE tarih BETWEEN ? AND ?
    GROUP BY kategori ORDER BY toplam DESC`, aralik)
    .map((g) => ({ kategori: g.kategori || 'Diğer', adet: g.adet, toplam: yuvarla(g.toplam) }));
  const giderToplam = yuvarla(giderKategorileri.reduce((t, g) => t + g.toplam, 0));
  const giderMalzeme = yuvarla(giderKategorileri
    .filter((g) => g.kategori === 'Malzeme Alımı')
    .reduce((t, g) => t + g.toplam, 0));

  // Gün gün döküm
  const gunHam = queryAll(`
    SELECT date(cikis_zamani) AS gun, COUNT(*) AS siparis,
           COALESCE(SUM(adet),0) AS adet,
           COALESCE(SUM(adet * COALESCE(birim_fiyat,0)),0) AS ciro,
           COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat,0) ELSE 0 END),0) AS tahsil
    FROM siparisler
    WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
    GROUP BY gun ORDER BY gun`, aralik);
  const gunGiderHam = queryAll(`
    SELECT tarih AS gun, COALESCE(SUM(miktar),0) AS gider
    FROM giderler WHERE tarih BETWEEN ? AND ? GROUP BY tarih`, aralik);
  const gunGiderMap = {};
  gunGiderHam.forEach((g) => { gunGiderMap[g.gun] = g.gider; });
  const gunler = gunHam.map((g) => ({
    gun: g.gun, siparis: g.siparis, adet: yuvarla(g.adet),
    ciro: yuvarla(g.ciro), tahsil: yuvarla(g.tahsil),
    gider: yuvarla(gunGiderMap[g.gun] || 0)
  }));

  // Müşteri dökümü
  const musteriler = queryAll(`
    SELECT musteri_adi, telefon, COUNT(*) AS siparis,
           COALESCE(SUM(adet),0) AS adet,
           COALESCE(SUM(adet * COALESCE(birim_fiyat,0)),0) AS ciro,
           COALESCE(SUM(CASE WHEN odeme_durumu != 'Ödendi' THEN adet * COALESCE(birim_fiyat,0) ELSE 0 END),0) AS bekleyen
    FROM siparisler
    WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
    GROUP BY telefon, musteri_adi ORDER BY ciro DESC LIMIT 50`, aralik)
    .map((m) => ({ ...m, adet: yuvarla(m.adet), ciro: yuvarla(m.ciro), bekleyen: yuvarla(m.bekleyen) }));

  // Saatlik yoğunluk
  const saatHam = queryAll(`
    SELECT strftime('%H', cikis_zamani) AS saat, COUNT(*) AS siparis, COALESCE(SUM(adet),0) AS adet
    FROM siparisler
    WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
    GROUP BY saat ORDER BY saat`, aralik);
  const saatMap = {};
  saatHam.forEach((s) => { saatMap[s.saat] = s; });
  const saatlik = [];
  for (let h = 0; h < 24; h++) {
    const k = String(h).padStart(2, '0');
    saatlik.push(saatMap[k] || { saat: k, siparis: 0, adet: 0 });
  }

  // Teslim edilen siparişler (satır satır)
  const tamamlananlar = queryAll(`
    SELECT * FROM siparisler
    WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
    ORDER BY cikis_zamani ASC`, aralik).map((s) => ({
      id: s.id, musteri_adi: s.musteri_adi, telefon: s.telefon, urun_turu: s.urun_turu,
      adet: s.adet, birim_fiyat: s.birim_fiyat,
      tutar: yuvarla((s.adet || 0) * (s.birim_fiyat || 0)),
      odeme_durumu: s.odeme_durumu, odeme_tipi: s.odeme_tipi || '',
      cikis_zamani: s.cikis_zamani, giris_zamani: s.giris_zamani
    }));

  // Özet
  const ciro = yuvarla(urunler.reduce((t, u) => t + u.ciro, 0));
  const tahsil = yuvarla(urunler.reduce((t, u) => t + u.tahsil, 0));
  const malzemeMaliyeti = yuvarla(urunler.reduce((t, u) => t + u.maliyet, 0));
  const brutKar = yuvarla(ciro - malzemeMaliyeti);
  // Stok takibi açıkken malzeme alımları "maliyet" olarak zaten sayılır; çift saymamak için hariç tutulur.
  const giderDiger = yuvarla(stokVar ? (giderToplam - giderMalzeme) : giderToplam);
  // Nakit/Kart kırılımı + siparişsiz POS satışları (maliyetsiz gelir → doğrudan net kâra eklenir)
  const odemeKirilim = queryOne(`
    SELECT ${KART_TUTAR_SQL} AS kart, ${NAKIT_TUTAR_SQL} AS nakit
    FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`, aralik);
  const posSatisRow = queryOne(
    `SELECT COALESCE(SUM(tutar), 0) AS toplam FROM pos_satis WHERE tarih BETWEEN ? AND ?`, aralik);
  const posSatis = yuvarla(posSatisRow ? posSatisRow.toplam : 0);
  const netKar = yuvarla(brutKar - giderDiger + posSatis);
  const siparisSayisi = urunler.reduce((t, u) => t + (u.siparis || 0), 0);
  const toplamAdet = yuvarla(urunler.reduce((t, u) => t + u.adet, 0));

  return {
    baslangic, bitis,
    isletme_adi: ayarGetir('isletme_adi', 'Fırın'),
    stok_aktif: stokVar,
    ozet: {
      siparis_sayisi: siparisSayisi, toplam_adet: toplamAdet,
      ciro, tahsil, bekleyen: yuvarla(ciro - tahsil),
      tahsil_nakit: yuvarla(odemeKirilim?.nakit || 0),
      tahsil_kart: yuvarla(odemeKirilim?.kart || 0),
      pos_satis: posSatis,
      malzeme_maliyeti: malzemeMaliyeti, brut_kar: brutKar,
      brut_marj: ciro > 0 ? Math.round((brutKar / ciro) * 1000) / 10 : 0,
      gider_toplam: giderToplam, gider_malzeme: giderMalzeme, gider_diger: giderDiger,
      net_kar: netKar,
      net_marj: ciro > 0 ? Math.round((netKar / ciro) * 1000) / 10 : 0,
      ortalama_sepet: siparisSayisi > 0 ? yuvarla(ciro / siparisSayisi) : 0
    },
    urunler, giderKategorileri, gunler, musteriler, saatlik, tamamlananlar
  };
}

module.exports = { detayliRapor, KART_TUTAR_SQL, NAKIT_TUTAR_SQL };
