from PIL import Image, ImageDraw
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design/logo/d-rabbit-final.png')
BG = (10, 14, 20, 255)

img = Image.open(SRC).convert('RGBA')
if img.size != (1024, 1024):
    img = img.resize((1024, 1024), Image.LANCZOS)


def rounded(im, radius_ratio=0.215):
    w, h = im.size
    r = int(min(w, h) * radius_ratio)
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def on_bg(im, size, scale=1.0):
    canvas = Image.new('RGBA', (size, size), BG)
    s = int(size * scale)
    layer = im.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(layer, ((size - s) // 2, (size - s) // 2))
    return canvas


rounded1024 = rounded(img)

public = os.path.join(ROOT, 'public')
for size in (1024, 512, 192, 180, 64, 32):
    rounded1024.resize((size, size), Image.LANCZOS).save(os.path.join(public, f'icon-{size}.png'))

rounded1024.resize((512, 512), Image.LANCZOS).save(os.path.join(public, 'logo.png'))

# Maskable: art must stay inside the middle 80% safe zone.
on_bg(rounded1024, 512, 0.78).save(os.path.join(public, 'icon-maskable-512.png'))

# Opaque square icon for iOS / Windows (the OS applies its own mask).
on_bg(rounded1024, 1024, 0.92).save(os.path.join(public, 'icon-square-1024.png'))

# Android legacy launcher icons.
and_res = os.path.join(ROOT, 'android/app/src/main/res')
legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for dpi, size in legacy.items():
    p = os.path.join(and_res, f'mipmap-{dpi}')
    os.makedirs(p, exist_ok=True)
    ic = rounded1024.resize((size, size), Image.LANCZOS)
    ic.save(os.path.join(p, 'ic_launcher.png'))
    ic.save(os.path.join(p, 'ic_launcher_round.png'))

# Android adaptive foreground: 108dp canvas, art inside the inner 66%.
fe = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for dpi, size in fe.items():
    p = os.path.join(and_res, f'mipmap-{dpi}')
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    s = int(size * 0.66)
    art = rounded1024.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(art, ((size - s) // 2, (size - s) // 2))
    canvas.save(os.path.join(p, 'ic_launcher_foreground.png'))

with open(os.path.join(and_res, 'values/ic_launcher_background.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#080B09</color>\n</resources>\n')

# iOS single-size app icon (1024, no alpha), only when the iOS project exists.
ios_icon = os.path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
if os.path.isdir(os.path.dirname(ios_icon)):
    on_bg(rounded1024, 1024, 0.92).convert('RGB').save(ios_icon)

# Electron / Windows icon.
build = os.path.join(ROOT, 'build')
os.makedirs(build, exist_ok=True)
square = on_bg(rounded1024, 1024, 0.92).convert('RGB')
square.save(os.path.join(build, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
square.save(os.path.join(build, 'icon.png'))
print('icons written')
