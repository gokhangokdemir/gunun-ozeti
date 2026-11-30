# Günün Özeti

**Günü 2 dakikada yakala.**

Günün en önemli haberleri tam ekran, görselli kartlarda; her biri 1-2 cümle.
Yukarı kaydırdıkça ilerlersin, bittiğinde "Günü yakaladın" der. Sonsuz akış yok.

## Nasıl çalışıyor?

| Parça | Ne yapıyor |
| --- | --- |
| `scripts/topla.ts` | AA, NTV, TRT Haber, BBC Türkçe, DW Türkçe, Habertürk, Bloomberg HT ve Webrazzi akışlarını okur. Aynı olayı veren haberleri birleştirir; en çok kaynağın verdiği olayları seçer (Gündem 4, Ekonomi 3, Dünya 3, Spor 2, Teknoloji 2). |
| Özet | `ANTHROPIC_API_KEY` tanımlıysa yapay zekâ tarafsız 1-2 cümle yazar; değilse kaynağın kısa açıklaması kısaltılır. |
| `.github/workflows/ozet.yml` | Her saat kendiliğinden çalışır, sonucu `veri` dalına `ozet.json` olarak koyar. |
| Uygulama | Özeti `veri` dalından okur; uygulama öne gelince yeniler. |
| `.eas/workflows/expo-go.yml` | `main` dalına her güncellemede Expo Go deneme sürümünü yayınlar. |

## Komutlar

```bash
npm install
npm test               # haber hattı testleri
npm run typecheck
node --experimental-strip-types scripts/topla.ts /tmp/ozet.json   # özeti elle üret
```
