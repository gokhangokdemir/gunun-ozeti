"""Günün özetinden dikey (1080x1920) YouTube Short üretir.

Kullanım: python shorts/uret.py ozet.json cikti.mp4 [ses-modeli.onnx]
Ses modeli verilmezse (veya piper kurulu değilse) sessiz deneme videosu üretilir.
"""
import json, math, os, random, re, subprocess, sys, tempfile, wave
from datetime import datetime, timezone, timedelta
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1080, 1920, 30
KOK = os.path.dirname(os.path.abspath(__file__))
FONT = {k: os.path.join(KOK, 'fonts', f'PlusJakartaSans_{k}.ttf') for k in ('500Medium', '700Bold', '800ExtraBold')}
ZEMIN = (10, 12, 16)
KATEGORI = {
    'gundem': ('Gündem', (255, 122, 89)),
    'ekonomi': ('Ekonomi', (245, 190, 69)),
    'dunya': ('Dünya', (90, 174, 255)),
    'spor': ('Spor', (63, 221, 160)),
    'teknoloji': ('Teknoloji', (180, 151, 255)),
}
AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']


def f(ad, boyut):
    return ImageFont.truetype(FONT[ad], boyut)


def ust(s):
    return s.replace('i', 'İ').replace('ı', 'I').upper()


# ---------------------------------------------------------------- içerik

def sec(ozet, adet=5):
    """Kategorilere yayılmış en önemli haberler: 2 gündem, ekonomi, dünya, spor/teknoloji."""
    hab = ozet['haberler']
    plan = ['gundem', 'gundem', 'ekonomi', 'dunya', 'spor|teknoloji']
    secilen = []
    for p in plan:
        for h in hab:
            if h['kategori'] in p.split('|') and h not in secilen:
                secilen.append(h)
                break
    return secilen[:adet]


def ilk_cumle(s, sinir=150):
    c = re.match(r'(.+?[.!?…])(\s|$)', s)
    t = c.group(1) if c else s
    if len(t) > sinir:
        t = t[:sinir].rsplit(' ', 1)[0] + '…'
    return t


def konusma(h):
    baslik = h['baslik'].rstrip('.')
    ozet = ilk_cumle(h.get('ozet', ''))
    # Özet başlığı tekrar ediyorsa sadece başlık okunur
    if ozet and ozet[:30].lower() != baslik[:30].lower():
        return f'{baslik}. {ozet}'
    return f'{baslik}.'


# ---------------------------------------------------------------- ses

ORAN = 22050


def sessizlik(sn):
    return b'\x00\x00' * int(sn * ORAN)


def seslendir(ses, metin):
    """PCM 16-bit mono (ORAN Hz) döndürür."""
    if ses is None:
        return sessizlik(max(2.2, len(metin.split()) / 2.6))
    import io, numpy as np  # noqa
    tampon = io.BytesIO()
    with wave.open(tampon, 'wb') as wf:
        if hasattr(ses, 'synthesize_wav'):
            ses.synthesize_wav(metin, wf)
        else:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(ses.config.sample_rate)
            ses.synthesize(metin, wf)
    tampon.seek(0)
    with wave.open(tampon) as r:
        oran = r.getframerate()
        veri = r.readframes(r.getnframes())
    if oran != ORAN:  # basit yeniden örnekleme
        import numpy as np
        a = np.frombuffer(veri, dtype=np.int16)
        x = np.linspace(0, len(a) - 1, int(len(a) * ORAN / oran))
        veri = np.interp(x, np.arange(len(a)), a).astype(np.int16).tobytes()
    return veri


def ses_yukle(model):
    if not model or not os.path.exists(model):
        return None
    try:
        from piper import PiperVoice
        return PiperVoice.load(model)
    except Exception as e:  # noqa
        print('Ses modeli yüklenemedi, sessiz deneme:', e)
        return None


# ---------------------------------------------------------------- çizim yardımcıları

def sar(metin, font, genislik):
    satirlar, satir = [], ''
    for k in metin.split():
        dene = f'{satir} {k}'.strip()
        if font.getlength(dene) <= genislik:
            satir = dene
        else:
            if satir:
                satirlar.append(satir)
            satir = k
    if satir:
        satirlar.append(satir)
    return satirlar


