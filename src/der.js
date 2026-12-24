'use strict';
// CAdES (CMS SignedData) içinden imzacı adını, imza zamanını ve imzalanan özeti okur.
// İmzayı ya da sertifika zincirini DOĞRULAMAZ.
(function (kok) {
  function dugum(b, i, derinlik = 0) {
    if (derinlik > 40 || i + 2 > b.length) throw new Error('DER bozuk');
    const etiket = b[i];
    let k = i + 1;
    if ((etiket & 0x1f) === 0x1f) { while (b[k] & 0x80) k++; k++; }
    let boy = b[k++];
    const cocuk = [];
    if (boy === 0x80) { // belirsiz uzunluk (BER)
      const bas = k;
      while (!(b[k] === 0 && b[k + 1] === 0)) {
        const c = dugum(b, k, derinlik + 1);
        cocuk.push(c);
        k = c.son;
      }
      return { etiket, cocuk, ham: b.subarray(i, k + 2), icerik: b.subarray(bas, k), son: k + 2 };
    }
    if (boy & 0x80) {
      let n = boy & 0x7f;
      if (n > 4) throw new Error('DER bozuk');
      boy = 0;
      while (n--) boy = boy * 256 + b[k++];
    }
    const son = k + boy;
    if (son > b.length) throw new Error('DER yarım');
    if (etiket & 0x20) {
      for (let j = k; j < son;) {
        const c = dugum(b, j, derinlik + 1);
        cocuk.push(c);
        j = c.son;
      }
    }
    return { etiket, cocuk, ham: b.subarray(i, son), icerik: b.subarray(k, son), son };
  }

  const onalti = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

  function oid(d) {
    const parca = [];
    let v = 0;
    for (const x of d.icerik) {
      v = v * 128 + (x & 0x7f);
      if (!(x & 0x80)) { parca.push(v); v = 0; }
    }
    const ilk = Math.min(2, Math.floor(parca[0] / 40));
    return [ilk, parca[0] - ilk * 40, ...parca.slice(1)].join('.');
  }

  function dize(d) {
    if (d.etiket === 0x1e) return new TextDecoder('utf-16be').decode(d.icerik); // BMPString
    return new TextDecoder().decode(d.icerik);
  }

  // OCTET STRING parçalı (yapılı) olabilir.
  const sekizli = (d) => {
    if (!(d.etiket & 0x20)) return d.icerik;
    const p = d.cocuk.map(sekizli);
    const c = new Uint8Array(p.reduce((t, x) => t + x.length, 0));
    let k = 0;
    for (const x of p) { c.set(x, k); k += x.length; }
    return c;
  };

  function imzaliVeri(bayt) {
    const dis = dugum(bayt, 0);
    if (oid(dis.cocuk[0]) !== '1.2.840.113549.1.7.2') throw new Error('CMS SignedData değil');
    return dis.cocuk[1].cocuk[0];
  }

  function sertifika(d) {
    const tbs = d.cocuk[0].cocuk;
    const k = tbs[0].etiket === 0xa0 ? 1 : 0;
    let ad = '';
    for (const rdn of tbs[k + 4].cocuk) {
      for (const cift of rdn.cocuk) {
        if (oid(cift.cocuk[0]) === '2.5.4.3') ad = dize(cift.cocuk[1]);
      }
    }
    return { seri: onalti(tbs[k].icerik), veren: onalti(tbs[k + 2].ham), ad };
  }

  function zaman(d) {
    let s = dize(d);
    if (d.etiket === 0x17) s = (s < '50' ? '20' : '19') + s; // UTCTime
    const m = s.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/);
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}Z` : '';
  }

  const OZET_OID = {
    '1.3.14.3.2.26': 'SHA-1',
    '2.16.840.1.101.3.4.2.1': 'SHA-256',
    '2.16.840.1.101.3.4.2.2': 'SHA-384',
    '2.16.840.1.101.3.4.2.3': 'SHA-512',
  };

  function imzalariOku(bayt) {
    const sd = imzaliVeri(bayt);
    const sertifikalar = [];
    for (const d of sd.cocuk) {
      if (d.etiket === 0xa0) {
        for (const c of d.cocuk) if (c.etiket === 0x30) sertifikalar.push(sertifika(c));
      }
    }
    const imzacilar = sd.cocuk[sd.cocuk.length - 1].cocuk;
    return imzacilar.map((si) => {
      const [, kimlik, ozetAlg, sonraki] = si.cocuk;
      const sonuc = { ad: '', zaman: '', ozetAlgoritmasi: OZET_OID[oid(ozetAlg.cocuk[0])] ?? '', ozet: null };
      if (kimlik.etiket === 0x30) { // issuerAndSerialNumber
        const veren = onalti(kimlik.cocuk[0].ham);
        const seri = onalti(kimlik.cocuk[1].icerik);
        sonuc.ad = sertifikalar.find((s) => s.seri === seri && s.veren === veren)?.ad ?? '';
      } else if (sertifikalar.length === 1) {
        sonuc.ad = sertifikalar[0].ad;
      }
      if (sonraki?.etiket === 0xa0) {
        for (const oz of sonraki.cocuk) {
          const tur = oid(oz.cocuk[0]);
          const deger = oz.cocuk[1].cocuk[0];
          if (tur === '1.2.840.113549.1.9.4') sonuc.ozet = sekizli(deger);
          if (tur === '1.2.840.113549.1.9.5') sonuc.zaman = zaman(deger);
        }
      }
      return sonuc;
    });
  }

  // İmzalı e-postalarda (smime.p7m) sarılı içeriği çıkarır.
  function sarilanIcerik(bayt) {
    const kapsul = imzaliVeri(bayt).cocuk[2];
    if (!kapsul.cocuk[1]) throw new Error('İmzalı ileti içinde içerik yok.');
    return sekizli(kapsul.cocuk[1].cocuk[0]);
  }

  Object.assign(kok, { imzalariOku, sarilanIcerik });
})(typeof module === 'object' ? module.exports : (globalThis.EypAc ||= {}));
