'use strict';
// KEP / e-posta (.eml) içindeki ekleri çıkarır. Başlıklar ve gövde bayt olarak işlenir.
(function (kok) {
  const sarilanIcerik = typeof require === 'function' ? require('./der.js').sarilanIcerik : null;

  const latin1 = (b) => {
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return s;
  };
  const baytlar = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

  function coz(bayt, karakterSeti) {
    try { return new TextDecoder(karakterSeti || 'utf-8').decode(bayt); }
    catch { return new TextDecoder().decode(bayt); }
  }

  const qp = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

  // RFC 2047: =?UTF-8?B?...?=
  function baslikCoz(s) {
    return coz(baytlar(s), 'utf-8')
      .replace(/(\?=)\s+(=\?)/g, '$1$2')
      .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bBqQ])\?([^?]*)\?=/g, (tam, set, tur, veri) => {
        try {
          const ham = tur.toLowerCase() === 'b' ? atob(veri) : qp(veri.replace(/_/g, ' '));
          return coz(baytlar(ham), set);
        } catch { return tam; }
      });
  }

  function degistirgeler(deger) {
    const sonuc = {};
    const devam = {};
    for (const m of deger.matchAll(/;\s*([^=\s;]+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]*))/g)) {
      const ad = m[1].toLowerCase();
      const v = m[2] !== undefined ? m[2].replace(/\\(.)/g, '$1') : m[3].trim();
      const p = ad.match(/^([^*]+)(?:\*(\d+))?(\*)?$/); // RFC 2231
      if (p && (p[2] !== undefined || p[3])) {
        (devam[p[1]] ||= [])[Number(p[2] ?? 0)] = { v, kodlu: !!p[3] };
      } else sonuc[ad] = baslikCoz(v);
    }
    for (const [ad, parcalar] of Object.entries(devam)) {
      let set = 'utf-8';
      let ham = '';
      parcalar.forEach((p, i) => {
        if (!p) return;
        let v = p.v;
        if (p.kodlu) {
          const m = i === 0 && v.match(/^([^']*)'[^']*'(.*)$/);
          if (m) { set = m[1] || set; v = m[2]; }
          v = v.replace(/%([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        }
        ham += v;
      });
      sonuc[ad] = coz(baytlar(ham), set);
    }
    return sonuc;
  }

  function bol(metin) {
    const m = metin.match(/\r?\n\r?\n/);
    const bas = m ? metin.slice(0, m.index) : metin;
    const govde = m ? metin.slice(m.index + m[0].length) : '';
    const basliklar = {};
    for (const satir of bas.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
      const i = satir.indexOf(':');
      if (i > 0) basliklar[satir.slice(0, i).trim().toLowerCase()] ??= satir.slice(i + 1).trim();
    }
    return { basliklar, govde };
  }

  function gez(metin, ekler, sar, derinlik) {
    if (derinlik > 10) return;
    const { basliklar, govde } = bol(metin);
    const turSatiri = basliklar['content-type'] || 'text/plain';
    const tur = turSatiri.split(';')[0].trim().toLowerCase();
    const p = degistirgeler(turSatiri);
    if (tur.startsWith('multipart/') && p.boundary) {
      const sinir = p.boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parcalar = ('\r\n' + govde).split(new RegExp(`\\r?\\n--${sinir}(?=--|[ \\t]*\\r?\\n|[ \\t]*$)`));
      for (const parca of parcalar.slice(1)) {
        if (parca.startsWith('--')) break;
        gez(parca.replace(/^[ \t]*\r?\n/, ''), ekler, sar, derinlik + 1);
      }
      return;
    }
    const kodlama = (basliklar['content-transfer-encoding'] || '').toLowerCase();
    let ham = govde;
    if (kodlama === 'base64') {
      try { ham = atob(govde.replace(/[^A-Za-z0-9+/=]/g, '')); } catch { return; }
    } else if (kodlama === 'quoted-printable') ham = qp(govde);

    if (tur === 'message/rfc822') return gez(ham, ekler, sar, derinlik + 1);
    const ad = degistirgeler(basliklar['content-disposition'] || '').filename || p.name || '';
    if (/pkcs7-mime/.test(tur) && p['smime-type'] !== 'enveloped-data') {
      try { return gez(latin1(sar(baytlar(ham))), ekler, sar, derinlik + 1); } catch { /* ek olarak kalsın */ }
    }
    if (ad) ekler.push({ ad, veri: baytlar(ham), tur });
  }

  function emlOku(bayt, sar = sarilanIcerik || kok.sarilanIcerik) {
    const metin = latin1(bayt);
    const { basliklar } = bol(metin);
    const ekler = [];
    gez(metin, ekler, sar, 0);
    return {
      konu: baslikCoz(basliklar.subject || ''),
      kimden: baslikCoz(basliklar.from || ''),
      tarih: basliklar.date || '',
      ekler,
    };
  }

  kok.emlOku = emlOku;
})(typeof module === 'object' ? module.exports : (globalThis.EypAc ||= {}));
