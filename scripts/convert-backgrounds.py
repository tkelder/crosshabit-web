#!/usr/bin/env python3
"""Achtergronden omzetten naar WebP voor de imageviewer van CrossHabit.

Gebruik:
  python3 convert-backgrounds.py MAP_MET_ORIGINELEN [-o UITVOERMAP] [opties]

Zonder -o schrijft het script naar ./imageviewer-upload. Wijst -o naar public/imageviewer
in een kloon van crosshabit-web, dan kun je daarna meteen committen en pushen.

Wat het per afbeelding doet:
- draait de afbeelding volgens de EXIF-gegevens en zet kleuren om naar sRGB;
- verwijdert metadata (locatie, camera, AI-prompt) uit het resultaat;
- houdt transparantie alleen als die echt gebruikt wordt;
- maakt drie maten: de grootste vult een scherm van 1440 x 3200, plus 75% en 50% daarvan,
  zonder ooit te vergroten en met dezelfde beeldverhouding;
- zoekt per maat de hoogste kwaliteit die onder de maximale bestandsgrootte blijft;
- kiest verliesvrij als dat kleiner is (vlakke graphics, patronen);
- slaat afbeeldingen over die al eerder met dezelfde instellingen zijn omgezet;
- schrijft manifest.json voor de viewer, met behoud van wat er al in stond.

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
VERSION = 2  # verhogen als de omzetting verandert, dan wordt alles opnieuw gedaan


def slug(name, taken):
    s = re.sub(r'[^a-z0-9]+', '-', os.path.splitext(name)[0].lower()).strip('-')[:60] or 'afbeelding'
    base, i = s, 2
    while s in taken:
        s, i = f'{base}-{i}', i + 1
    return s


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
    # weinig kleuren: verliesvrij is vaak kleiner én scherper
    colors = im.getcolors(4096) if im.width * im.height <= 6_000_000 else None
    if colors is not None:
        ll = encode(im, 100, lossless=True)
        if len(ll) <= len(data):
            return ll, 'verliesvrij'
    return data, q


LIVE = 'https://tkelder.github.io/crosshabit-web/imageviewer/'


def fetch_live():
    """Nieuwe uitvoermap: neem de testkaarten van de live viewer over, zodat het manifest compleet is."""
    try:
        import urllib.request
        with urllib.request.urlopen(LIVE + 'manifest.json', timeout=10) as r:
            return [m for m in json.load(r) if m.get('builtin')]
    except Exception:
        print('(live manifest niet bereikbaar; de testkaarten staan niet in manifest.json)')
        return []


def main():
    ap = argparse.ArgumentParser(description='Zet achtergronden om naar WebP voor de CrossHabit-imageviewer.')
    ap.add_argument('bron', help='map met originele afbeeldingen')
    ap.add_argument('-o', '--uit', default='imageviewer-upload', help='uitvoermap (standaard: ./imageviewer-upload)')
    ap.add_argument('--breed', type=int, default=1440, help='doelbreedte in pixels (standaard 1440)')
    ap.add_argument('--hoog', type=int, default=3200, help='doelhoogte in pixels (standaard 3200)')
    ap.add_argument('--max-kb', type=int, default=350, help='maximale grootte van de grootste variant in KB (standaard 350)')
    ap.add_argument('--kwaliteit', type=int, default=82, help='hoogste WebP-kwaliteit (standaard 82)')
    ap.add_argument('--min-kwaliteit', type=int, default=60, help='laagste WebP-kwaliteit (standaard 60)')
    ap.add_argument('--opnieuw', action='store_true', help='alles opnieuw omzetten, ook wat al klaar is')
    a = ap.parse_args()

    if not os.path.isdir(a.bron):
        sys.exit(f'Map niet gevonden: {a.bron}')
    img_dir = os.path.join(a.uit, 'img')
    os.makedirs(img_dir, exist_ok=True)
    man_path = os.path.join(a.uit, 'manifest.json')
    try:
        manifest = json.load(open(man_path, encoding='utf-8'))
    except (OSError, ValueError):
        manifest = fetch_live()
    by_hash = {m.get('hash'): m for m in manifest if m.get('hash')}
    taken = {m['id'] for m in manifest}

    files = sorted(f for f in os.listdir(a.bron) if f.lower().endswith(EXT) and not f.startswith('.'))
    if not files:
        sys.exit('Geen afbeeldingen gevonden in ' + a.bron)
    settings = f'{VERSION}-{a.breed}x{a.hoog}-{a.max_kb}-{a.kwaliteit}-{a.min_kwaliteit}'
    total_in = total_out = 0
    warnings = []
    print(f'{len(files)} afbeelding(en), doel {a.breed} x {a.hoog}, max {a.max_kb} KB\n')

    for name in files:
        path = os.path.join(a.bron, name)
        h = file_hash(path)
        old = by_hash.get(h)
        if old and old.get('settings') == settings and not a.opnieuw and \
                all(os.path.exists(os.path.join(a.uit, v['file'])) for v in old['variants']):
            print(f'  = {name}: al omgezet, overgeslagen')
            continue
        try:
            im = load(path)
        except Exception as e:
            warnings.append(f'{name}: kan niet gelezen worden ({e})')
            print(f'  ! {name}: overgeslagen, kan niet gelezen worden')
            continue
        w, h_px = im.size
        alpha = im.mode == 'RGBA'
        scale = min(1.0, max(a.breed / w, a.hoog / h_px))
        if max(w, h_px) * scale > 4000:  # extreem panorama: langste zijde begrenzen
            scale = 4000 / max(w, h_px)
        sid = old['id'] if old else slug(name, taken)
        taken.add(sid)
        if old:
            for v in old['variants']:
                try:
                    os.remove(os.path.join(a.uit, v['file']))
                except OSError:
                    pass
            manifest.remove(old)

        variants, budget = [], a.max_kb * 1024
        for f, tag in STEPS:
            k = scale * f
            vw, vh = max(1, round(w * k)), max(1, round(h_px * k))
            v = im if (vw, vh) == (w, h_px) else im.resize((vw, vh), Image.LANCZOS, reducing_gap=3.0)
            data, q = best_encode(v, budget * f * f + 20 * 1024, a.kwaliteit, a.min_kwaliteit)
            fn = f'{sid}-{vw}.webp'
            with open(os.path.join(img_dir, fn), 'wb') as out:
                out.write(data)
            variants.append({'tag': tag, 'file': 'img/' + fn, 'w': vw, 'h': vh, 'bytes': len(data), 'quality': q})
            total_out += len(data)

        avg = ImageStat.Stat(im.convert('RGB').resize((64, 64))).mean
        bright = round((0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]) / 255, 2)
        size = os.path.getsize(path)
        total_in += size
        manifest.append({
            'id': sid, 'name': os.path.splitext(name)[0], 'original': name,
            'origW': w, 'origH': h_px, 'origBytes': size, 'alpha': alpha,
            'quality': variants[0]['quality'], 'hash': h, 'settings': settings,
            'avg': '#%02x%02x%02x' % tuple(round(c) for c in avg), 'brightness': bright,
            'suits': 'licht thema' if bright > 0.6 else 'donker thema' if bright < 0.35 else 'beide, met laag',
            'variants': variants,
        })
        if w < 1080 or h_px < 2340:
            warnings.append(f'{name}: {w} x {h_px} is klein; op scherpe telefoons wordt dit vergroot en minder scherp')
        if w > h_px:
            warnings.append(f'{name}: liggend beeld; op een staand scherm valt veel van de zijkanten weg')
        print(f'  + {name}: {w} x {h_px}, {size // 1024} KB -> ' +
              ', '.join(f"{v['w']}x{v['h']} {v['bytes'] // 1024} KB (q {v['quality']})" for v in variants) +
              (', transparant' if alpha else ''))

    # testkaarten (builtin) achteraan, eigen afbeeldingen op naam
    manifest.sort(key=lambda m: (bool(m.get('builtin')), m['name'].lower()))
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=1, ensure_ascii=False)

    if total_in:
        print(f'\nTotaal: {total_in / 1048576:.1f} MB origineel -> {total_out / 1048576:.1f} MB WebP')
    for wmsg in warnings:
        print('  Let op: ' + wmsg)
    print(f'\nKlaar: {os.path.abspath(a.uit)}')
    print('Upload de map img en manifest.json naar public/imageviewer/ in crosshabit-web.')
    print('De testkaarten staan al online; die hoef je niet mee te uploaden.')


if __name__ == '__main__':
    main()
