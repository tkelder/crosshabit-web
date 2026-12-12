#!/usr/bin/env python3
"""Achtergronden omzetten naar WebP voor de imageviewer van CrossHabit.

Gebruik:
  python3 convert-backgrounds.py MAP                      telefoonversies
  python3 convert-backgrounds.py --tablet MAP             tabletversies
  opties: -o UITVOERMAP (standaard ./imageviewer-upload), --opnieuw, zie --help

Telefoon: de grootste maat vult een scherm van 1440 x 3200 (scherpste telefoons).
Tablet: per bestand bepaalt het script of het staand of liggend is. De grootste maat vult
de grootste tablet in die stand: iPad Pro 13 (2064 x 2752) en Galaxy Tab S9 Ultra (1848 x 2960),
dus staand 2064 x 2960 en liggend 2960 x 2064. Er wordt nooit vergroot en nooit bijgesneden:
de uitsnede gebeurt bij het tonen, zodat je die in de viewer kunt testen.

Een tabletbestand wordt gekoppeld aan de telefoonversie met dezelfde naam tot het eerste
streepje, liggend streepje of spatie (bijv. "Armstrong1_tablet.png" hoort bij
"Armstrong1-topaz-standard v2-4x.png"). Zonder telefoonversie wordt het een losse afbeelding.

Per afbeelding: EXIF-draaiing, omzetten naar sRGB, metadata weg, transparantie alleen als die
gebruikt wordt, per maat de hoogste kwaliteit die onder de maximale grootte blijft, verliesvrij
als dat kleiner is. Wat al klaar is wordt overgeslagen. Submappen worden ook gelezen.

Bestaat de uitvoermap nog niet, dan haalt het script het manifest van de live viewer op,
zodat de nieuwe versies bij de bestaande afbeeldingen komen. Upload daarna de nieuwe
bestanden uit img/ en manifest.json naar public/imageviewer/ in crosshabit-web.

Nodig: Python 3.8+ en Pillow (Debian/Ubuntu: sudo apt install python3-pil,
Fedora: sudo dnf install python3-pillow, anders: pip install --user pillow).
"""
import argparse, hashlib, io, json, os, re, sys

try:
    from PIL import Image, ImageOps, ImageStat
except ImportError:
    sys.exit('Pillow ontbreekt. Installeer met: sudo apt install python3-pil  (of: pip install --user pillow)')

Image.MAX_IMAGE_PIXELS = 400_000_000  # grote AI-upscales toestaan
EXT = ('.png', '.jpg', '.jpeg', '.webp', '.avif', '.tif', '.tiff', '.bmp', '.gif', '.heic', '.heif')
STEPS = [(1.0, 'l'), (0.75, 'm'), (0.5, 's')]
PHONE_VERSION = 2   # verhogen als de telefoonomzetting verandert
TABLET_VERSION = 1  # verhogen als de tabletomzetting verandert
LIVE = 'https://tkelder.github.io/crosshabit-web/imageviewer/'
TABLET = {  # doelmaat van de grootste variant per stand
    'tp': {'naam': 'tablet staand', 'doel': (2064, 2960)},
    'tl': {'naam': 'tablet liggend', 'doel': (2960, 2064)},
}


def slug(name, taken):
    s = re.sub(r'[^a-z0-9]+', '-', os.path.splitext(name)[0].lower()).strip('-')[:60] or 'afbeelding'
    base, i = s, 2
    while s in taken:
        s, i = f'{base}-{i}', i + 1
    return s


NAMES = {'davinci': 'Da Vinci', 'vangogh': 'Van Gogh', 'marukami': 'Murakami'}


def pretty_name(stem):
    """'Armstrong1-topaz-standard v2-4x' -> 'Armstrong 1', 'VanGogh3-tablet' -> 'Van Gogh 3'."""
    base = re.sub(r'[-_ ](topaz|tablet).*$', '', stem, flags=re.I)
    m = re.match(r'^(.*?)(\d+)$', base)
    word, num = (m.group(1), m.group(2)) if m else (base, '')
    word = NAMES.get(word.lower(), word[:1].upper() + word[1:])
    return f'{word} {num}'.strip()


def base_key(name):
    """'Armstrong1-topaz-standard v2-4x.png' en 'Armstrong1_tablet.png' geven allebei 'armstrong1'."""
    stem = os.path.splitext(os.path.basename(name))[0]
    key = re.split(r'[-_ ]', stem, maxsplit=1)[0].lower()
    return key.replace('marukami', 'murakami')  # tikfout in de eerste reeks


