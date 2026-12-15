// Günün özetini kendiliğinden hazırlar.
// 1) Haber sitelerinin RSS akışlarını okur  2) aynı olayı anlatanları birleştirir
// 3) en çok kaynağın verdiği olayları seçer  4) 1-2 cümlelik özet yazar  5) ozet.json olarak kaydeder.
//
// Çalıştırma: node scripts/topla.ts [çıktı-yolu]
// ANTHROPIC_API_KEY tanımlıysa özetler yapay zekâyla yazılır; değilse kaynağın kendi kısa açıklaması kısaltılır.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { rssCoz, type HamHaber } from './rss.ts';
import { kumele, type Kume } from './kumele.ts';
import type { KategoriKimligi, Ozet, OzetHaber } from '../src/data/tipler.ts';

type Akis = { kaynak: string; url: string };

const AKISLAR: Record<KategoriKimligi, Akis[]> = {
  gundem: [
    { kaynak: 'AA', url: 'https://www.aa.com.tr/tr/rss/default?cat=guncel' },
    { kaynak: 'NTV', url: 'https://www.ntv.com.tr/gundem.rss' },
    { kaynak: 'TRT Haber', url: 'https://www.trthaber.com/gundem_articles.rss' },
    { kaynak: 'BBC Türkçe', url: 'https://feeds.bbci.co.uk/turkce/rss.xml' },
    { kaynak: 'Habertürk', url: 'https://www.haberturk.com/rss/kategori/gundem.xml' },
  ],
  ekonomi: [
    { kaynak: 'AA', url: 'https://www.aa.com.tr/tr/rss/default?cat=ekonomi' },
    { kaynak: 'NTV', url: 'https://www.ntv.com.tr/ekonomi.rss' },
    { kaynak: 'TRT Haber', url: 'https://www.trthaber.com/ekonomi_articles.rss' },
    { kaynak: 'Bloomberg HT', url: 'https://www.bloomberght.com/rss' },
    { kaynak: 'Habertürk', url: 'https://www.haberturk.com/rss/ekonomi.xml' },
  ],
  dunya: [
    { kaynak: 'AA', url: 'https://www.aa.com.tr/tr/rss/default?cat=dunya' },
    { kaynak: 'NTV', url: 'https://www.ntv.com.tr/dunya.rss' },
    { kaynak: 'TRT Haber', url: 'https://www.trthaber.com/dunya_articles.rss' },
    { kaynak: 'DW Türkçe', url: 'https://rss.dw.com/rdf/rss-tur-all' },
  ],
  spor: [
    { kaynak: 'AA', url: 'https://www.aa.com.tr/tr/rss/default?cat=spor' },
    { kaynak: 'NTV', url: 'https://www.ntv.com.tr/sporskor.rss' },
    { kaynak: 'TRT Haber', url: 'https://www.trthaber.com/spor_articles.rss' },
  ],
  teknoloji: [
    { kaynak: 'NTV', url: 'https://www.ntv.com.tr/teknoloji.rss' },
    { kaynak: 'TRT Haber', url: 'https://www.trthaber.com/bilim_teknoloji_articles.rss' },
    { kaynak: 'Webrazzi', url: 'https://webrazzi.com/feed' },
    { kaynak: 'AA', url: 'https://www.aa.com.tr/tr/rss/default?cat=bilim-teknoloji' },
  ],
};

// Kategori başına kart sayısı: toplam ~14 kart ≈ 2 dakika.
const KOTA: Record<KategoriKimligi, number> = { gundem: 4, ekonomi: 3, dunya: 3, spor: 2, teknoloji: 2 };
const SON_SAAT = 24;
const MODEL = 'claude-haiku-5-5';

/**
 * Akışı doğru karakter kümesiyle çözer. Bazı Türk siteleri UTF-8 değil Windows-1254 / ISO-8859-9 gönderiyor;
 * hepsini UTF-8 sanınca "ı, ş, ğ" bozuk karakter (�) oluyordu. Sıra: sunucunun söylediği, XML'in kendi
 * bildirdiği, olmazsa UTF-8; UTF-8 bozuk çıkarsa Türkçe kodlama.
 */
