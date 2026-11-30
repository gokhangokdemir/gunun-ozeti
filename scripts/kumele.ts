// Aynı olayı anlatan haberleri bir araya toplar ve önem sırasına dizer.
// Bir olayı ne kadar çok farklı kaynak veriyorsa o kadar önemlidir.

import type { HamHaber } from './rss.ts';

const DURAK = new Set(
  ('ve veya ile için bir bu şu o da de mi mı mu mü ki ne çok daha en gibi kadar sonra önce ' +
    'olan oldu olarak ise ama fakat hem ya yine artık son dakika canlı video foto galeri açıklama ' +
    'yaptı etti dedi açıkladı geldi verdi aldı göre üzerine karşı yeni ilk tüm her bin milyon')
    .split(' '),
);

export function kelimeler(s: string): Set<string> {
  const t = s
    .toLocaleLowerCase('tr-TR')
    .replace(/[’'`´]/g, ' ')
    .replace(/[^a-zçğıöşü0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((k) => k.length > 2 && !DURAK.has(k))
    // Basit kök: Türkçe ekleri kabaca budamak için ilk 6 harf
    .map((k) => k.slice(0, 6));
  return new Set(t);
}

function benzerlik(a: Set<string>, b: Set<string>): { oran: number; ortak: number } {
  let ortak = 0;
  for (const k of a) if (b.has(k)) ortak++;
  const birlesim = a.size + b.size - ortak;
  return { oran: birlesim ? ortak / birlesim : 0, ortak };
}

/** Özel isimler (büyük harfle başlayan kelimeler): yer, kişi, kurum. */
export function ozelIsimler(baslik: string): Set<string> {
  const k = baslik.match(/(?:^|\s)[A-ZÇĞİÖŞÜ][\p{L}]+/gu) ?? [];
  return new Set(k.map((w) => w.trim().toLocaleLowerCase('tr-TR').slice(0, 6)).filter((w) => !DURAK.has(w)));
}

function ayniOzneMi(a: Set<string>, b: Set<string>): boolean {
  if (!a.size || !b.size) return true;
  for (const w of a) if (b.has(w)) return true;
  return false;
}

export type Kume = {
  haberler: HamHaber[];
  kelime: Set<string>;
  puan: number;
};

export function kumele(haberler: HamHaber[]): Kume[] {
  const kumeler: Kume[] = [];
  const sirali = [...haberler].sort((a, b) => b.tarih - a.tarih);
  for (const h of sirali) {
    const k = kelimeler(h.baslik + ' ' + h.aciklama.slice(0, 120));
    const kb = kelimeler(h.baslik);
    const oi = ozelIsimler(h.baslik);
    let enIyi: Kume | undefined;
    let enIyiOran = 0;
    for (const c of kumeler) {
      if (!ayniOzneMi(oi, ozelIsimler(c.haberler[0].baslik))) continue;
      const { oran, ortak } = benzerlik(kb, kelimeler(c.haberler[0].baslik));
      const genis = benzerlik(k, c.kelime);
      const skor = Math.max(oran, genis.oran * 0.9);
      if (((oran >= 0.34 && ortak >= 2) || (ortak >= 3 && genis.oran >= 0.25)) && skor > enIyiOran) {
        enIyi = c;
        enIyiOran = skor;
      }
    }
    if (enIyi) {
      enIyi.haberler.push(h);
      for (const w of k) enIyi.kelime.add(w);
    } else {
      kumeler.push({ haberler: [h], kelime: k, puan: 0 });
    }
  }
  const simdi = Date.now();
  for (const c of kumeler) {
    const kaynakSayisi = new Set(c.haberler.map((h) => h.kaynak)).size;
    const enYeni = Math.max(...c.haberler.map((h) => h.tarih));
    const saat = Math.max(0, (simdi - enYeni) / 3_600_000);
    const gorselVar = c.haberler.some((h) => h.gorsel) ? 0.5 : 0;
    c.puan = kaynakSayisi * 2 + Math.max(0, 3 - saat / 4) + gorselVar;
  }
  return kumeler.sort((a, b) => b.puan - a.puan);
}