def ortali_metin(ciz, y, satirlar, font, renk, aralik):
    # Taban çizgisine hizalanır: İ, Ü gibi harfler satır aralığını bozmaz
    taban = y + font.getmetrics()[0]
    for s in satirlar:
        ciz.text((W / 2, taban), s, font=font, fill=renk, anchor='ms')
        taban += aralik
    return taban


def parilti(renk):
    """Kategori renginde büyük, yumuşak ışık lekesi."""
    g = Image.new('RGBA', (W + 400, 1500), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    d.ellipse((150, 250, W + 250, 1250), fill=renk + (120,))
    return g.filter(ImageFilter.GaussianBlur(170))


def logo(boyut):
    S = boyut
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, r = S / 2, S * 0.30
    d.pieslice((c - r, c - r * 1.05, c + r, c + r * 0.95), 180, 360, fill=(255, 122, 89, 255))
    t = max(2, int(S * 0.05))
    for i, k in enumerate((1.0, 0.66, 0.36)):
        y = c + r * 0.12 + i * S * 0.11
        w = S * 0.62 * k
        d.rounded_rectangle((c - w / 2, y, c + w / 2, y + t), radius=t / 2, fill=(255, 255, 255, 255))
    return im


def kolay(t):  # ease-out
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


# ---------------------------------------------------------------- sahneler

class Sahne:
    def __init__(self, tur, sure, **kw):
        self.tur, self.sure = tur, sure
        self.__dict__.update(kw)


def ust_bilgi(tarih):
    k = Image.new('RGBA', (W, 340), (0, 0, 0, 0))
    d = ImageDraw.Draw(k)
    k.alpha_composite(logo(84), ((W - 84) // 2, 110))
    d.text((W / 2, 214), 'GÜNÜN ÖZETİ', font=f('800ExtraBold', 30), fill=(255, 255, 255), anchor='mt')
    d.text((W / 2, 254), tarih, font=f('500Medium', 28), fill=(255, 255, 255, 170), anchor='mt')
    return k


def haber_katmani(h):
    ad, renk = KATEGORI.get(h['kategori'], KATEGORI['gundem'])
    k = Image.new('RGBA', (W, 900), (0, 0, 0, 0))
    d = ImageDraw.Draw(k)
    # kategori etiketi: nokta + ad, birlikte ortalanmış
    ef = f('800ExtraBold', 34)
    yazi = ust(ad)
    gen = 22 + 16 + ef.getlength(yazi)
    x0 = (W - gen) / 2
    d.ellipse((x0, 20, x0 + 22, 42), fill=renk)
    d.text((x0 + 38, 31), yazi, font=ef, fill=renk, anchor='lm')
    # başlık: sığana kadar küçülür
    for boyut in (84, 76, 68, 60, 54):
        bf = f('800ExtraBold', boyut)
        satir = sar(h['baslik'], bf, 920)
        if len(satir) <= 5:
            break
    ortali_metin(d, 100, satir[:6], bf, (255, 255, 255), int(boyut * 1.18))
    return k


def altyazi_parcalari(metin, sure):
    """Konuşmayı 4-6 kelimelik parçalara böler, süreyi harf sayısına göre dağıtır."""
    kel = metin.split()
    parca, simdiki = [], []
    for k in kel:
        simdiki.append(k)
        if len(simdiki) >= 5 or k.endswith(('.', ',', ':', '?', '!')) and len(simdiki) >= 3:
            parca.append(' '.join(simdiki)); simdiki = []
    if simdiki:
        parca.append(' '.join(simdiki))
    toplam = sum(len(p) for p in parca) or 1
    t, sonuc = 0.0, []
    for p in parca:
        d = sure * len(p) / toplam
        sonuc.append((t, t + d, p))
        t += d
    return sonuc


def altyazi_gorseli(metin):
    af = f('700Bold', 52)
    satir = sar(metin, af, 900)[:2]
    gen = max(af.getlength(s) for s in satir) + 64
    yuk = len(satir) * 66 + 40
    k = Image.new('RGBA', (W, yuk), (0, 0, 0, 0))
    d = ImageDraw.Draw(k)
    d.rounded_rectangle(((W - gen) / 2, 0, (W + gen) / 2, yuk), radius=26, fill=(0, 0, 0, 150))
    ortali_metin(d, 22, satir, af, (255, 255, 255), 66)
    return k


# ---------------------------------------------------------------- ana

def main():
    ozet_yolu, cikti = sys.argv[1], sys.argv[2]
    model = sys.argv[3] if len(sys.argv) > 3 else None
    ozet = json.load(open(ozet_yolu, encoding='utf-8'))
    simdi = datetime.now(timezone(timedelta(hours=3)))
    tarih = f'{simdi.day} {AYLAR[simdi.month - 1]} {GUNLER[simdi.weekday()]}'
    haberler = sec(ozet)
    ses = ses_yukle(model)

    sahneler, pcm = [], b''
    giris_metin = 'Günün özeti. Altmış saniyede.'
    g = seslendir(ses, giris_metin) + sessizlik(0.35)
    sahneler.append(Sahne('giris', len(g) / 2 / ORAN)); pcm += g
    for i, h in enumerate(haberler):
        m = konusma(h)
        p = seslendir(ses, m)
        konusma_sn = len(p) / 2 / ORAN
        p += sessizlik(0.45)
        sahneler.append(Sahne('haber', len(p) / 2 / ORAN, haber=h, sira=i, metin=m, konusma_sn=konusma_sn))
        pcm += p
    c = seslendir(ses, 'Günün tamamı, Günün Özeti uygulamasında.') + sessizlik(1.0)
    sahneler.append(Sahne('cikis', len(c) / 2 / ORAN)); pcm += c
    toplam = sum(s.sure for s in sahneler)
    print(f'{len(haberler)} haber, {toplam:.1f} sn')

    tmp = tempfile.mkdtemp()
    anlatim = os.path.join(tmp, 'anlatim.wav')
    with wave.open(anlatim, 'wb') as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(ORAN); wf.writeframes(pcm)

    # Hazır katmanlar
    ust_k = ust_bilgi(tarih)
    parilti_k = {k: parilti(r) for k, (_, r) in KATEGORI.items()}
    parilti_k['marka'] = parilti((255, 122, 89))
    for s in sahneler:
        if s.tur == 'haber':
            s.katman = haber_katmani(s.haber)
            baslik_payi = len(s.haber['baslik']) / max(1, len(s.metin))
            bas = s.konusma_sn * baslik_payi
            ozet_metni = s.metin[len(s.haber['baslik'].rstrip('.')) + 1:].strip()
            s.altyazilar = [(bas + a, bas + b, altyazi_gorseli(t)) for a, b, t in altyazi_parcalari(ozet_metni, s.konusma_sn - bas)] if ozet_metni else []
            kaynak = ' · '.join(k['ad'] for k in s.haber['kaynaklar'][:3])
            kk = Image.new('RGBA', (W, 50), (0, 0, 0, 0))
            ImageDraw.Draw(kk).text((W / 2, 0), f'Kaynak: {kaynak}', font=f('500Medium', 28), fill=(255, 255, 255, 130), anchor='mt')
            s.kaynak = kk

    giris_k = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(giris_k)
    giris_k.alpha_composite(logo(180), ((W - 180) // 2, 560))
    d.text((W / 2, 800), 'Günün özeti', font=f('800ExtraBold', 116), fill=(255, 255, 255), anchor='mt')
    d.text((W / 2, 950), '60 saniyede', font=f('800ExtraBold', 76), fill=(255, 122, 89), anchor='mt')
    d.text((W / 2, 1080), tarih, font=f('500Medium', 40), fill=(255, 255, 255, 170), anchor='mt')

    cikis_k = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(cikis_k)
    cikis_k.alpha_composite(logo(220), ((W - 220) // 2, 560))
    d.text((W / 2, 840), 'Günün tamamı', font=f('800ExtraBold', 96), fill=(255, 255, 255), anchor='mt')
    d.text((W / 2, 960), 'uygulamada', font=f('800ExtraBold', 96), fill=(255, 255, 255), anchor='mt')
    d.text((W / 2, 1110), 'Günün Özeti · 2 dakikada günü yakala', font=f('500Medium', 38), fill=(255, 255, 255, 170), anchor='mt')

    # Müzik: alçak sesli, yumuşak bir akor (telifsiz, burada sentezleniyor)
    muzik = os.path.join(tmp, 'muzik.wav')
    akor = '+'.join(f'0.25*sin(2*PI*{fr}*t)*(0.6+0.4*sin(2*PI*0.25*t+{i}))' for i, fr in enumerate((110, 164.81, 220, 277.18)))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i',
                    f"aevalsrc='{akor}':s=44100:d={toplam:.2f}", '-af',
                    f'lowpass=f=900,volume=0.11,afade=t=in:d=1.5,afade=t=out:st={max(0, toplam - 2):.2f}:d=2', muzik], check=True)

    ff = subprocess.Popen([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
        '-i', anlatim, '-i', muzik,
        '-filter_complex', '[1:a]aresample=44100,volume=1.6[a1];[a1][2:a]amix=inputs=2:duration=first:normalize=0[a]',
        '-map', '0:v', '-map', '[a]',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', cikti,
    ], stdin=subprocess.PIPE)

    zemin = Image.new('RGBA', (W, H), ZEMIN + (255,))
    haber_sayisi = len(haberler)
    toplam_kare = int(toplam * FPS)
    baslangic = 0.0
    sahne_i = 0
    for kare in range(toplam_kare):
        t = kare / FPS
        while sahne_i < len(sahneler) - 1 and t >= baslangic + sahneler[sahne_i].sure:
            baslangic += sahneler[sahne_i].sure
            sahne_i += 1
        s = sahneler[sahne_i]
        yerel = t - baslangic
        giris = kolay(yerel / 0.45)

        im = zemin.copy()
        anahtar = s.haber['kategori'] if s.tur == 'haber' else 'marka'
        pk = parilti_k.get(anahtar, parilti_k['marka'])
        dx = int(math.sin(t * 0.5) * 60) - 200
        dy = int(math.cos(t * 0.37) * 50) + 120
        im.alpha_composite(pk, (dx, dy)) if dx >= 0 and dy >= 0 else im.paste(pk, (dx, dy), pk)

        if s.tur == 'giris':
            katman = giris_k.copy()
            katman.putalpha(katman.getchannel('A').point(lambda a: int(a * giris)))
            im.alpha_composite(katman, (0, int(40 * (1 - giris))))
        elif s.tur == 'cikis':
            katman = cikis_k.copy()
            katman.putalpha(katman.getchannel('A').point(lambda a: int(a * giris)))
            im.alpha_composite(katman, (0, int(40 * (1 - giris))))
        else:
            im.alpha_composite(ust_k, (0, 0))
            # ilerleme çubuğu: her haber bir parça, ortalanmış
            cubuk = Image.new('RGBA', (W, 20), (0, 0, 0, 0))
            d = ImageDraw.Draw(cubuk)
            bosluk, kenar = 12, 90
            pg = (W - 2 * kenar - bosluk * (haber_sayisi - 1)) / haber_sayisi
            for i in range(haber_sayisi):
                x = kenar + i * (pg + bosluk)
                d.rounded_rectangle((x, 6, x + pg, 14), radius=4, fill=(255, 255, 255, 60))
                dolu = 1.0 if i < s.sira else (min(1.0, yerel / s.sure) if i == s.sira else 0.0)
                if dolu > 0:
                    d.rounded_rectangle((x, 6, x + pg * dolu, 14), radius=4, fill=(255, 255, 255, 235))
            im.alpha_composite(cubuk, (0, 324))
            katman = s.katman
            if giris < 1:
                katman = katman.copy()
                katman.putalpha(katman.getchannel('A').point(lambda a: int(a * giris)))
            im.alpha_composite(katman, (0, 600 + int(50 * (1 - giris))))
            for a, b, g_im in s.altyazilar:
                if a <= yerel < b + 0.05:
                    im.alpha_composite(g_im, (0, 1440))
                    break
            im.alpha_composite(s.kaynak, (0, 1730))

        ff.stdin.write(im.convert('RGB').tobytes())
    ff.stdin.close()
    ff.wait()
    print('Hazır:', cikti)


if __name__ == '__main__':
    main()
