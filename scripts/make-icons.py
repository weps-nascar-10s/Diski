from PIL import Image, ImageDraw
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design/logo/d-rabbit-light.png')

# v0.9.85 화이트 그린 기본 테마에 맞춘 밝은 바탕색.
BG_MASKABLE = (232, 245, 226, 255)  # #e8f5e2 (APK adaptive / maskable)
BG_WINDOWS = (238, 247, 233, 255)   # #eef7e9 (EXE 아이콘 타일)
BG_SQUARE = (244, 250, 241, 255)    # #f4faf1 (둥근 모서리 없는 아이콘)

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


def circular(im):
    w, h = im.size
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([0, 0, w - 1, h - 1], fill=255)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def on_bg(im, size, scale=1.0, bg=BG_SQUARE):
    canvas = Image.new('RGBA', (size, size), bg)
    s = int(size * scale)
    layer = im.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(layer, ((size - s) // 2, (size - s) // 2))
    return canvas


rounded1024 = rounded(img)
circle1024 = circular(rounded1024)

# APK adaptive foreground: 얼굴 원형 부분만 잘라 108dp 캔버스 안쪽 66%에 둔다.
face = img.crop((152, 152, 872, 872))  # 지름 720, 원형 테두리 포함
face_mask = Image.new('L', face.size, 0)
ImageDraw.Draw(face_mask).ellipse([0, 0, face.width - 1, face.height - 1], fill=255)
face_circle = Image.new('RGBA', face.size, (0, 0, 0, 0))
face_circle.paste(face, (0, 0), face_mask)

public = os.path.join(ROOT, 'public')

# 웹사이트 / PWA 로고: 둥근 사각형, 바깥은 투명.
for size in (1024, 512, 192, 180, 64, 32):
    rounded1024.resize((size, size), Image.LANCZOS).save(os.path.join(public, f'icon-{size}.png'))

rounded1024.resize((512, 512), Image.LANCZOS).save(os.path.join(public, 'logo.png'))

# 인앱 머리글 로고: 밝은 테마 위에서도 또렷하게 보이는 전용 파일.
inapp = on_bg(rounded1024, 256, 0.94, bg=(232, 245, 226, 255))
inapp.save(os.path.join(public, 'brand-mark.png'))

# Maskable: 그림은 가운데 80% 안전 구역에 둔다.
on_bg(rounded1024, 512, 0.78, bg=BG_MASKABLE).save(os.path.join(public, 'icon-maskable-512.png'))

# 둥근 모서리가 없는 사각형 아이콘 (iOS / Windows).
on_bg(rounded1024, 1024, 0.92, bg=BG_SQUARE).save(os.path.join(public, 'icon-square-1024.png'))

# APK: 기존 런처 아이콘 + 원형 아이콘 + 적응형 아이콘 전경.
and_res = os.path.join(ROOT, 'android/app/src/main/res')
legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for dpi, size in legacy.items():
    p = os.path.join(and_res, f'mipmap-{dpi}')
    os.makedirs(p, exist_ok=True)
    rounded1024.resize((size, size), Image.LANCZOS).save(os.path.join(p, 'ic_launcher.png'))
    circle1024.resize((size, size), Image.LANCZOS).save(os.path.join(p, 'ic_launcher_round.png'))

fe = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for dpi, size in fe.items():
    p = os.path.join(and_res, f'mipmap-{dpi}')
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    s = int(size * 0.66)
    art = face_circle.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(art, ((size - s) // 2, (size - s) // 2))
    canvas.save(os.path.join(p, 'ic_launcher_foreground.png'))

with open(os.path.join(and_res, 'values/ic_launcher_background.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#E8F5E2</color>\n</resources>\n')

# iOS single-size app icon (1024, no alpha), only when the iOS project exists.
ios_icon = os.path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
if os.path.isdir(os.path.dirname(ios_icon)):
    on_bg(rounded1024, 1024, 0.92, bg=BG_SQUARE).convert('RGB').save(ios_icon)

# EXE: 연한 그린 타일 위에 로고를 올린 사각형 아이콘.
build = os.path.join(ROOT, 'build')
os.makedirs(build, exist_ok=True)
square = on_bg(rounded1024, 1024, 0.90, bg=BG_WINDOWS).convert('RGB')
square.save(os.path.join(build, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
square.save(os.path.join(build, 'icon.png'))
print('icons written')
