import type { KategoriKimligi } from '../data/tipler';

export const R = {
  zemin: '#0A0C10',
  yazi: '#FFFFFF',
  soluk: 'rgba(255,255,255,0.72)',
  cokSoluk: 'rgba(255,255,255,0.45)',
  cizgi: 'rgba(255,255,255,0.22)',
  cam: 'rgba(255,255,255,0.14)',
};

export const F = {
  normal: 'PlusJakartaSans_400Regular',
  orta: 'PlusJakartaSans_500Medium',
  yari: 'PlusJakartaSans_600SemiBold',
  kalin: 'PlusJakartaSans_700Bold',
  cokKalin: 'PlusJakartaSans_800ExtraBold',
};

export const KATEGORILER: { id: KategoriKimligi; ad: string; renk: string; koyu: string }[] = [
  { id: 'gundem', ad: 'Gündem', renk: '#FF7A59', koyu: '#3A1710' },
  { id: 'ekonomi', ad: 'Ekonomi', renk: '#F5BE45', koyu: '#3A2C0C' },
  { id: 'dunya', ad: 'Dünya', renk: '#5AAEFF', koyu: '#0D2440' },
  { id: 'spor', ad: 'Spor', renk: '#3FDDA0', koyu: '#0C3324' },
  { id: 'teknoloji', ad: 'Teknoloji', renk: '#B497FF', koyu: '#241A45' },
];

export function kategori(id: KategoriKimligi) {
  return KATEGORILER.find((k) => k.id === id) ?? KATEGORILER[0];
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export function bugunMetni(d = new Date()): string {
  return `${d.getDate()} ${AYLAR[d.getMonth()]} ${GUNLER[d.getDay()]}`;
}

export function neZaman(iso: string): string {
  const fark = Math.max(0, Date.now() - Date.parse(iso)) / 60_000;
  if (fark < 2) return 'şimdi';
  if (fark < 60) return `${Math.round(fark)} dk önce`;
  const saat = Math.round(fark / 60);
  if (saat < 24) return `${saat} sa önce`;
  return 'dün';
}

/** Bir kartın okunma süresi (saniye). */
export function okumaSuresi(metin: string): number {
  const kelime = metin.trim().split(/\s+/).length;
  return Math.min(14, Math.max(6, Math.round(kelime / 2.6)));
}

export function sureMetni(sn: number): string {
  if (sn <= 0) return 'bitti';
  if (sn < 60) return `${sn} sn`;
  const dk = Math.floor(sn / 60);
  const kalan = sn % 60;
  return kalan >= 30 ? `${dk} dk ${kalan} sn` : `${dk} dk`;
}
