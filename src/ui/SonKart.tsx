import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { F, R, sureMetni } from './tema';

type Props = {
  genislik: number;
  yukseklik: number;
  haberSayisi: number;
  toplamSn: number;
  kategoriAdi?: string;
  basaDon: () => void;
};

export function SonKart({ genislik, yukseklik, haberSayisi, toplamSn, kategoriAdi, basaDon }: Props) {
  return (
    <View style={{ width: genislik, height: yukseklik }}>
      <LinearGradient colors={['#13202B', '#0A0C10']} style={StyleSheet.absoluteFill} />
      <View style={styles.orta}>
        <View style={styles.daire}>
          <Text style={styles.tik}>✓</Text>
        </View>
        <Text style={styles.baslik}>{kategoriAdi ? `${kategoriAdi} tamam` : 'Günü yakaladın'}</Text>
        <Text style={styles.alt}>
          {haberSayisi} haber · {sureMetni(toplamSn)}
        </Text>
        <Text style={styles.not}>Yeni gelişmeler oldukça özet kendiliğinden yenilenir.</Text>
        <Pressable onPress={basaDon} style={({ pressed }) => [styles.dugme, pressed && { opacity: 0.7 }]}>
          <Text style={styles.dugmeYazi}>Baştan başla</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  daire: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: '#3FDDA0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  tik: { fontSize: 38, color: '#3FDDA0', fontFamily: F.kalin },
  baslik: { fontFamily: F.cokKalin, fontSize: 30, color: R.yazi, textAlign: 'center' },
  alt: { fontFamily: F.yari, fontSize: 16, color: R.soluk, marginTop: 8 },
  not: { fontFamily: F.orta, fontSize: 14, lineHeight: 20, color: R.cokSoluk, textAlign: 'center', marginTop: 18 },
  dugme: {
    marginTop: 30,
    height: 46,
    paddingHorizontal: 26,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: R.cizgi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dugmeYazi: { fontFamily: F.kalin, fontSize: 15, color: R.yazi },
});