def file_hash(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()[:16]


def to_srgb(im):
    icc = im.info.get('icc_profile')
    if not icc:
        return im
    try:
        from PIL import ImageCms
        src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        dst = ImageCms.createProfile('sRGB')
        mode = 'RGBA' if im.mode in ('RGBA', 'LA', 'PA') else 'RGB'
        return ImageCms.profileToProfile(im.convert(mode), src, dst, outputMode=mode)
    except Exception:
        return im


def load(path):
    im = Image.open(path)
    im.load()
    im = ImageOps.exif_transpose(im)
    if im.mode in ('I;16', 'I;16B', 'I;16L', 'I'):  # 16-bits PNG
        im = im.point(lambda v: v / 256).convert('L')
    if im.mode == 'CMYK':
        im = to_srgb(im) if im.info.get('icc_profile') else im.convert('RGB')
    has_alpha_band = im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info)
    im = to_srgb(im)
    im = im.convert('RGBA' if has_alpha_band else 'RGB')
    if has_alpha_band and im.getchannel('A').getextrema()[0] >= 250:
        im = im.convert('RGB')  # alfakanaal aanwezig maar niet gebruikt
    return im


def encode(im, q, lossless=False):
    buf = io.BytesIO()
    if lossless:
        im.save(buf, 'WEBP', lossless=True, quality=100, method=6)
    else:
        im.save(buf, 'WEBP', quality=q, method=6, alpha_quality=90)
    return buf.getvalue()


def best_encode(im, max_bytes, q_max, q_min):
    """Hoogste kwaliteit die past; verliesvrij als dat kleiner is."""
    data, q = encode(im, q_max), q_max
    while len(data) > max_bytes and q > q_min:
        q = max(q_min, q - 6)
        data = encode(im, q)
    colors = im.getcolors(4096) if im.width * im.height <= 6_000_000 else None
    if colors is not None:  # weinig kleuren: verliesvrij is vaak kleiner en scherper
        ll = encode(im, 100, lossless=True)
        if len(ll) <= len(data):
            return ll, 'verliesvrij'
    return data, q


def write_variants(im, sid, prefix, scale, max_bytes, a, img_dir):
    out = []
    w, h = im.size
    for f, tag in STEPS:
        k = scale * f
        vw, vh = max(1, round(w * k)), max(1, round(h * k))
        v = im if (vw, vh) == (w, h) else im.resize((vw, vh), Image.LANCZOS, reducing_gap=3.0)
        data, q = best_encode(v, max_bytes * f * f + 20 * 1024, a.kwaliteit, a.min_kwaliteit)
        fn = f'{sid}{prefix}-{vw}.webp'
        with open(os.path.join(img_dir, fn), 'wb') as fh:
            fh.write(data)
        out.append({'tag': tag, 'file': 'img/' + fn, 'w': vw, 'h': vh, 'bytes': len(data), 'quality': q})
    return out


def remove_files(uit, variants):
    for v in variants or []:
        try:
            os.remove(os.path.join(uit, v['file']))
        except OSError:
            pass


def brightness(im):
    avg = ImageStat.Stat(im.convert('RGB').resize((64, 64))).mean
    b = round((0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]) / 255, 2)
    return {'avg': '#%02x%02x%02x' % tuple(round(c) for c in avg), 'brightness': b,
            'suits': 'licht thema' if b > 0.6 else 'donker thema' if b < 0.35 else 'beide, met laag'}


def fetch_live():
    """Nieuwe uitvoermap: begin met het manifest van de live viewer."""
    try:
        import urllib.request
        with urllib.request.urlopen(LIVE + 'manifest.json', timeout=15) as r:
            m = json.load(r)
            print(f'Manifest van de live viewer opgehaald ({len(m)} afbeeldingen).')
            return m
    except Exception:
        print('(live manifest niet bereikbaar; begin met een leeg manifest)')
        return []


def list_files(root):
    out = []
    for d, dirs, files in os.walk(root):
        dirs[:] = sorted(x for x in dirs if not x.startswith('.'))
        for f in sorted(files):
            if f.lower().endswith(EXT) and not f.startswith('.'):
                out.append(os.path.join(d, f))
    return out


