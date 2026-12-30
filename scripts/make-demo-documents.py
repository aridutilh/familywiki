"""Draws the demo family's placeholder "documents": parchment pages with printed headings, ruled lines and
handwriting-like strokes. None of them is a scan of anything; every page is stamped as a placeholder.

    python3 scripts/make-demo-documents.py

Writes family/documents/*.jpg (the records listed in family/documents.json) and app/login/wall/sheet-1..12.jpg
(the blank sheets on the sign-in page). Needs Pillow (pip install pillow). Delete this script, and the demo
images, once your own family's records are in place.
"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DOCS = os.path.join(ROOT, 'family', 'documents')
WALL = os.path.join(ROOT, 'app', 'login', 'wall')

PAPER = [(236, 224, 196), (230, 215, 180), (240, 232, 210), (226, 210, 172)]
INK = [(58, 40, 28), (40, 36, 52), (70, 48, 30)]


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def paper(w, h, rnd):
    base = rnd.choice(PAPER)
    img = Image.new('RGB', (w, h), base)
    # Soft mottling: a few large blurred blotches, then a darker edge.
    blot = Image.new('L', (w // 8, h // 8), 0)
    d = ImageDraw.Draw(blot)
    for _ in range(60):
        x, y, r = rnd.randrange(w // 8), rnd.randrange(h // 8), rnd.randrange(4, 30)
        d.ellipse([x - r, y - r, x + r, y + r], fill=rnd.randrange(10, 50))
    blot = blot.filter(ImageFilter.GaussianBlur(8)).resize((w, h))
    dark = Image.new('RGB', (w, h), tuple(max(0, c - 34) for c in base))
    img = Image.composite(dark, img, blot)
    edge = Image.new('L', (w, h), 0)
    ImageDraw.Draw(edge).rectangle([0, 0, w, h], outline=120, width=max(8, w // 40))
    edge = edge.filter(ImageFilter.GaussianBlur(w // 30))
    img = Image.composite(Image.new('RGB', (w, h), tuple(max(0, c - 60) for c in base)), img, edge)
    return img


def scrawl(d, x, y, width, rnd, ink, size=1.0):
    """One line of 'handwriting': words of looped strokes along a ruled line."""
    end = x + width
    while x < end - 30 * size:
        word = rnd.uniform(40, 150) * size
        pts = []
        t = 0.0
        step = 2.2 * size
        amp = rnd.uniform(5, 9) * size
        freq = rnd.uniform(0.22, 0.32) / size
        while t < word and x + t < end:
            loop = amp * (1.6 if rnd.random() < 0.04 else 1)
            pts.append((x + t + math.cos(t * freq * 2) * 2 * size, y - abs(math.sin(t * freq)) * loop + rnd.uniform(-0.6, 0.6)))
            t += step
        if len(pts) > 2:
            d.line(pts, fill=ink, width=max(1, int(2 * size)), joint='curve')
        x += word + rnd.uniform(14, 28) * size


def stamp(img, text, rnd):
    w, h = img.size
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(max(18, w // 30))
    box = d.textbbox((0, 0), text, font=f)
    tw, th = box[2] - box[0], box[3] - box[1]
    pad = th // 2
    s = Image.new('RGBA', (tw + 4 * pad, th + 4 * pad), (0, 0, 0, 0))
    sd = ImageDraw.Draw(s)
    red = (150, 40, 34, 170)
    sd.rectangle([2, 2, s.width - 3, s.height - 3], outline=red, width=max(3, th // 8))
    sd.text((2 * pad, 2 * pad - box[1]), text, font=f, fill=red)
    s = s.rotate(rnd.uniform(-9, 9), expand=True, resample=Image.BICUBIC)
    layer.alpha_composite(s, (int(w * 0.5 - s.width / 2), int(h * 0.82 - s.height / 2)))
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')


def page(kind, w, h, seed, heading='', label=True):
    rnd = random.Random(seed)
    img = paper(w, h, rnd)
    d = ImageDraw.Draw(img)
    ink = rnd.choice(INK)
    print_ink = (50, 44, 40)
    m = w // 12
    y = m
    if heading:
        f = font(w // 26)
        box = d.textbbox((0, 0), heading, font=f)
        d.text(((w - (box[2] - box[0])) / 2, y), heading, font=f, fill=print_ink)
        y += (box[3] - box[1]) + w // 30
        d.line([(m, y), (w - m, y)], fill=print_ink, width=2)
        y += w // 24
    line_h = w // 22
    if kind in ('register', 'letter', 'military'):
        if kind == 'register':
            # A numbered margin column, as in a civil register.
            d.line([(m + w // 7, y), (m + w // 7, h - m)], fill=print_ink, width=1)
            for k in range(3):
                d.text((m, y + k * line_h * 7), str(rnd.randrange(10, 400)), font=font(w // 40), fill=ink)
        if kind == 'military':
            for k in range(6):
                bx = m + (k % 2) * (w - 2 * m) // 2
                by = y + (k // 2) * line_h * 2
                d.rectangle([bx, by, bx + (w - 2 * m) // 2 - 10, by + line_h * 2 - 10], outline=print_ink, width=1)
                scrawl(d, bx + 14, by + line_h * 1.3, (w - 2 * m) // 2 - 40, rnd, ink, w / 1400)
            y += line_h * 7
        left = m + (w // 7 + 16 if kind == 'register' else 0)
        while y < h * 0.74:
            if kind != 'letter':
                d.line([(left, y + 6), (w - m, y + 6)], fill=tuple(c + 30 for c in print_ink), width=1)
            scrawl(d, left + rnd.uniform(0, 30), y, w - m - left - rnd.uniform(0, 120), rnd, ink, w / 1400)
            y += line_h
    elif kind in ('manifest', 'census'):
        cols = 7 if kind == 'manifest' else 9
        cw = (w - 2 * m) / cols
        hd = font(w // 60)
        for c in range(cols + 1):
            d.line([(m + c * cw, y), (m + c * cw, h * 0.76)], fill=print_ink, width=1)
        for c in range(cols):
            d.rectangle([m + c * cw + 8, y + 8, m + (c + 1) * cw - 8, y + 18], fill=tuple(c2 + 40 for c2 in print_ink))
        y += line_h * 1.2
        r = 0
        while y < h * 0.75:
            d.line([(m, y + 8), (w - m, y + 8)], fill=tuple(c + 40 for c in print_ink), width=1)
            if rnd.random() < 0.8:
                for c in range(cols):
                    scrawl(d, m + c * cw + 8, y, cw * rnd.uniform(0.4, 0.9), rnd, ink, w / 2000)
            r += 1
            y += line_h * 0.8
    elif kind == 'directory':
        cols = 2
        cw = (w - 2 * m - 40) / cols
        for c in range(cols):
            yy = y
            while yy < h * 0.76:
                bar = cw * rnd.uniform(0.5, 0.98)
                d.rectangle([m + c * (cw + 40), yy, m + c * (cw + 40) + bar * 0.3, yy + 9], fill=print_ink)
                d.rectangle([m + c * (cw + 40) + bar * 0.33, yy + 2, m + c * (cw + 40) + bar, yy + 8], fill=tuple(c2 + 50 for c2 in print_ink))
                yy += line_h * 0.62
    if label:
        img = stamp(img, 'DEMO PLACEHOLDER - NOT A REAL RECORD', rnd)
    return img


DEMO = [
    ('augustin-lafont-marriage-1866.jpg', 'register', 1400, 1900, 'REGISTER OF MARRIAGES'),
    ('etienne-lafont-birth-1870.jpg', 'register', 1400, 1860, 'REGISTER OF BIRTHS'),
    ('patrick-brennan-passenger-list-1889.jpg', 'manifest', 2000, 1400, 'LIST OF PASSENGERS'),
    ('nora-keane-passenger-list-1923.jpg', 'manifest', 2000, 1460, 'LIST OF ALIEN PASSENGERS'),
    ('jean-lafont-trade-directory-1935.jpg', 'directory', 1300, 1900, 'TRADE DIRECTORY'),
    ('michael-brennan-census-1940.jpg', 'census', 2000, 1380, 'POPULATION SCHEDULE'),
    ('henri-lafont-service-record-1951.jpg', 'military', 1400, 1900, 'RECORD OF SERVICE'),
    ('nora-keane-letter-1924.jpg', 'letter', 1300, 1800, ''),
]

if __name__ == '__main__':
    os.makedirs(DOCS, exist_ok=True)
    os.makedirs(WALL, exist_ok=True)
    for i, (name, kind, w, h, heading) in enumerate(DEMO):
        page(kind, w, h, 1000 + i, heading).save(os.path.join(DOCS, name), quality=80, optimize=True)
        print('wrote', name)
    kinds = ['register', 'manifest', 'letter', 'directory', 'census', 'military']
    for i in range(12):
        kind = kinds[i % len(kinds)]
        h = 717 if kind in ('manifest', 'census') else 1038 - (i % 3) * 60
        page(kind, 760, h, 2000 + i, '', label=False).save(os.path.join(WALL, f'sheet-{i + 1}.jpg'), quality=78, optimize=True)
    print('wrote 12 sign-in sheets')
