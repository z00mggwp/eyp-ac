'use strict';
// e-Yazışma Paketi (.eyp) okuyucu: üstveri, dosyalar, özet kontrolü ve imzacı adları.
(function (kok) {
  const n = typeof require === 'function';
  const { zipOku } = n ? require('./zip.js') : kok;
  const { xmlOku, bul, hepsi, yazi } = n ? require('./xml.js') : kok;
  const { imzalariOku } = n ? require('./der.js') : kok;

  const KODLAR = {
    guvenlik: { YOK: 'Yok', TSD: 'Tasnif dışı', HZO: 'Hizmete özel', OZL: 'Özel', GZL: 'Gizli', CGZ: 'Çok gizli' },
    ivedilik: { NRM: 'Normal', IVD: 'İvedi', ACL: 'Acele', GNL: 'Günlü' },
    dagitim: { GRG: 'Gereği', BLG: 'Bilgi', KRD: 'Koordinasyon' },
    ekTuru: { DED: 'Dosya', HRF: 'Harici bağlantı', FZK: 'Fiziksel nesne' },
  };

  const ALGORITMA = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };

  function yolu(uri) {
    let y = uri.replace(/^(\.\.?\/|\/)+/, '');
    try { y = decodeURIComponent(y); } catch { /* olduğu gibi */ }
    return y;
  }

  function dosyaBul(dosyalar, uri) {
    const ham = uri.replace(/^(\.\.?\/|\/)+/, '');
    if (dosyalar.has(ham)) return ham;
    const aranan = yolu(uri).toLowerCase();
    for (const ad of dosyalar.keys()) if (yolu(ad).toLowerCase() === aranan) return ad;
    return null;
  }

  const xmlDosyasi = (dosyalar, uri) => {
    const ad = dosyaBul(dosyalar, uri);
    return ad ? xmlOku(new TextDecoder().decode(dosyalar.get(ad))) : null;
  };

  async function ozetAl(algoritma, veri) {
    return new Uint8Array(await globalThis.crypto.subtle.digest(algoritma, veri));
  }
  const b64 = (b) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };

  // Bir özet dosyasındaki (PaketOzeti, NihaiOzet, ParafOzeti) her satırı yeniden hesaplar.
  async function ozetKontrol(dosyalar, belge) {
    const sonuc = [];
    for (const ref of hepsi(belge, 'Reference')) {
      const uri = ref.oz.URI || '';
      if (/#harici$/.test(ref.oz.Type || '')) { sonuc.push({ uri, durum: 'harici' }); continue; }
      const ad = dosyaBul(dosyalar, uri);
      if (!ad) { sonuc.push({ uri, durum: 'yok' }); continue; }
      const kalemler = hepsi(ref, 'DigestItem');
      let denenen = 0;
      let farkli = false;
      for (const k of kalemler.length ? kalemler : [ref]) {
        const alg = ALGORITMA[(bul(k, 'DigestMethod')?.oz.Algorithm || '').split('#').pop().toLowerCase()];
        if (!alg) continue;
        denenen++;
        if (b64(await ozetAl(alg, dosyalar.get(ad))) !== yazi(k, 'DigestValue').replace(/\s+/g, '')) farkli = true;
      }
      sonuc.push({ uri, dosya: ad, durum: farkli ? 'farkli' : denenen ? 'tamam' : 'bilinmiyor' });
    }
    return sonuc;
  }

  const kisiAdi = (k) => ['OnEk', 'Unvan', 'IlkAdi', 'IkinciAdi', 'Soyadi'].map((a) => yazi(k, a)).filter(Boolean).join(' ');

  // KurumKurulus / GercekSahis / TuzelSahis
  function taraf(d) {
    const kurum = bul(d, 'KurumKurulus') || bul(d, 'TuzelSahis');
    if (kurum) return yazi(kurum, 'Adi') || yazi(kurum, 'KKK') || yazi(kurum, 'Id');
    return kisiAdi(bul(bul(d, 'GercekSahis'), 'Kisi'));
  }

  const imzaKayitlari = (belge, liste) => hepsi(bul(belge, liste), 'Imza').map((i) => ({
    ad: kisiAdi(bul(bul(i, 'Imzalayan'), 'Kisi')),
    makam: yazi(i, 'Makam') || yazi(i, 'Imzalayan', 'Gorev'),
    amac: yazi(i, 'Amac'),
    tarih: yazi(i, 'Tarih'),
  }));

  function ustveriOku(u, nihai, hedef) {
    const kod = (tablo, k) => KODLAR[tablo][k] || k;
    const hedefler = hepsi(bul(u, 'DagitimListesi'), 'Dagitim').map((d) => ({
      ad: taraf(d),
      tur: kod('dagitim', yazi(d, 'DagitimTuru')),
      ivedilik: kod('ivedilik', yazi(d, 'Ivedilik')),
    }));
    return {
      konu: yazi(u, 'Konu'),
      sayi: yazi(nihai, 'BelgeNo') || yazi(u, 'BelgeNo'),
      tarih: yazi(nihai, 'Tarih') || yazi(u, 'Tarih'),
      guvenlik: kod('guvenlik', yazi(u, 'GuvenlikKodu')),
      olusturan: bul(u, 'Olusturan') ? taraf(bul(u, 'Olusturan')) : '',
      belgeId: yazi(u, 'BelgeId'),
      dogrulama: yazi(nihai, 'DogrulamaBilgisi', 'DogrulamaAdresi') || yazi(u, 'DogrulamaBilgisi', 'DogrulamaAdresi'),
      dagitim: hedefler,
      hedefler: hepsi(bul(hedef, 'HedefListesi'), 'Hedef').map(taraf),
      ilgiler: hepsi(bul(u, 'Ilgiler'), 'Ilgi').map((i) => ({
        etiket: yazi(i, 'Etiket'), ad: yazi(i, 'Ad'), sayi: yazi(i, 'BelgeNo'), tarih: yazi(i, 'Tarih'),
      })),
      ekler: hepsi(bul(u, 'Ekler'), 'Ek').map((e) => ({
        sira: Number(yazi(e, 'SiraNo')) || 0,
        tur: kod('ekTuru', yazi(e, 'Tur')),
        ad: yazi(e, 'Ad') || yazi(e, 'DosyaAdi'),
        dosyaAdi: yazi(e, 'DosyaAdi'),
        adres: yazi(e, 'Referans'),
      })).sort((a, b) => a.sira - b.sira),
      imzaBilgisi: imzaKayitlari(nihai, 'BelgeImzalar'),
    };
  }

  // Özet dosyalarına girmesi gereken bölümler.
  const ICERIK = /^(UstYazi|Ustveri|Ekler)\//i;

  async function imzaOku(dosyalar, imzaUri, ozetUri, etiket) {
    const ad = dosyaBul(dosyalar, imzaUri);
    if (!ad) return null;
    const sonuc = { etiket, dosya: ad, imzacilar: [] };
    try {
      for (const i of imzalariOku(dosyalar.get(ad))) {
        let bagli = null; // imza, paketteki özet dosyasını mı imzalamış?
        const ozetAdi = dosyaBul(dosyalar, ozetUri);
        if (i.ozet && i.ozetAlgoritmasi && ozetAdi) {
          bagli = b64(await ozetAl(i.ozetAlgoritmasi, dosyalar.get(ozetAdi))) === b64(i.ozet);
        }
        sonuc.imzacilar.push({ ad: i.ad, zaman: i.zaman, bagli });
      }
    } catch {
      sonuc.okunamadi = true;
    }
    return sonuc;
  }

  async function eypOku(bayt) {
    const dosyalar = await zipOku(bayt);
    const u = xmlDosyasi(dosyalar, 'Ustveri/Ustveri.xml');
    if (!u) throw new Error('Bu bir e-Yazışma paketi değil (Ustveri.xml yok).');
    const bilgi = ustveriOku(u, xmlDosyasi(dosyalar, 'NihaiUstveri/NihaiUstveri.xml'), xmlDosyasi(dosyalar, 'BelgeHedef/BelgeHedef.xml'));

    const kontroller = [];
    const listelenen = new Set();
    for (const [etiket, uri] of [['Paraf özeti', 'ParafOzeti/ParafOzeti.xml'], ['Paket özeti', 'PaketOzeti/PaketOzeti.xml'], ['Nihai özet', 'NihaiOzet/NihaiOzet.xml']]) {
      const belge = xmlDosyasi(dosyalar, uri);
      if (!belge) continue;
      const satirlar = await ozetKontrol(dosyalar, belge);
      if (etiket !== 'Paraf özeti') for (const s of satirlar) if (s.dosya) listelenen.add(s.dosya);
      kontroller.push({ etiket, satirlar });
    }
    const ozetVar = kontroller.some((k) => k.etiket !== 'Paraf özeti');
    const fazladan = ozetVar ? [...dosyalar.keys()].filter((a) => ICERIK.test(a) && !listelenen.has(a)) : [];

    const imzalar = (await Promise.all([
      imzaOku(dosyalar, 'Imzalar/ImzaCades.imz', 'PaketOzeti/PaketOzeti.xml', 'İmza'),
      imzaOku(dosyalar, 'Muhur/MuhurCades.imz', 'NihaiOzet/NihaiOzet.xml', 'Mühür'),
      imzaOku(dosyalar, 'Muhurler/MuhurCades.imz', 'NihaiOzet/NihaiOzet.xml', 'Mühür'),
    ])).filter(Boolean);

    const icerik = (klasor) => [...dosyalar]
      .filter(([a]) => a.toLowerCase().startsWith(klasor) && !a.includes('_rels/'))
      .map(([a, veri]) => ({ yol: a, ad: yolu(a).split('/').pop(), veri }));

    return {
      ...bilgi,
      ustYazi: icerik('ustyazi/')[0] || null,
      ekDosyalari: [...icerik('ekler/'), ...icerik('imzasizekler/').map((d) => ({ ...d, imzasiz: true }))],
      kontroller,
      fazladan,
      imzalar,
    };
  }

  // Genel durum: 'uyuyor' | 'uymuyor' | 'eksik'
  function butunluk(paket) {
    const satirlar = paket.kontroller.filter((k) => k.etiket !== 'Paraf özeti').flatMap((k) => k.satirlar);
    const tum = paket.kontroller.flatMap((k) => k.satirlar);
    const imzaKopuk = paket.imzalar.some((i) => i.imzacilar.some((x) => x.bagli === false));
    if (imzaKopuk || paket.fazladan.length || tum.some((s) => s.durum === 'farkli' || s.durum === 'yok')) return 'uymuyor';
    if (!satirlar.length || satirlar.some((s) => s.durum === 'bilinmiyor')) return 'eksik';
    return 'uyuyor';
  }

  Object.assign(kok, { eypOku, butunluk });
})(typeof module === 'object' ? module.exports : (globalThis.EypAc ||= {}));
