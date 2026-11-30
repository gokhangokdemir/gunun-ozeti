import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import type { OzetHaber } from '../data/tipler';
import { F, R, kategori, neZaman } from './tema';

type Props = {
  haber: OzetHaber;
  genislik: number;
  yukseklik: number;
  altBosluk: number;
  ilkKart: boolean;
};

function ac(url: string) {
  WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    controlsColor: '#000000',
  }).catch(() => {});
}

export const HaberKarti = memo(function HaberKarti({ haber, genislik, yukseklik, altBosluk, ilkKart }: Props) {
  const kat = kategori(haber.kategori);
  return (
    <View style={{ width: genislik, height: yukseklik, backgroundColor: kat.koyu }}>
      {haber.gorsel ? (
        <Image source={haber.gorsel} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" />
      ) : (
        <LinearGradient colors={[kat.koyu, '#0A0C10']} style={StyleSheet.absoluteFill} />
      )}
      {/* Üstte başlık alanı, altta metin okunsun diye karartma */}
      <LinearGradient colors={['rgba(0,0,0,0.65)', 'rgba(0,0,0,0)']} style={[styles.ust, { height: yukseklik * 0.3 }]} />
      <LinearGradient
        colors={['rgba(10,12,16,0)', 'rgba(10,12,16,0.82)', 'rgba(10,12,16,0.97)']}
        locations={[0, 0.45, 1]}
        style={[styles.alt, { height: yukseklik * 0.68 }]}
      />

      <View style={[styles.icerik, { paddingBottom: altBosluk + (ilkKart ? 44 : 28) }]}>
        <View style={styles.etiket}>
          <View style={[styles.nokta, { backgroundColor: kat.renk }]} />
          <Text style={[styles.etiketYazi, { color: kat.renk }]}>{kat.ad.toLocaleUpperCase('tr-TR')}</Text>
          <Text style={styles.zaman}>·  {neZaman(haber.zaman)}</Text>
        </View>

        <Text style={styles.baslik}>{haber.baslik}</Text>
        {!!haber.ozet && <Text style={styles.ozet}>{haber.ozet}</Text>}

        <Pressable
          onPress={() => ac(haber.kaynaklar[0].url)}
          style={({ pressed }) => [styles.dugme, pressed && { opacity: 0.75 }]}
          accessibilityRole="button"
        >
          <Text style={styles.dugmeYazi}>Haberin tamamı</Text>
        </Pressable>

        <View style={styles.kaynaklar}>
          {haber.kaynaklar.slice(0, 4).map((k) => (
            <Pressable key={k.ad} onPress={() => ac(k.url)} hitSlop={8}>
              <Text style={styles.kaynak}>{k.ad}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {ilkKart && (
        <View style={[styles.ipucu, { bottom: altBosluk + 8 }]} pointerEvents="none">
          <Text style={styles.ipucuYazi}>︿</Text>
          <Text style={styles.ipucuYazi}>Sonraki için yukarı kaydır</Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  ust: { position: 'absolute', top: 0, left: 0, right: 0 },
  alt: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  icerik: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 28 },
  etiket: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  nokta: { width: 7, height: 7, borderRadius: 4, marginRight: 8 },
  etiketYazi: { fontFamily: F.kalin, fontSize: 12, letterSpacing: 1.4 },
  zaman: { fontFamily: F.orta, fontSize: 12, color: R.cokSoluk, marginLeft: 6 },
  baslik: { fontFamily: F.cokKalin, fontSize: 27, lineHeight: 33, color: R.yazi, textAlign: 'center', letterSpacing: -0.4 },
  ozet: { fontFamily: F.orta, fontSize: 17, lineHeight: 25, color: R.soluk, textAlign: 'center', marginTop: 12 },
  dugme: {
    marginTop: 22,
    paddingHorizontal: 26,
    height: 46,
    borderRadius: 23,
    backgroundColor: R.yazi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dugmeYazi: { fontFamily: F.kalin, fontSize: 15, color: '#0A0C10' },
  kaynaklar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 14 },
  kaynak: { fontFamily: F.yari, fontSize: 12, color: R.cokSoluk },
  ipucu: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  ipucuYazi: { fontFamily: F.orta, fontSize: 11, color: R.cokSoluk, lineHeight: 14 },
});
