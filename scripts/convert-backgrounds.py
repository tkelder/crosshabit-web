#!/usr/bin/env python3
"""Zet achtergrondafbeeldingen om naar WebP in drie maten voor de imageviewer.

Gebruik: python3 scripts/convert-backgrounds.py <map-met-originelen> [kwaliteit]

Per afbeelding: de grootste maat bedekt een scherm van 1440 x 3200 (20:9, scherpste telefoons),
zonder te vergroten. Daarnaast 75% en 50% daarvan. De beeldverhouding blijft gelijk: de uitsnede
gebeurt pas bij het tonen (object-fit: cover), zodat je die in de viewer kunt testen.
Transparantie blijft behouden. Uitvoer: public/imageviewer/img/ en public/imageviewer/manifest.json.
"""
import json, os, re, sys
from PIL import Image, ImageOps

TARGET_W, TARGET_H = 1440, 3200
STEPS = [(1.0, 'l'), (0.75, 'm'), (0.5, 's')]
EXT = ('.png', '.jpg', '.jpeg', '.webp', '.avif', '.tif', '.tiff', '.bmp', '.heic')

def slug(name):
    s = re.sub(r'[^a-z0-9]+', '-', os.path.splitext(name)[0].lower()).strip('-')
    return s or 'afbeelding'

def main():
    src = sys.argv[1]
    q = int(sys.argv[2]) if len(sys.argv) > 2 else 80
    root = os.path.join(os.path.dirname(__file__), '..', 'public', 'imageviewer')
    out = os.path.join(root, 'img')
    os.makedirs(out, exist_ok=True)
    man_path = os.path.join(root, 'manifest.json')
    items = json.load(open(man_path)) if os.path.exists(man_path) else []
    items = [i for i in items if i.get('builtin')]
    for name in sorted(os.listdir(src)):
        if not name.lower().endswith(EXT):
            continue
        path = os.path.join(src, name)
        im = ImageOps.exif_transpose(Image.open(path))
        alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
        im = im.convert('RGBA' if alpha else 'RGB')
        w, h = im.size
        base = min(1.0, max(TARGET_W / w, TARGET_H / h))
        sid = slug(name)
        variants = []
        for f, tag in STEPS:
            k = base * f
            vw, vh = max(1, round(w * k)), max(1, round(h * k))
            v = im if (vw, vh) == (w, h) else im.resize((vw, vh), Image.LANCZOS)
            fn = f'{sid}-{vw}.webp'
            v.save(os.path.join(out, fn), 'WEBP', quality=q, method=6, alpha_quality=90)
            variants.append({'tag': tag, 'file': 'img/' + fn, 'w': vw, 'h': vh,
                             'bytes': os.path.getsize(os.path.join(out, fn))})
        items.append({'id': sid, 'name': os.path.splitext(name)[0], 'original': name,
                      'origW': w, 'origH': h, 'origBytes': os.path.getsize(path),
                      'alpha': alpha, 'quality': q, 'variants': variants})
        print(f'{name}: {w}x{h} {os.path.getsize(path)//1024} KB -> ' +
              ', '.join(f"{v['w']}x{v['h']} {v['bytes']//1024} KB" for v in variants))
    json.dump(items, open(man_path, 'w'), indent=1, ensure_ascii=False)

if __name__ == '__main__':
    main()
