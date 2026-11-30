export type KategoriKimligi = 'gundem' | 'ekonomi' | 'dunya' | 'spor' | 'teknoloji';

export type Kaynak = { ad: string; url: string };

export type OzetHaber = {
  id: string;
  kategori: KategoriKimligi;
  baslik: string;
  ozet: string;
  gorsel?: string;
  kaynaklar: Kaynak[];
  zaman: string; // ISO
};

export type Ozet = {
  guncelleme: string; // ISO
  haberler: OzetHaber[];
};
