"""アプリのアイコン・SNS 用のプレビュー画像を作る（起動アニメーションと同じ「重なる 2 枚のカード」）

使い方: python3 scripts/make-icons.py   （Pillow が必要。npm install のあとに実行）

- assets/images/ … スマホのアプリのアイコン（和紙の色）
- public/        … Web 版をホーム画面に追加したときのアイコン・ファビコン・SNS のプレビュー（海の色＝初期テーマ）
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ASSETS = os.path.join(ROOT, 'assets', 'images')
PUBLIC = os.path.join(ROOT, 'public')
FONTS = os.path.join(ROOT, 'node_modules', '@expo-google-fonts', 'zen-kaku-gothic-new')
SS = 4  # なめらかにするため、4 倍で描いてから縮める

# テーマの色（src/constants/theme.ts と同じ）
WASHI = dict(paper=(243, 240, 232), card=(255, 253, 248), ink=(31, 39, 51), primary=(181, 70, 47), sub=(140, 146, 155))
UMI = dict(paper=(238, 242, 242), card=(251, 253, 253), ink=(20, 40, 58), primary=(31, 95, 139), sub=(126, 141, 154))


def card(size, front, c, mono=None):
    s = int(size * SS)
    pad = s // 2
    im = Image.new('RGBA', (s + 2 * pad, s + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u = s / 46
    r = 10 * u
    box = [pad, pad, pad + s, pad + s]
    if mono:
        d.rounded_rectangle(box, r, fill=mono)
        return im
    if not front:
        d.rounded_rectangle(box, r, fill=c['primary'])
        return im
    d.rounded_rectangle(box, r, fill=c['card'], outline=c['ink'], width=round(1.5 * u))
    x0, x1, y, h = pad + 9 * u, pad + s - 9 * u, pad + 13 * u, 3 * u
    d.rounded_rectangle([x0, y, x1, y + h], h / 2, fill=c['ink'])
    y += h + 6 * u
    d.rounded_rectangle([x0, y, x0 + (x1 - x0) * 0.6, y + h], h / 2, fill=c['sub'])
    return im


def mark(canvas, card_size, cx, cy, c, mono=None):
    """カード 2 枚（起動アニメーションの最後の形）を canvas に描く"""
    big = Image.new('RGBA', (canvas.width * SS, canvas.height * SS), (0, 0, 0, 0))
    off = 11 / 46 * card_size
    for front, dx, rot in [(False, -off, -4), (True, off, 5)]:
        im = card(card_size, front, c, mono).rotate(-rot, resample=Image.BICUBIC)
        if mono and front:
            # 単色のときは、前のカードのまわりを少し抜いて 2 枚に見せる
            ring = card(card_size * 1.07, False, c, (0, 0, 0, 255)).rotate(-rot, resample=Image.BICUBIC)
            mask = Image.new('L', big.size, 0)
            mask.paste(ring.split()[3], (int((cx + dx) * SS - ring.width / 2), int(cy * SS - ring.height / 2)))
            big.putalpha(Image.composite(Image.new('L', big.size, 0), big.split()[3], mask))
        big.alpha_composite(im, (int((cx + dx) * SS - im.width / 2), int(cy * SS - im.height / 2)))
    canvas.alpha_composite(big.resize(canvas.size, Image.LANCZOS))
    return canvas


def square_icon(c, size=1024):
    im = Image.new('RGBA', (size, size), c['paper'] + (255,))
    return mark(im, 440 * size / 1024, size / 2, size / 2, c).convert('RGB')


def font(weight, size):
    return ImageFont.truetype(os.path.join(FONTS, weight, f'ZenKakuGothicNew_{weight}.ttf'), size)


def og_image(c):
    """SNS でリンクを送ったときに出るプレビュー（1200×630）"""
    W, H = 1200, 630
    im = Image.new('RGBA', (W, H), c['paper'] + (255,))
    d = ImageDraw.Draw(im)
    # 左にしるし、右に名前とひとこと
    mark(im, 230, 330, H / 2, c)
    x = 560
    d.text((x, 168), 'Sharemin', font=font('900Black', 104), fill=c['ink'])
    d.rectangle([x + 4, 304, x + 4 + 96, 308], fill=c['primary'])
    d.text((x, 340), '友達と、やりたいことも', font=font('700Bold', 44), fill=c['ink'])
    d.text((x, 400), '予定も思い出も。', font=font('700Bold', 44), fill=c['ink'])
    d.text((x, 482), 'リスト・カレンダー・ノート・トーク・アルバム', font=font('400Regular', 24), fill=c['sub'])
    # 下にテーマの色の帯
    d.rectangle([0, H - 14, W, H], fill=c['primary'])
    return im.convert('RGB')


if __name__ == '__main__':
    # スマホのアプリ（和紙）
    square_icon(WASHI).save(os.path.join(ASSETS, 'icon.png'))
    fg = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    mark(fg, 170, 256, 256, WASHI).save(os.path.join(ASSETS, 'android-icon-foreground.png'))
    Image.new('RGBA', (512, 512), WASHI['paper'] + (255,)).save(os.path.join(ASSETS, 'android-icon-background.png'))
    mo = Image.new('RGBA', (432, 432), (0, 0, 0, 0))
    mark(mo, 143, 216, 216, WASHI, mono=(255, 255, 255, 255)).save(os.path.join(ASSETS, 'android-icon-monochrome.png'))
    # 端末の起動画面：何も描かない（すぐにアプリの起動アニメーションに切り替わるため）
    Image.new('RGBA', (228, 213), (0, 0, 0, 0)).save(os.path.join(ASSETS, 'splash-icon.png'))

    # Web 版（海＝初期テーマ）
    web = square_icon(UMI)
    web.resize((180, 180), Image.LANCZOS).save(os.path.join(PUBLIC, 'apple-touch-icon.png'))
    web.resize((192, 192), Image.LANCZOS).save(os.path.join(PUBLIC, 'icon-192.png'))
    web.resize((512, 512), Image.LANCZOS).save(os.path.join(PUBLIC, 'icon-512.png'))
    fav = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    ImageDraw.Draw(fav).rounded_rectangle([0, 0, 191, 191], 40, fill=UMI['paper'])
    mark(fav, 80, 96, 96, UMI).resize((48, 48), Image.LANCZOS).save(os.path.join(ASSETS, 'favicon.png'))
    og_image(UMI).save(os.path.join(PUBLIC, 'og-image.png'))
