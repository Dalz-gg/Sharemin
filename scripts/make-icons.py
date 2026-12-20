"""アプリのアイコン画像を作る（起動アニメーションと同じ「重なる 2 枚のカード」）

使い方: python3 scripts/make-icons.py assets/images   （Pillow が必要）
"""
from PIL import Image, ImageDraw
import sys
OUT = sys.argv[1]
PAPER=(243,240,232,255); CARD=(255,253,248,255); INK=(31,39,51,255); RED=(181,70,47,255); GREY=(140,146,155,255)
SS=4

def card(size, front, mono=None):
    s=int(size*SS); pad=s//2
    im=Image.new('RGBA',(s+2*pad,s+2*pad),(0,0,0,0)); d=ImageDraw.Draw(im)
    u=s/46; r=10*u; box=[pad,pad,pad+s,pad+s]
    if mono:
        d.rounded_rectangle(box,r,fill=mono)
        return im
    if not front:
        d.rounded_rectangle(box,r,fill=RED); return im
    bw=round(1.5*u)
    d.rounded_rectangle(box,r,fill=CARD,outline=INK,width=bw)
    x0=pad+9*u; x1=pad+s-9*u; y=pad+13*u; h=3*u
    d.rounded_rectangle([x0,y,x1,y+h],h/2,fill=INK)
    y+=h+6*u
    d.rounded_rectangle([x0,y,x0+(x1-x0)*0.6,y+h],h/2,fill=GREY)
    return im

def mark(canvas, card_size, cx, cy, mono=None):
    """カード 2 枚（起動アニメーションの最後の形）を canvas に描く"""
    W=canvas.width*SS
    big=Image.new('RGBA',(W,W),(0,0,0,0))
    off=11/46*card_size
    for front,dx,rot in [(False,-off,-4),(True,off,5)]:
        c=card(card_size,front,mono).rotate(-rot,resample=Image.BICUBIC,expand=False)
        # 前のカードの縁取りを mono のときは背景で抜く
        x=int((cx+dx)*SS-c.width/2); y=int(cy*SS-c.height/2)
        if mono and front:
            ring=card(card_size*1.07,False,(0,0,0,255)).rotate(-rot,resample=Image.BICUBIC)
            mask=Image.new('L',big.size,0); mask.paste(ring.split()[3],(int((cx+dx)*SS-ring.width/2),int(cy*SS-ring.height/2)))
            big.putalpha(Image.composite(Image.new('L',big.size,0),big.split()[3],mask))
        big.alpha_composite(c,(x,y))
    small=big.resize(canvas.size,Image.LANCZOS)
    canvas.alpha_composite(small)
    return canvas

# iOS / 共通のアイコン（1024・角は OS が丸める）
im=Image.new('RGBA',(1024,1024),PAPER); mark(im,440,512,512); im.convert('RGB').save(OUT+'/icon.png')
# Android アダプティブ：前景（安全域 66% の中に収める）・背景・単色
fg=Image.new('RGBA',(512,512),(0,0,0,0)); mark(fg,170,256,256); fg.save(OUT+'/android-icon-foreground.png')
Image.new('RGBA',(512,512),PAPER).save(OUT+'/android-icon-background.png')
mo=Image.new('RGBA',(432,432),(0,0,0,0)); mark(mo,143,216,216,mono=(255,255,255,255)); mo.save(OUT+'/android-icon-monochrome.png')
# Web のファビコン
fav=Image.new('RGBA',(192,192),(0,0,0,0)); d=ImageDraw.Draw(fav); d.rounded_rectangle([0,0,191,191],40,fill=PAPER); mark(fav,80,96,96)
fav.resize((48,48),Image.LANCZOS).save(OUT+'/favicon.png')
# 端末の起動画面：何も描かない（すぐにアプリの起動アニメーションに切り替わるため）
Image.new('RGBA',(228,213),(0,0,0,0)).save(OUT+'/splash-icon.png')

# Web 版をホーム画面に追加したときのアイコン（public/ に置く）
import os
PUB=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public')
big=Image.open(OUT+'/icon.png').convert('RGB')
big.resize((180,180),Image.LANCZOS).save(PUB+'/apple-touch-icon.png')
big.resize((192,192),Image.LANCZOS).save(PUB+'/icon-192.png')
big.resize((512,512),Image.LANCZOS).save(PUB+'/icon-512.png')