def main():
    ap = argparse.ArgumentParser(description='Zet achtergronden om naar WebP voor de CrossHabit-imageviewer.')
    ap.add_argument('bron', help='map met originele afbeeldingen (submappen worden ook gelezen)')
    ap.add_argument('--tablet', action='store_true', help='de bestanden zijn tabletversies')
    ap.add_argument('-o', '--uit', default='imageviewer-upload', help='uitvoermap (standaard: ./imageviewer-upload)')
    ap.add_argument('--breed', type=int, default=1440, help='telefoon: doelbreedte (standaard 1440)')
    ap.add_argument('--hoog', type=int, default=3200, help='telefoon: doelhoogte (standaard 3200)')
    ap.add_argument('--max-kb', type=int, help='max KB van de grootste variant (standaard 350 telefoon, 550 tablet)')
    ap.add_argument('--kwaliteit', type=int, default=82, help='hoogste WebP-kwaliteit (standaard 82)')
    ap.add_argument('--min-kwaliteit', type=int, default=60, help='laagste WebP-kwaliteit (standaard 60)')
    ap.add_argument('--opnieuw', action='store_true', help='alles opnieuw omzetten, ook wat al klaar is')
    a = ap.parse_args()
    if a.max_kb is None:
        a.max_kb = 550 if a.tablet else 350

    if not os.path.isdir(a.bron):
        sys.exit(f'Map niet gevonden: {a.bron}')
    files = list_files(a.bron)
    if not files:
        sys.exit('Geen afbeeldingen gevonden in ' + a.bron)
    img_dir = os.path.join(a.uit, 'img')
    os.makedirs(img_dir, exist_ok=True)
    man_path = os.path.join(a.uit, 'manifest.json')
    try:
        manifest = json.load(open(man_path, encoding='utf-8'))
    except (OSError, ValueError):
        manifest = fetch_live()

    warnings, written = [], []
    print(f'{len(files)} afbeelding(en) als {"tablet" if a.tablet else "telefoon"}, max {a.max_kb} KB\n')
    if a.tablet:
        run_tablet(a, files, manifest, img_dir, warnings, written)
    else:
        run_phone(a, files, manifest, img_dir, warnings, written)

    for m in manifest:  # korte namen, ook voor items uit een ouder manifest
        if not m.get('builtin') and m.get('original') and m.get('name') == os.path.splitext(m['original'])[0]:
            m['name'] = pretty_name(m['name'])
    manifest.sort(key=lambda m: (bool(m.get('builtin')), m['name'].lower()))
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=1, ensure_ascii=False)

    total_in, total_out = sum(x[0] for x in written), sum(x[1] for x in written)
    if total_in:
        print(f'\nTotaal: {total_in / 1048576:.0f} MB origineel -> {total_out / 1048576:.1f} MB WebP nieuw')
    for wmsg in dict.fromkeys(warnings):
        print('  Let op: ' + wmsg)
    print(f'\nKlaar: {os.path.abspath(a.uit)}')
    print('Upload de nieuwe bestanden uit img/ en manifest.json naar public/imageviewer/ in crosshabit-web.')


def run_phone(a, files, manifest, img_dir, warnings, written):
    settings = f'{PHONE_VERSION}-{a.breed}x{a.hoog}-{a.max_kb}-{a.kwaliteit}-{a.min_kwaliteit}'
    by_hash = {m.get('hash'): m for m in manifest if m.get('hash')}
    by_name = {m.get('original'): m for m in manifest if not m.get('builtin') and m.get('variants')}
    taken = {m['id'] for m in manifest}
    for path in files:
        name = os.path.basename(path)
        h = file_hash(path)
        item = by_hash.get(h)
        if item and item.get('settings') == settings and not a.opnieuw and \
                all(os.path.exists(os.path.join(a.uit, v['file'])) for v in item['variants']):
            print(f'  = {name}: al omgezet, overgeslagen')
            continue
        if item is None:
            item = by_name.get(name)  # zelfde naam, andere inhoud: id houden, opnieuw omzetten
        try:
            im = load(path)
        except Exception as e:
            warnings.append(f'{name}: kan niet gelezen worden ({e})')
            print(f'  ! {name}: overgeslagen, kan niet gelezen worden')
            continue
        if item is None:
            item = {'id': slug(name, taken), 'name': pretty_name(os.path.splitext(name)[0])}
            taken.add(item['id'])
            manifest.append(item)
        remove_files(a.uit, item.get('variants'))
        w, h_px = im.size
        scale = min(1.0, max(a.breed / w, a.hoog / h_px))
        if max(w, h_px) * scale > 4000:  # extreem panorama: langste zijde begrenzen
            scale = 4000 / max(w, h_px)
        variants = write_variants(im, item['id'], '', scale, a.max_kb * 1024, a, img_dir)
        size = os.path.getsize(path)
        item.update({'original': name, 'origW': w, 'origH': h_px, 'origBytes': size,
                     'alpha': im.mode == 'RGBA', 'quality': variants[0]['quality'], 'hash': h,
                     'settings': settings, **brightness(im), 'variants': variants})
        written.append((size, sum(v['bytes'] for v in variants)))
        if w < 1080 or h_px < 2340:
            warnings.append(f'{name}: {w} x {h_px} is klein; op scherpe telefoons wordt dit vergroot')
        if w > h_px:
            warnings.append(f'{name}: liggend beeld; op een staand scherm valt veel van de zijkanten weg')
        print(f'  + {name}: {w} x {h_px}, {size // 1024} KB -> ' +
              ', '.join(f"{v['w']}x{v['h']} {v['bytes'] // 1024} KB (q {v['quality']})" for v in variants))


