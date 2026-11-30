// Bağımlılıksız, hafif RSS/Atom okuyucu.
// Haber sitelerinin akışlarından başlık, bağlantı, kısa açıklama, tarih ve görseli çıkarır.

export type HamHaber = {
  baslik: string;
  link: string;
  aciklama: string;
  tarih: number; // ms
  gorsel?: string;
  kaynak: string;
};

const VARLIKLAR: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—',
};

export function varlikCoz(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tam, kod: string) => {
    if (kod[0] === '#') {
      const n = kod[1] === 'x' || kod[1] === 'X' ? parseInt(kod.slice(2), 16) : parseInt(kod.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : tam;
    }
    return VARLIKLAR[kod.toLowerCase()] ?? tam;
  });
}

function cdataAc(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** HTML etiketlerini temizler, boşlukları sadeleştirir. */
export function duzMetin(s: string): string {
  let t = cdataAc(s);
  t = varlikCoz(t); // bazı akışlar HTML'i kaçışlı gönderir
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  t = varlikCoz(t);
  return t.replace(/\s+/g, ' ').trim();
}

function etiket(blok: string, ad: string): string | undefined {
  const m = blok.match(new RegExp(`<${ad}(?:\\s[^>]*)?>([\\s\\S]*?)</${ad}>`, 'i'));
  return m ? m[1] : undefined;
}

function nitelik(blok: string, ad: string, nit: string): string[] {
  const sonuc: string[] = [];
  const re = new RegExp(`<${ad}\\b([^>]*)/?>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(blok))) {
    const n = m[1].match(new RegExp(`\\b${nit}\\s*=\\s*["']([^"']+)["']`, 'i'));
    if (n) sonuc.push(varlikCoz(n[1]));
  }
  return sonuc;
}

function gorselBul(blok: string): string | undefined {
  const adaylar: string[] = [];
  // media:content / media:thumbnail
  for (const ad of ['media:content', 'media:thumbnail']) {
    const re = new RegExp(`<${ad}\\b([^>]*)/?>`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(blok))) {
      const url = m[1].match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1];
      const tur = m[1].match(/\b(?:type|medium)\s*=\s*["']([^"']+)["']/i)?.[1] ?? 'image';
      if (url && /image/i.test(tur)) adaylar.push(varlikCoz(url));
    }
  }
  // enclosure
  const enc = /<enclosure\b([^>]*)\/?>/gi;
  let e: RegExpExecArray | null;
  while ((e = enc.exec(blok))) {
    const url = e[1].match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1];
    const tur = e[1].match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
    if (url && (/image/i.test(tur) || /\.(jpe?g|png|webp)(\?|$)/i.test(url))) adaylar.push(varlikCoz(url));
  }
  // <image> veya <img> (açıklama içinde)
  const img = etiket(blok, 'image');
  if (img) {
    const u = duzMetin(etiket(img, 'url') ?? img);
    if (/^https?:\/\//.test(u)) adaylar.push(u);
  }
  const ham = varlikCoz(cdataAc(blok));
  adaylar.push(...nitelik(ham, 'img', 'src'));
  const iyi = adaylar.find((u) => /^https:\/\//.test(u)) ?? adaylar.find((u) => /^http:\/\//.test(u));
  return iyi?.replace(/^http:\/\//, 'https://');
}

export function rssCoz(xml: string, kaynak: string): HamHaber[] {
  const bloklar = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const sonuc: HamHaber[] = [];
  for (const b of bloklar) {
    const baslik = duzMetin(etiket(b, 'title') ?? '');
    let link = duzMetin(etiket(b, 'link') ?? '');
    if (!link) link = nitelik(b, 'link', 'href')[0] ?? '';
    if (!link) link = duzMetin(etiket(b, 'guid') ?? '');
    const aciklama = duzMetin(etiket(b, 'description') ?? etiket(b, 'summary') ?? etiket(b, 'content') ?? '');
    const tarihMetni = duzMetin(etiket(b, 'pubDate') ?? etiket(b, 'published') ?? etiket(b, 'updated') ?? etiket(b, 'dc:date') ?? '');
    const t = Date.parse(tarihMetni);
    if (!baslik || !/^https?:\/\//.test(link)) continue;
    sonuc.push({
      baslik,
      link,
      aciklama,
      tarih: Number.isFinite(t) ? t : Date.now(),
      gorsel: gorselBul(b),
      kaynak,
    });
  }
  return sonuc;
}
