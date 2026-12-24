'use strict';
// Küçük ZIP okuyucu: merkezi dizini okur, "stored" ve "deflate" girişleri açar.
(function (kok) {
  const EN_BUYUK = 200 * 1024 * 1024; // bir paketten açılacak toplam bayt sınırı

  function u16(b, i) { return b[i] | (b[i + 1] << 8); }
  function u32(b, i) { return (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0; }

  async function sisir(veri, sinir) {
    const akis = new Blob([veri]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const okuyucu = akis.getReader();
    const parcalar = [];
    let toplam = 0;
    for (;;) {
      const { done, value } = await okuyucu.read();
      if (done) break;
      toplam += value.length;
      if (toplam > sinir) {
        await okuyucu.cancel();
        throw new Error('Paket açıldığında çok büyüyor, okunmadı.');
      }
      parcalar.push(value);
    }
    const cikti = new Uint8Array(toplam);
    let konum = 0;
    for (const p of parcalar) { cikti.set(p, konum); konum += p.length; }
    return cikti;
  }

  async function zipOku(bayt) {
    let son = -1;
    for (let i = bayt.length - 22; i >= 0 && i >= bayt.length - 22 - 65535; i--) {
      if (u32(bayt, i) === 0x06054b50) { son = i; break; }
    }
    if (son < 0) throw new Error('Bu dosya bir ZIP paketi değil.');
    const adet = u16(bayt, son + 10);
    let konum = u32(bayt, son + 16);
    const dosyalar = new Map();
    let toplam = 0;
    for (let n = 0; n < adet; n++) {
      if (u32(bayt, konum) !== 0x02014b50) throw new Error('ZIP dizini bozuk.');
      const bayrak = u16(bayt, konum + 8);
      const yontem = u16(bayt, konum + 10);
      const sikisik = u32(bayt, konum + 20);
      const adBoy = u16(bayt, konum + 28);
      const ekBoy = u16(bayt, konum + 30);
      const notBoy = u16(bayt, konum + 32);
      const yerel = u32(bayt, konum + 42);
      const ad = new TextDecoder().decode(bayt.subarray(konum + 46, konum + 46 + adBoy));
      konum += 46 + adBoy + ekBoy + notBoy;
      if (ad.endsWith('/')) continue;
      if (bayrak & 1) throw new Error('Paket parolayla şifrelenmiş.');
      if (u32(bayt, yerel) !== 0x04034b50) throw new Error('ZIP girişi bozuk: ' + ad);
      const bas = yerel + 30 + u16(bayt, yerel + 26) + u16(bayt, yerel + 28);
      const veri = bayt.subarray(bas, bas + sikisik);
      if (veri.length !== sikisik) throw new Error('Paket yarım inmiş görünüyor.');
      let icerik;
      if (yontem === 0) icerik = veri.slice();
      else if (yontem === 8) icerik = await sisir(veri, EN_BUYUK - toplam);
      else throw new Error('Desteklenmeyen sıkıştırma yöntemi: ' + yontem);
      toplam += icerik.length;
      if (toplam > EN_BUYUK) throw new Error('Paket açıldığında çok büyüyor, okunmadı.');
      if (dosyalar.has(ad)) throw new Error('Pakette aynı adlı iki dosya var: ' + ad);
      dosyalar.set(ad, icerik);
    }
    return dosyalar;
  }

  kok.zipOku = zipOku;
})(typeof module === 'object' ? module.exports : (globalThis.EypAc ||= {}));
