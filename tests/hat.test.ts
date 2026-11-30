import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rssCoz, duzMetin } from '../scripts/rss.ts';
import { kumele } from '../scripts/kumele.ts';
import { sec, yedekOzet } from '../scripts/topla.ts';

const simdi = new Date().toUTCString();

const rssA = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[Merkez Bankası faizi yüzde 35'e indirdi]]></title>
<link>https://a.example/faiz</link>
<description><![CDATA[<img src="https://a.example/faiz.jpg"/> Merkez Bankası politika faizini 150 baz puan indirerek yüzde 35'e çekti. Karar piyasalarda olumlu karşılandı.]]></description>
<pubDate>${simdi}</pubDate></item>
<item><title>İstanbul'da yoğun kar yağışı bekleniyor</title>
<link>https://a.example/kar</link><description>Meteoroloji uyardı &amp; tedbir çağrısı yaptı.</description>
<enclosure url="http://a.example/kar.jpg" type="image/jpeg"/>
<pubDate>${simdi}</pubDate></item>
</channel></rss>`;

const rssB = `<rss><channel>
<item><title>Merkez Bankası faiz kararını açıkladı: yüzde 35</title>
<link>https://b.example/mb</link><description>Faiz indirimi beklentilerle uyumlu oldu.</description>
<media:content url="https://b.example/mb.jpg" medium="image"/>
<pubDate>${simdi}</pubDate></item>
</channel></rss>`;

test('RSS okunur: başlık, bağlantı, görsel, HTML temizliği', () => {
  const h = rssCoz(rssA, 'A');
  assert.equal(h.length, 2);
  assert.equal(h[0].baslik, "Merkez Bankası faizi yüzde 35'e indirdi");
  assert.equal(h[0].gorsel, 'https://a.example/faiz.jpg');
  assert.ok(!h[0].aciklama.includes('<img'));
  assert.equal(h[1].gorsel, 'https://a.example/kar.jpg'); // http → https
  assert.equal(h[1].aciklama, 'Meteoroloji uyardı & tedbir çağrısı yaptı.');
  assert.equal(rssCoz(rssB, 'B')[0].gorsel, 'https://b.example/mb.jpg');
});

test('aynı olay farklı kaynaklardan birleşir ve öne çıkar', () => {
  const k = kumele([...rssCoz(rssA, 'A'), ...rssCoz(rssB, 'B')]);
  assert.equal(k.length, 2);
  assert.equal(k[0].haberler.length, 2);
  assert.match(k[0].haberler[0].baslik, /Merkez Bankası/);
});

test('yedek özet en fazla 200 karakter ve tam cümle', () => {
  const k = kumele(rssCoz(rssA, 'A'));
  const o = yedekOzet(k.find((x) => x.haberler[0].link.endsWith('faiz'))!);
  assert.ok(o.ozet.length <= 200);
  assert.match(o.ozet, /[.!?…]$/);
});

test('bir haber iki kategoride tekrar etmez', () => {
  const k = kumele([...rssCoz(rssA, 'A'), ...rssCoz(rssB, 'B')]);
  const s = sec({ gundem: k, ekonomi: k, dunya: [], spor: [], teknoloji: [] });
  const linkler = s.flatMap((x) => x.kume.haberler.map((h) => h.link));
  assert.equal(new Set(linkler).size, linkler.length);
});

test('düz metin varlıkları çözer', () => {
  assert.equal(duzMetin('&lt;b&gt;Selam&lt;/b&gt; d&#252;nya'), 'Selam dünya');
});

test('benzer kalıplı ama farklı olaylar birleşmez', () => {
  const x = (t: string, l: string) => `<item><title>${t}</title><link>${l}</link><pubDate>${simdi}</pubDate></item>`;
  const xml = `<rss>${x("Meksika'da 6,8 büyüklüğünde deprem", 'https://a/1')}${x("Alaska'da 7,5 büyüklüğünde deprem", 'https://a/2')}</rss>`;
  assert.equal(kumele(rssCoz(xml, 'A')).length, 2);
});