export function metneCevir(veri: Uint8Array, contentType: string | null): string {
  const bas = new TextDecoder('latin1').decode(veri.subarray(0, 300));
  const ad = (/charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ?? /encoding=["']([\w-]+)["']/i.exec(bas)?.[1] ?? 'utf-8').toLowerCase();
  const coz = (k: string) => {
    try {
      return new TextDecoder(k).decode(veri);
    } catch {
      return null;
    }
  };
  const ilk = coz(ad) ?? coz('utf-8') ?? '';
  if (!ilk.includes('\uFFFD')) return ilk;
  const tr = coz('windows-1254');
  return tr && !tr.includes('\uFFFD') ? tr : ilk;
}

async function akisOku(a: Akis): Promise<HamHaber[]> {
  try {
    const r = await fetch(a.url, {
      headers: { 'User-Agent': 'GununOzeti/0.1 (+https://github.com/gokhangokdemir/gunun-ozeti)', Accept: 'application/rss+xml, application/xml, text/xml, */*' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = metneCevir(new Uint8Array(await r.arrayBuffer()), r.headers.get('content-type'));
    const haberler = rssCoz(xml, a.kaynak);
    console.log(`  ✓ ${a.kaynak.padEnd(12)} ${String(haberler.length).padStart(3)} haber  ${a.url}`);
    return haberler;
  } catch (e) {
    console.log(`  ✗ ${a.kaynak.padEnd(12)} okunamadı (${(e as Error).message})  ${a.url}`);
    return [];
  }
}

/** Yapay zekâ yoksa: kaynağın kendi açıklamasından ilk bir-iki cümle. */
export function yedekOzet(k: Kume): { baslik: string; ozet: string } {
  // Başlık ve özet aynı haberden gelsin: önce açıklaması dolu ilk haber
  const enIyi = k.haberler.find((h) => h.aciklama.length > 40 && h.aciklama !== h.baslik) ?? k.haberler[0];
  const baslik = enIyi.baslik.replace(/\s*[-|–]\s*(son dakika|video|foto).*$/i, '').trim();
  let metin = enIyi.aciklama && enIyi.aciklama !== enIyi.baslik ? enIyi.aciklama : '';
  const cumleler = metin.match(/[^.!?…]+[.!?…]+/g) ?? (metin ? [metin] : []);
  let ozet = '';
  for (const c of cumleler) {
    if ((ozet + c).length > 200) break;
    ozet += c;
    if (ozet.length > 90) break;
  }
  ozet = ozet.trim();
  if (!ozet && metin) ozet = metin.slice(0, 190).replace(/\s+\S*$/, '') + '…';
  return { baslik, ozet };
}

type YzSonuc = { id: string; baslik: string; ozet: string };

async function yapayZekaOzet(secilenler: { id: string; kume: Kume }[]): Promise<Map<string, YzSonuc>> {
  const anahtar = process.env.ANTHROPIC_API_KEY;
  // Anahtar yoksa: GitHub'ın kendi ücretsiz modelleri (Actions'ın kendi jetonuyla; ek hesap, anahtar ya da ödeme yok)
  const ghJeton = process.env.GITHUB_TOKEN;
  const sonuc = new Map<string, YzSonuc>();
  if (!anahtar && !ghJeton) {
    console.log('Yapay zekâ yok: kaynakların kısa açıklamaları kullanılacak.');
    return sonuc;
  }
  const girdi = secilenler.map(({ id, kume }) => ({
    id,
    kaynaklar: kume.haberler.slice(0, 5).map((h) => ({ kaynak: h.kaynak, baslik: h.baslik, aciklama: h.aciklama.slice(0, 600) })),
  }));
  const istem = `Sen kısa ve tarafsız bir haber editörüsün. Aşağıdaki her olay için, verilen kaynak metinlerine dayanarak Türkçe yaz:
- "baslik": en fazla 8 kelimelik, merak uyandıran ama abartısız başlık
- "ozet": 1-2 cümle, en fazla 190 karakter. Ne oldu, kim, nerede; gerekiyorsa neden önemli.
Kurallar: Sadece kaynaklarda yazan bilgileri kullan, yorum ve görüş ekleme. Kaynak cümlelerini kopyalama, kendi cümlelerinle yaz. Taraf tutma, duygusal dil kullanma.
Sadece JSON dizi döndür: [{"id":"...","baslik":"...","ozet":"..."}]

Olaylar:
${JSON.stringify(girdi)}`;
  try {
    let metin = '';
    if (anahtar) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': anahtar, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: MODEL, max_tokens: 8000, messages: [{ role: 'user', content: istem }] }),
        signal: AbortSignal.timeout(90_000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      const j = (await r.json()) as { content: { type: string; text?: string }[]; stop_reason?: string };
      metin = j.content.map((c) => c.text ?? '').join('');
      console.log(`Model yanıtı: ${j.stop_reason} · ${metin.length} karakter · ${metin.slice(0, 80).replace(/\s+/g, ' ')}`);
    } else {
      metin = await githubModeli(ghJeton!, istem);
    }
    const dizi = JSON.parse(metin.slice(metin.indexOf('['), metin.lastIndexOf(']') + 1)) as YzSonuc[];
    for (const s of dizi) if (s.id && s.baslik && s.ozet) sonuc.set(s.id, s);
    console.log(`Yapay zekâ ${sonuc.size} özet yazdı.`);
  } catch (e) {
    console.log(`Yapay zekâ özeti alınamadı, yedek özet kullanılacak: ${(e as Error).message}`);
  }
  return sonuc;
}

/** GitHub Models (ücretsiz katman): sırayla dener, ilk yanıt veren model kullanılır. */
async function githubModeli(jeton: string, istem: string): Promise<string> {
  let son = '';
  for (const model of ['openai/gpt-4.1-mini', 'openai/gpt-4o-mini', 'meta/llama-3.3-70b-instruct']) {
    try {
      const r = await fetch('https://models.github.ai/inference/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}`, accept: 'application/vnd.github+json' },
        body: JSON.stringify({ model, max_tokens: 4000, temperature: 0.3, messages: [{ role: 'user', content: istem }] }),
        signal: AbortSignal.timeout(90_000),
      });
      if (!r.ok) {
        son = `${model}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}`;
        console.log(son);
        continue;
      }
      const ham = await r.text();
      let j: { choices?: { message?: { content?: string } }[] };
      try {
        j = JSON.parse(ham) as typeof j;
      } catch {
        son = `${model}: JSON değil (${r.status} ${r.url}): ${ham.slice(0, 160)}`;
        console.log(son);
        continue;
      }
      const t = j.choices?.[0]?.message?.content ?? '';
      if (t.includes('[')) {
        console.log(`GitHub modeli: ${model}`);
        return t;
      }
      son = `${model}: yanıt dizi değil: ${t.slice(0, 120)}`;
      console.log(son);
    } catch (e) {
      son = `${model}: ${(e as Error).message}`;
    }
  }
  throw new Error(son || 'GitHub modeli yanıt vermedi');
}

export function sec(kategoriKumeleri: Record<KategoriKimligi, Kume[]>): { id: string; kategori: KategoriKimligi; kume: Kume }[] {
  const secilen: { id: string; kategori: KategoriKimligi; kume: Kume }[] = [];
  const kullanilan = new Set<string>();
  for (const kat of Object.keys(KOTA) as KategoriKimligi[]) {
    let adet = 0;
    for (const k of kategoriKumeleri[kat] ?? []) {
      if (adet >= KOTA[kat]) break;
      // Aynı haber başka kategoride zaten seçildiyse atla
      if (k.haberler.some((h) => kullanilan.has(h.link))) continue;
      const id = createHash('sha1').update(k.haberler.map((h) => h.link).sort()[0]).digest('hex').slice(0, 12);
      secilen.push({ id, kategori: kat, kume: k });
      k.haberler.forEach((h) => kullanilan.add(h.link));
      adet++;
    }
  }
  return secilen;
}

async function ana() {
  const cikti = process.argv[2] ?? 'veri/ozet.json';
  const sinir = Date.now() - SON_SAAT * 3_600_000;
  const kategoriKumeleri = {} as Record<KategoriKimligi, Kume[]>;
  let toplam = 0;
  for (const [kat, akislar] of Object.entries(AKISLAR) as [KategoriKimligi, Akis[]][]) {
    console.log(`\n${kat.toUpperCase()}`);
    const hepsi = (await Promise.all(akislar.map(akisOku))).flat().filter((h) => h.tarih >= sinir && h.tarih <= Date.now() + 3_600_000);
    toplam += hepsi.length;
    kategoriKumeleri[kat] = kumele(hepsi);
  }
  if (toplam === 0) {
    console.log('\nHiç haber okunamadı; eski özet korunuyor.');
    return;
  }
  const secilenler = sec(kategoriKumeleri);
  const yz = await yapayZekaOzet(secilenler);

  // son güvenlik: yine de bozuk karakterli metin kalırsa o haber gösterilmez
  const temiz = (h: OzetHaber) => !`${h.baslik}${h.ozet}`.includes('\uFFFD');
  const haberler: OzetHaber[] = secilenler.map(({ id, kategori, kume }) => {
    const yedek = yedekOzet(kume);
    const y = yz.get(id);
    const kaynaklar = new Map<string, string>();
    for (const h of kume.haberler) if (!kaynaklar.has(h.kaynak)) kaynaklar.set(h.kaynak, h.link);
    return {
      id,
      kategori,
      baslik: y?.baslik ?? yedek.baslik,
      ozet: y?.ozet ?? yedek.ozet,
      gorsel: kume.haberler.find((h) => h.gorsel)?.gorsel,
      kaynaklar: [...kaynaklar].map(([ad, url]) => ({ ad, url })),
      zaman: new Date(Math.max(...kume.haberler.map((h) => h.tarih))).toISOString(),
    };
  });

  const ozet: Ozet = { guncelleme: new Date().toISOString(), haberler: haberler.filter(temiz) };
  mkdirSync(dirname(cikti), { recursive: true });
  let eski = '';
  try { eski = readFileSync(cikti, 'utf8'); } catch {}
  const yeni = JSON.stringify(ozet, null, 1);
  writeFileSync(cikti, yeni);
  console.log(`\n${haberler.length} haber yazıldı → ${cikti}${eski ? '' : ' (ilk kez)'}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  ana().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
