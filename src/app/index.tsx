import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useOzet } from '../data/useOzet';
import type { KategoriKimligi, OzetHaber } from '../data/tipler';
import { HaberKarti } from '../ui/HaberKarti';
import { SonKart } from '../ui/SonKart';
import { F, KATEGORILER, R, bugunMetni, kategori, okumaSuresi, sureMetni } from '../ui/tema';

type Oge = { tur: 'haber'; haber: OzetHaber } | { tur: 'son' };

export default function Ana() {
  const { durum, yenile } = useOzet();
  const ic = useSafeAreaInsets();
  const [boyut, setBoyut] = useState({ w: 0, h: 0 });
  const [secili, setSecili] = useState<KategoriKimligi | 'tumu'>('tumu');
  const [sira, setSira] = useState(0);
  const liste = useRef<FlatList<Oge>>(null);

  const haberler = useMemo(() => {
    if (durum.tur !== 'hazir') return [];
    const hepsi = durum.ozet.haberler;
    return secili === 'tumu' ? hepsi : hepsi.filter((h) => h.kategori === secili);
  }, [durum, secili]);

  const ogeler = useMemo<Oge[]>(
    () => (haberler.length ? [...haberler.map((haber) => ({ tur: 'haber' as const, haber })), { tur: 'son' as const }] : []),
    [haberler],
  );
  const sureler = useMemo(() => haberler.map((h) => okumaSuresi(`${h.baslik} ${h.ozet}`)), [haberler]);
  const toplamSn = sureler.reduce((a, b) => a + b, 0);
  const kalanSn = sureler.slice(sira).reduce((a, b) => a + b, 0);

  const gorunurDegisti = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (typeof i === 'number') {
      setSira((onceki) => {
        if (onceki !== i) Haptics.selectionAsync().catch(() => {});
        return i;
      });
    }
  }).current;

  const kategoriSec = useCallback((k: KategoriKimligi | 'tumu') => {
    setSecili(k);
    setSira(0);
    liste.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const basaDon = useCallback(() => {
    liste.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  const ciz = useCallback(
    ({ item, index }: { item: Oge; index: number }) =>
      item.tur === 'haber' ? (
        <HaberKarti haber={item.haber} genislik={boyut.w} yukseklik={boyut.h} altBosluk={ic.bottom} ilkKart={index === 0} />
      ) : (
        <SonKart
          genislik={boyut.w}
          yukseklik={boyut.h}
          haberSayisi={haberler.length}
          toplamSn={toplamSn}
          kategoriAdi={secili === 'tumu' ? undefined : kategori(secili).ad}
          basaDon={basaDon}
        />
      ),
    [boyut, ic.bottom, haberler.length, toplamSn, secili, basaDon],
  );

  const bitti = sira >= haberler.length;

  return (
    <View style={styles.kok} onLayout={(e) => setBoyut({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {durum.tur === 'hazir' && boyut.h > 0 ? (
        <FlatList
          ref={liste}
          data={ogeler}
          keyExtractor={(o) => (o.tur === 'haber' ? o.haber.id : 'son')}
          renderItem={ciz}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          getItemLayout={(_, i) => ({ length: boyut.h, offset: boyut.h * i, index: i })}
          onViewableItemsChanged={gorunurDegisti}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
        />
      ) : (
        <Durum durum={durum.tur} yenile={yenile} />
      )}

      {/* Üst bilgi: ilerleme, tarih, kalan süre, kategoriler */}
      <View style={[styles.ust, { paddingTop: ic.top + 8 }]} pointerEvents="box-none">
        {haberler.length > 0 && (
          <View style={styles.ilerleme} pointerEvents="none">
            {haberler.map((h, i) => (
              <View key={h.id} style={[styles.parca, i <= sira - 1 || bitti ? styles.parcaDolu : i === sira ? styles.parcaSimdi : null]} />
            ))}
          </View>
        )}
        <Text style={styles.tarih}>{bugunMetni()}</Text>
        <Text style={styles.kalan}>
          {durum.tur !== 'hazir' ? 'Günün özeti' : bitti ? 'Hepsini okudun' : `${sureMetni(kalanSn)} kaldı`}
        </Text>
        {durum.tur === 'hazir' && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.kategoriler}
            style={styles.kategoriKaydir}
          >
            {[{ id: 'tumu' as const, ad: 'Tümü' }, ...KATEGORILER].map((k) => {
              const aktif = secili === k.id;
              return (
                <Pressable key={k.id} onPress={() => kategoriSec(k.id)} hitSlop={10} style={styles.kategori}>
                  <Text style={[styles.kategoriYazi, aktif && styles.kategoriAktif]}>{k.ad}</Text>
                  <View style={[styles.alti, aktif && styles.altiAktif]} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function Durum({ durum, yenile }: { durum: 'yukleniyor' | 'bekliyor' | 'hata' | 'hazir'; yenile: () => void }) {
  return (
    <View style={styles.durum}>
      {durum === 'yukleniyor' || durum === 'hazir' ? (
        <>
          <ActivityIndicator color={R.yazi} />
          <Text style={styles.durumYazi}>Günün özeti hazırlanıyor</Text>
        </>
      ) : (
        <>
          <Text style={styles.durumBaslik}>{durum === 'bekliyor' ? 'İlk özet yolda' : 'Bağlantı kurulamadı'}</Text>
          <Text style={styles.durumYazi}>
            {durum === 'bekliyor'
              ? 'Haberler toplanıyor. Birkaç dakika içinde burada olacak.'
              : 'İnternet bağlantını kontrol edip tekrar dene.'}
          </Text>
          <Pressable onPress={yenile} style={({ pressed }) => [styles.durumDugme, pressed && { opacity: 0.7 }]}>
            <Text style={styles.durumDugmeYazi}>Tekrar dene</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kok: { flex: 1, backgroundColor: R.zemin },
  ust: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  ilerleme: { flexDirection: 'row', gap: 3, paddingHorizontal: 16, alignSelf: 'stretch', marginBottom: 12 },
  parca: { flex: 1, height: 3, borderRadius: 2, backgroundColor: R.cizgi },
  parcaDolu: { backgroundColor: 'rgba(255,255,255,0.85)' },
  parcaSimdi: { backgroundColor: 'rgba(255,255,255,0.55)' },
  tarih: { fontFamily: F.kalin, fontSize: 15, color: R.yazi },
  kalan: { fontFamily: F.orta, fontSize: 12, color: R.soluk, marginTop: 2 },
  kategoriKaydir: { alignSelf: 'stretch', marginTop: 12, flexGrow: 0 },
  kategoriler: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 16 },
  kategori: { alignItems: 'center' },
  kategoriYazi: { fontFamily: F.yari, fontSize: 13, color: R.soluk },
  kategoriAktif: { fontFamily: F.cokKalin, color: R.yazi },
  alti: { width: 4, height: 4, borderRadius: 2, marginTop: 5, backgroundColor: 'transparent' },
  altiAktif: { backgroundColor: R.yazi },
  durum: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  durumBaslik: { fontFamily: F.cokKalin, fontSize: 22, color: R.yazi, textAlign: 'center', marginBottom: 8 },
  durumYazi: { fontFamily: F.orta, fontSize: 15, lineHeight: 22, color: R.soluk, textAlign: 'center', marginTop: 10 },
  durumDugme: {
    marginTop: 24,
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: R.cizgi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durumDugmeYazi: { fontFamily: F.kalin, fontSize: 15, color: R.yazi },
});
