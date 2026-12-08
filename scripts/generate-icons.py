#!/usr/bin/env python3
"""Generate the site icon set (the "P" mark) for the store and the admin panel.

Run:  python3 scripts/generate-icons.py store|admin <output-dir>

The mark is redrawn at every size from vector-like geometry (a bold glyph mask
rendered at 1024px and downsampled), never upscaled from a small bitmap, so the
16px tab icon stays legible.  Small sizes drop the cart wheels; large sizes keep
them.  The maskable variant keeps all content inside the 80% safe circle.
"""
import sys
import os
import io
from PIL import Image, ImageDraw, ImageFont

SS = 1024  # supersample canvas
FONT = '/usr/share/fonts/truetype/quicksand/Quicksand-Bold.ttf'

PALETTES = {
    'store': {
        'bg': (2, 22, 60, 255),        # #02163C
        'ink_top': (255, 255, 255, 255),
        'ink_bottom': (214, 238, 252, 255),
        'accent': (17, 156, 229, 255),  # #119CE5 cart wheels
        'wheels': True,
    },
    'admin': {
        'bg': (10, 10, 15, 255),       # #0A0A0F
        'ink_top': (246, 231, 184, 255),
        'ink_bottom': (201, 169, 110, 255),  # #C9A96E
        'accent': (201, 169, 110, 255),
        'wheels': False,
    },
}


def glyph_mask(ch, box_h, box_w, thicken=0.0):
    f = ImageFont.truetype(FONT, 800)
    tmp = Image.new('L', (1000, 1200), 0)
    d = ImageDraw.Draw(tmp)
    d.text((60, 60), ch, font=f, fill=255,
           stroke_width=int(800 * thicken / 100), stroke_fill=255)
    tmp = tmp.crop(tmp.getbbox())
    w, h = tmp.size
    scale = min(box_h / h, box_w / w)
    return tmp.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)


def gradient(size, top, bottom):
    g = Image.new('RGBA', (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        g.putpixel((0, y), tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(4)))
    return g.resize((size, size))


def mark(size, palette, *, wheels=None, content_ratio=0.70, rounded=True, radius_ratio=0.22,
         transparent=False):
    pal = PALETTES[palette]
    wheels = pal['wheels'] if wheels is None else wheels

    if transparent:
        img = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
    else:
        img = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        r = int(SS * radius_ratio) if rounded else 0
        d.rounded_rectangle([0, 0, SS - 1, SS - 1], radius=r, fill=pal['bg'])

    gh = int(SS * content_ratio)
    m = glyph_mask('P', gh, int(SS * 0.80), thicken=3.0 if size <= 48 else 1.6)
    gw, gh2 = m.size

    # vertical centring: leave room for the wheels under the P when they are drawn
    cy = int(SS * (0.455 if wheels else 0.5))
    x, y = (SS - gw) // 2, cy - gh2 // 2

    ink = gradient(gh2, pal['ink_top'], pal['ink_bottom'])
    ink_layer = Image.new('RGBA', (gw, gh2))
    ink_layer.paste(ink, (0, 0))
    layer = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
    layer.paste(ink_layer, (x, y), m)

    if wheels:
        d = ImageDraw.Draw(layer)
        wd = int(SS * 0.082)
        wy = cy + gh2 // 2 + int(SS * 0.042)
        for cx in (int(SS * 0.425), int(SS * 0.595)):
            d.ellipse([cx - wd // 2, wy, cx + wd // 2, wy + wd], fill=pal['accent'])
    img.alpha_composite(layer)
    return img.resize((size, size), Image.LANCZOS)


def write_ico(path, images):
    """Write a multi-resolution .ico with PNG-compressed entries (16/32/48 px)."""
    import struct
    blobs = []
    for im in images:
        buf = io.BytesIO()
        im.save(buf, format='PNG')
        blobs.append((im.width, im.height, buf.getvalue()))
    header = struct.pack('<HHH', 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries, data = b'', b''
    for w, h, blob in blobs:
        entries += struct.pack('<BBBBHHII', w % 256, h % 256, 0, 0, 1, 32, len(blob), offset + len(data))
        data += blob
    with open(path, 'wb') as f:
        f.write(header + entries + data)
    print('  %-34s %s' % (path, '+'.join('%dx%d' % (w, h) for w, h, _ in blobs)))


def save(img, path):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    img.save(path, optimize=True)
    print('  %-34s %s' % (path, img.size))


def main():
    site = sys.argv[1] if len(sys.argv) > 1 else 'store'
    out = sys.argv[2] if len(sys.argv) > 2 else '.'
    p = lambda name: os.path.join(out, name)

    print(site, '->', out)
    # tab icons: small sizes are simplified (no wheels, larger P) so they read at 16px
    small = {16: 0.78, 32: 0.74, 48: 0.72}
    for s, ratio in small.items():
        save(mark(s, site, wheels=False, content_ratio=ratio), p('favicon-%d.png' % s))
    save(mark(32, site, wheels=False, content_ratio=0.74), p('icon-32.png'))

    # multi-resolution .ico (browsers and Android pick the closest size)
    write_ico(p('favicon.ico'), [mark(s, site, wheels=False, content_ratio=small[s]).convert('RGBA')
                                 for s in (16, 32, 48)])

    for s in (72, 96, 120, 144, 152):
        save(mark(s, site, content_ratio=0.68), p('icon-%d.png' % s))
    save(mark(180, site, content_ratio=0.68), p('icon-180.png'))
    save(mark(180, site, content_ratio=0.68), p('apple-touch-icon.png'))
    save(mark(192, site, content_ratio=0.68), p('icon-192.png'))
    save(mark(512, site, content_ratio=0.68), p('icon-512.png'))
    # maskable: full-bleed background, all content inside the 80% safe circle
    save(mark(512, site, content_ratio=0.56, rounded=False), p('icon-maskable-512.png'))

    # Android notification small icon: a monochrome white silhouette on transparency
    # (Android paints it as a solid shape, so a colour icon shows up as a white square)
    for s in (72, 96, 192):
        save(mark(s, site, wheels=False, content_ratio=0.76, transparent=True).convert('RGBA'),
             p('notification-%d.png' % s))
    print('done')


if __name__ == '__main__':
    main()
