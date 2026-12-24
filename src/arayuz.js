'use strict';
(function () {
  const { eypOku, butunluk, emlOku, zipOku } = globalThis.EypAc;
  const $ = (id) => document.getElementById(id);
  let adresler = [];

  // Dosyadan gelen hiçbir şey HTML olarak yorumlanmaz; yalnızca metin düğümü olur.
  function el(etiket, ozellik = {}, ...cocuk) {
    const e = Object.assign(document.createElement(etiket), ozellik);
    e.append(...cocuk.filter((c) => c !== null && c !== undefined && c !== ''));
    return e;
  }

  function adres(veri, tur) {
    const a = URL.createObjectURL(new Blob([veri], { type: tur }));
    adresler.push(a);
    return a;
  }

  // Ekler her zaman indirilir; içindeki HTML/SVG bu sayfada açılmasın diye.
  const indir = (ad, veri) => el('a', { href: adres(veri, 'application/octet-stream'), download: ad }, ad);
  const pdfMi = (v) => v[0] === 0x25 && v[1] === 0x50 && v[2] === 0x44 && v[3] === 0x46;
  const boyut = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

  function tarih(s) {
    const d = new Date(s);
    return s && !Number.isNaN(d.getTime()) ? d.toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }) : s;
  }

  const gun = (s) => (/^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10).split('-').reverse().join('.') : s);

  const liste = (baslik, ogeler) => (ogeler.length ? el('section', {}, el('h2', {}, baslik), el('ul', {}, ...ogeler.map((o) => el('li', {}, ...[o].flat())))) : null);

  const DURUM = {
    uyuyor: 'Dosyalar paketteki özetlerle uyuşuyor.',
    uymuyor: 'DİKKAT: Paketin içeriği, özet ya da imza kaydıyla uyuşmuyor. Dosya değiştirilmiş veya bozulmuş olabilir.',
    eksik: 'Bütünlük kontrol edilemedi: pakette özet yok ya da tanınmayan bir algoritma var.',
  };
  const SATIR = { farkli: 'içerik değişmiş', yok: 'pakette yok', bilinmiyor: 'denetlenemedi' };

  function paketGoster(p) {
    const kutu = el('article');
    const durum = butunluk(p);
    kutu.append(el('p', { className: `durum ${durum}` }, DURUM[durum]));
    kutu.append(el('p', { className: 'uyari' }, el('b', {}, 'Bu araç elektronik imzayı doğrulamaz. '),
      'Belgenin gerçek olduğunu buradan anlayamazsınız; resmi işlemde kurumun doğrulama hizmetini kullanın.'));

    const alanlar = [['Konu', p.konu], ['Sayı', p.sayi], ['Tarih', tarih(p.tarih)], ['Oluşturan', p.olusturan], ['Gizlilik', p.guvenlik]];
    kutu.append(el('dl', {}, ...alanlar.filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
    if (p.dogrulama) kutu.append(el('p', {}, 'Kurumun doğrulama adresi (paketin içinde yazan; açmadan önce kontrol edin): ', p.dogrulama));

    if (p.ustYazi) {
      kutu.append(el('h2', {}, 'Üst yazı'), el('p', {}, indir(p.ustYazi.ad, p.ustYazi.veri)));
      if (pdfMi(p.ustYazi.veri)) kutu.append(el('iframe', { src: adres(p.ustYazi.veri, 'application/pdf'), title: 'Üst yazı' }));
    }

    const kalan = [...p.ekDosyalari];
    const ekler = p.ekler.map((e) => {
      const i = kalan.findIndex((d) => d.ad === e.dosyaAdi);
      const d = i >= 0 ? kalan.splice(i, 1)[0] : null;
      const ad = e.ad || e.dosyaAdi || 'Adsız ek';
      if (d) return [`${ad}: `, indir(d.ad, d.veri), ` (${boyut(d.veri.length)}${d.imzasiz ? ', imza kapsamı dışında' : ''})`];
      return `${ad} (${e.tur}${e.adres ? `: ${e.adres}` : ''})`;
    });
    ekler.push(...kalan.map((d) => [indir(d.ad, d.veri), ` (${boyut(d.veri.length)})`]));
    kutu.append(liste('Ekler', ekler) || '');

    kutu.append(liste('İlgiler', p.ilgiler.map((i) => [i.etiket && `${i.etiket}) `, [i.ad, i.sayi, gun(i.tarih)].filter(Boolean).join(', ')])) || '');
    kutu.append(liste('Dağıtım', p.dagitim.map((d) => `${d.ad} — ${[d.tur, d.ivedilik].filter(Boolean).join(', ')}`)) || '');
    kutu.append(liste('Hedefler', p.hedefler) || '');
    kutu.append(liste('İmza bilgisi (üstveride yazan)', p.imzaBilgisi.map((i) => [i.ad, i.makam, i.amac, tarih(i.tarih)].filter(Boolean).join(', '))) || '');

    const sertifikalar = p.imzalar.flatMap((s) => (s.okunamadi || !s.imzacilar.length
      ? [`${s.etiket}: okunamadı`]
      : s.imzacilar.map((i) => `${s.etiket}: ${i.ad || 'adsız sertifika'}${i.zaman ? `, ${tarih(i.zaman)}` : ''}${i.bagli === false ? ' — BU PAKETE AİT DEĞİL' : ''}`)));
    kutu.append(liste('İmza dosyasındaki sertifika adları (doğrulanmadı)', sertifikalar) || '');

    const sorunlar = p.kontroller.flatMap((k) => k.satirlar.filter((s) => SATIR[s.durum]).map((s) => `${k.etiket}: ${s.uri} — ${SATIR[s.durum]}`));
    sorunlar.push(...p.fazladan.map((a) => `${a} — özetlerin hiçbirinde yok (sonradan eklenmiş olabilir)`));
    kutu.append(liste('Uyuşmayanlar', sorunlar) || '');
    return kutu;
  }

  async function goster(bayt) {
    adresler.forEach(URL.revokeObjectURL);
    adresler = [];
    $('sonuc').replaceChildren();
    $('hata').hidden = true;
    try {
      if (bayt[0] === 0x50 && bayt[1] === 0x4b) { // ZIP
        const dosyalar = await zipOku(bayt);
        const icPaketler = [...dosyalar].filter(([a]) => /\.eyp$/i.test(a));
        if (!icPaketler.length) return $('sonuc').append(paketGoster(await eypOku(bayt)));
        for (const [, veri] of icPaketler) $('sonuc').append(paketGoster(await eypOku(veri)));
        return;
      }
      const ileti = emlOku(bayt);
      const paketler = ileti.ekler.filter((e) => /\.eyp$/i.test(e.ad));
      if (!ileti.ekler.length) throw new Error('Bu dosyada .eyp paketi ya da ek bulunamadı.');
      $('sonuc').append(el('h2', {}, 'İleti'), el('p', {}, [ileti.konu, ileti.kimden, tarih(ileti.tarih)].filter(Boolean).join(' · ')));
      for (const e of paketler) {
        try { $('sonuc').append(paketGoster(await eypOku(e.veri))); } catch (h) { $('sonuc').append(el('p', {}, `${e.ad}: ${h.message}`)); }
      }
      $('sonuc').append(liste('İletideki dosyalar', ileti.ekler.map((e) => [indir(e.ad, e.veri), ` (${boyut(e.veri.length)})`])));
    } catch (h) {
      $('hata').textContent = h.message || 'Dosya okunamadı.';
      $('hata').hidden = false;
    }
  }

  const oku = async (f) => f && goster(new Uint8Array(await f.arrayBuffer()));
  $('dosya').addEventListener('change', (o) => oku(o.target.files[0]));
  for (const tur of ['dragenter', 'dragover', 'dragleave', 'drop']) {
    document.addEventListener(tur, (o) => {
      o.preventDefault();
      $('birak').classList.toggle('ustunde', tur === 'dragenter' || tur === 'dragover');
      if (tur === 'drop') oku(o.dataTransfer.files[0]);
    });
  }
  const ornekAc = () => goster(Uint8Array.from(atob(globalThis.EypAc.ORNEK), (c) => c.charCodeAt(0)));
  $('ornek').addEventListener('click', ornekAc);
  if (location.hash === '#ornek') ornekAc();
})();
