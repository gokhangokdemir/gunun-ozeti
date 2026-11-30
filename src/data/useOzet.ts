import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { OZET_ADRESI, YENILEME_DK } from '../config';
import type { Ozet } from './tipler';

export type OzetDurumu =
  | { tur: 'yukleniyor' }
  | { tur: 'hazir'; ozet: Ozet }
  | { tur: 'bekliyor' } // ilk özet henüz üretilmedi
  | { tur: 'hata' };

export function useOzet() {
  const [durum, setDurum] = useState<OzetDurumu>({ tur: 'yukleniyor' });
  const sonAlma = useRef(0);
  const elde = useRef<Ozet | null>(null);

  const al = useCallback(async () => {
    sonAlma.current = Date.now();
    if (!elde.current) setDurum({ tur: 'yukleniyor' });
    try {
      // Önbelleği 5 dakikada bir aşmak için küçük bir ek
      const r = await fetch(`${OZET_ADRESI}?v=${Math.floor(Date.now() / 300_000)}`);
      if (r.status === 404) {
        if (!elde.current) setDurum({ tur: 'bekliyor' });
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const ozet = (await r.json()) as Ozet;
      if (elde.current?.guncelleme === ozet.guncelleme) return;
      elde.current = ozet;
      setDurum({ tur: 'hazir', ozet });
    } catch {
      if (!elde.current) setDurum({ tur: 'hata' });
    }
  }, []);

  useEffect(() => {
    al();
    const abone = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - sonAlma.current > YENILEME_DK * 60_000) al();
    });
    return () => abone.remove();
  }, [al]);

  return { durum, yenile: al };
}