def run_tablet(a, files, manifest, img_dir, warnings, written):
    phones = {}
    for m in manifest:
        if not m.get('builtin') and m.get('original'):
            phones.setdefault(m.get('key') or base_key(m['original']), m)
    taken = {m['id'] for m in manifest}
    seen = {}
    for path in files:
        name = os.path.basename(path)
        try:
            with Image.open(path) as probe:
                pw, ph = probe.size
                if probe.getexif().get(0x0112) in (5, 6, 7, 8):  # EXIF: 90 graden gedraaid
                    pw, ph = ph, pw
        except Exception as e:
            warnings.append(f'{name}: kan niet gelezen worden ({e})')
            print(f'  ! {name}: overgeslagen, kan niet gelezen worden')
            continue
        k = 'tl' if pw > ph else 'tp'
        t = TABLET[k]
        key = base_key(name)
        item = phones.get(key)
        if item is None:  # geen telefoonversie: losse afbeelding
            item = {'id': slug(name, taken), 'name': pretty_name(os.path.splitext(name)[0]), 'key': key, 'tabletOnly': True}
            taken.add(item['id'])
            manifest.append(item)
            phones[key] = item
        if (item['id'], k) in seen:
            warnings.append(f'{name}: er was al een {t["naam"]}-versie voor {item["name"]} '
                            f'({seen[(item["id"], k)]}); deze vervangt die')
        seen[(item['id'], k)] = name

        h = file_hash(path)
        settings = f'{TABLET_VERSION}-{t["doel"][0]}x{t["doel"][1]}-{a.max_kb}-{a.kwaliteit}-{a.min_kwaliteit}'
        tab = item.setdefault('tablet', {})
        old = tab.get(k)
        if old and old.get('hash') == h and old.get('settings') == settings and not a.opnieuw and \
                all(os.path.exists(os.path.join(a.uit, v['file'])) for v in old['variants']):
            print(f'  = {name}: al omgezet ({t["naam"]}, bij {item["name"]}), overgeslagen')
            continue
        im = load(path)
        w, h_px = im.size
        if old:
            remove_files(a.uit, old.get('variants'))
        scale = min(1.0, max(t['doel'][0] / w, t['doel'][1] / h_px))
        variants = write_variants(im, item['id'], '-' + k, scale, a.max_kb * 1024, a, img_dir)
        size = os.path.getsize(path)
        tab[k] = {'original': name, 'origW': w, 'origH': h_px, 'origBytes': size, 'alpha': im.mode == 'RGBA',
                  'hash': h, 'settings': settings, 'quality': variants[0]['quality'], **brightness(im),
                  'variants': variants}
        if item.get('tabletOnly'):
            item.update({'original': name, 'origW': w, 'origH': h_px, 'origBytes': size})
        written.append((size, sum(v['bytes'] for v in variants)))
        ratio = max(w, h_px) / min(w, h_px)
        vorm = next((f'{x}:{y}' if w > h_px else f'{y}:{x}' for x, y in ((4, 3), (16, 10), (3, 2))
                     if abs(ratio - x / y) < 0.04), f'{ratio:.2f}:1')
        koppel = f'bij {item["name"]}' if not item.get('tabletOnly') else 'losse afbeelding, geen telefoonversie gevonden'
        print(f'  + {name}: {w} x {h_px} ({vorm}), {size // 1048576} MB, {t["naam"]}, {koppel}\n      ' +
              ', '.join(f"{v['w']}x{v['h']} {v['bytes'] // 1024} KB (q {v['quality']})" for v in variants))
        if variants[0]['w'] < t['doel'][0] * 0.97 and variants[0]['h'] < t['doel'][1] * 0.97:
            warnings.append(f'{name}: {w} x {h_px} is kleiner dan de grootste tablets vragen '
                            f'({t["doel"][0]} x {t["doel"][1]}); daar wordt het iets vergroot')
        if ratio > 1.8:
            warnings.append(f'{name}: verhouding {ratio:.2f}:1 is ver van een tablet (4:3 tot 16:10); '
                            'veel valt weg bij het tonen')


if __name__ == '__main__':
    main()
