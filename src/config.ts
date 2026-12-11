// Özet İmece aktarıcısında yarım saatte bir yenilenir; ulaşılamazsa GitHub'daki "veri" dalındaki kopya okunur.
export const OZET_SUNUCU = 'https://imece-aktarici.roarteknoloji.workers.dev/v1/ozet';
export const OZET_ADRESI = 'https://raw.githubusercontent.com/gokhangokdemir/gunun-ozeti/veri/ozet.json';

// Uygulama öne geldiğinde bu süreden eskiyse özet yeniden alınır.
export const YENILEME_DK = 10;
