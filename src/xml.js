'use strict';
// Paketteki XML dosyaları için küçük ayrıştırıcı. DTD işlemez, ağ kullanmaz.
// Ad alanı ön eklerini atar: <tipler:Konu> -> "Konu".
(function (kok) {
  const HAZIR = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

  function coz(metin) {
    return metin.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (tam, ad) => {
      if (ad[0] !== '#') return HAZIR[ad] ?? tam;
      const kod = ad[1] === 'x' ? parseInt(ad.slice(2), 16) : parseInt(ad.slice(1), 10);
      return kod <= 0x10ffff ? String.fromCodePoint(kod) : tam;
    });
  }

  const PARCA = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;

  function xmlOku(metin) {
    const govde = { ad: '#kok', oz: {}, cocuk: [], metin: '' };
    const yigin = [govde];
    for (const m of metin.replace(/^\uFEFF/, '').matchAll(PARCA)) {
      const ust = yigin[yigin.length - 1];
      if (m[1] !== undefined) ust.metin += m[1];
      else if (m[2] !== undefined) { if (yigin.length > 1) yigin.pop(); }
      else if (m[3] !== undefined) {
        const oz = {};
        for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
          oz[a[1].replace(/^.*:/, '')] = coz(a[2] ?? a[3]);
        }
        const dugum = { ad: m[3].replace(/^.*:/, ''), oz, cocuk: [], metin: '' };
        ust.cocuk.push(dugum);
        if (!m[5]) {
          if (yigin.length > 100) throw new Error('XML çok derin.');
          yigin.push(dugum);
        }
      } else if (m[6] !== undefined) ust.metin += coz(m[6]);
    }
    if (!govde.cocuk.length) throw new Error('XML okunamadı.');
    return govde.cocuk[0];
  }

  const bul = (d, ad) => d?.cocuk.find((c) => c.ad === ad);
  const hepsi = (d, ad) => d?.cocuk.filter((c) => c.ad === ad) ?? [];
  const yazi = (d, ...yol) => {
    for (const ad of yol) d = bul(d, ad);
    return d ? d.metin.trim() : '';
  };

  Object.assign(kok, { xmlOku, bul, hepsi, yazi });
})(typeof module === 'object' ? module.exports : (globalThis.EypAc ||= {}));
