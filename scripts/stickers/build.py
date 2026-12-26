#!/usr/bin/env python3
"""
Dessine les stickers de la maison (`public/stickers/*.svg`) et leur
catalogue (`lib/sticker-house.json`).

    python3 scripts/stickers/build.py <archivo-900.ttf>

Chaque sticker est composé de pièces partagées (têtes, yeux, bouches,
accessoires) : la troupe garde ainsi le même trait partout. Le liseré blanc
de découpe est dessiné sous la silhouette, le mouvement ne joue que si
l'image est appelée avec `#v` — la grille de choix reste immobile.
"""
import json, math, os, re, sys,uuid
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = TTFont(sys.argv[1]); GS = FONT.getGlyphSet(); CMAP = FONT.getBestCmap(); UPM = FONT['head'].unitsPerEm

INK='#241007'; ORANGE='#FF7A45'; CREAM='#FFF1DE'; RED='#E5304F'; PINK='#F9A8D4'; YEL='#FFC53D'
GREEN='#3DDC84'; DGREEN='#12894D'; SKY='#7DD3FC'; BLUE='#2F8FC4'; COAT='#8C3B22'; COAT2='#6B2A17'; WHITE='#FFFFFF'; GREY='#C9C3BA'

# ── pièces de base ───────────────────────────────────────────────
def s(fill, sw=4, st=INK): return f'fill="{fill}" stroke="{st}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"'
def p(d, fill='none', sw=4, st=INK): return f'<path d="{d}" {s(fill,sw,st)}/>'
def c(x,y,r,fill,sw=4,st=INK): return f'<circle cx="{x}" cy="{y}" r="{r}" {s(fill,sw,st)}/>'
def e(x,y,rx,ry,fill,sw=4,st=INK,rot=0):
    t=f' transform="rotate({rot} {x} {y})"' if rot else ''
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" {s(fill,sw,st)}{t}/>'
def r(x,y,w,h,rx,fill,sw=4,st=INK): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" {s(fill,sw,st)}/>'
def g(inner, t='', cls=''): return f'<g{f" class={chr(34)}{cls}{chr(34)}" if cls else ""}{f" transform={chr(34)}{t}{chr(34)}" if t else ""}>{inner}</g>'
def I(inner): return f'<!--i-->{inner}<!--/i-->'      # détail intérieur : hors du liseré
def F(fill): return 0

def text(t, x, y, size, fill=INK, track=-0.01, st=None, sw=0):
    k=size/UPM; w=0; parts=[]
    adv=[]
    for ch in t:
        n=CMAP.get(ord(ch)); 
        if n is None: raise SystemExit(f'glyphe absent : {ch!r}')
        adv.append((n,GS[n].width*k+track*size))
    w=sum(a for _,a in adv); cx=x-w/2
    for n,a in adv:
        pen=SVGPathPen(GS, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); GS[n].draw(TransformPen(pen,(k,0,0,-k,cx,y))); parts.append(pen.getCommands()); cx+=a
    return f'<path d="{"".join(parts)}" fill="{fill}" stroke="{st or fill}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"/>'
def twidth(t,size): return sum(GS[CMAP[ord(ch)]].width for ch in t)*size/UPM

# ── visages ──────────────────────────────────────────────────────
def eyes(kind, x1, x2, y, k=1):
    o=''
    for i,x in enumerate((x1,x2)):
        sgn=-1 if i==0 else 1
        if kind=='rond': o+=c(x,y,5.5*k,INK,0)+c(x+1.8*k,y-2*k,1.9*k,WHITE,0)
        elif kind=='grand': o+=c(x,y,9.5*k,WHITE,3)+c(x+.5,y+1,5.4*k,INK,0)+c(x+2.6*k,y-1.6*k,1.9*k,WHITE,0)
        elif kind=='larme': o+=c(x,y,9.5*k,INK,0)+c(x+3*k,y-3*k,3.2*k,WHITE,0)+c(x-3*k,y+3.4*k,1.9*k,WHITE,0)
        elif kind=='joie': o+=p(f'M{x-6.5*k} {y+2.5*k}Q{x} {y-7*k} {x+6.5*k} {y+2.5*k}',sw=4)
        elif kind=='dodo': o+=p(f'M{x-6.5*k} {y-1.5*k}Q{x} {y+6*k} {x+6.5*k} {y-1.5*k}',sw=4)
        elif kind=='croix': o+=p(f'M{x-5*k} {y-5*k}L{x+5*k} {y+5*k}M{x+5*k} {y-5*k}L{x-5*k} {y+5*k}',sw=4.4)
        elif kind=='plat': o+=c(x,y,8.5*k,WHITE,3)+c(x,y+1.5*k,4.6*k,INK,0)+p(f'M{x-8.5*k} {y-2.5*k}H{x+8.5*k}',sw=5)
        elif kind=='cote': o+=c(x,y,8.5*k,WHITE,3)+c(x+4*k,y+.5*k,4.4*k,INK,0)
        elif kind=='haut': o+=c(x,y,9*k,WHITE,3)+c(x+1.5,y-4*k,4.4*k,INK,0)
        elif kind=='fache': o+=c(x,y,5.6*k,INK,0)+p(f'M{x+sgn*8*k} {y-12*k}L{x-sgn*6*k} {y-6*k}',sw=5)
        elif kind=='coeur': o+=heart(x,y,9*k,RED,2.4)
        elif kind=='etoile': o+=star(x,y,10*k,YEL,2.6)
        elif kind=='clin': o+= (c(x,y,5.6*k,INK,0)+c(x+1.8*k,y-2*k,1.9*k,WHITE,0)) if i==0 else p(f'M{x-7*k} {y-3*k}L{x+4*k} {y+1*k}L{x-7*k} {y+5*k}',sw=4.2)
        elif kind=='spirale': o+=c(x,y,9.5*k,WHITE,3)+p(f'M{x} {y}q3 -3 4 1q-1 6 -6 4q-6 -4 -1 -9q7 -4 10 3',sw=2.4)
        elif kind=='triste': o+=c(x,y,5.6*k,INK,0)+c(x+1.8*k,y-2*k,1.9*k,WHITE,0)+p(f'M{x+sgn*7*k} {y-9*k}L{x-sgn*5*k} {y-13*k}',sw=4)
    return I(o)
def mouth(kind,x,y,k=1):
    if kind=='sourire': o=p(f'M{x-8*k} {y}Q{x} {y+9*k} {x+8*k} {y}',sw=4)
    elif kind=='rire': o=p(f'M{x-13*k} {y-3*k}H{x+13*k}Q{x+12*k} {y+14*k} {x} {y+14*k}Q{x-12*k} {y+14*k} {x-13*k} {y-3*k}Z',COAT2,4)+p(f'M{x-7*k} {y+10*k}Q{x} {y+4*k} {x+7*k} {y+10*k}Q{x} {y+15*k} {x-7*k} {y+10*k}Z',RED,0)
    elif kind=='o': o=e(x,y+2,5.5*k,7*k,COAT2,3.4)
    elif kind=='cri': o=e(x,y+4,10*k,13*k,COAT2,4)+e(x,y+11*k,5*k,3.6*k,RED,0)
    elif kind=='moue': o=p(f'M{x-8*k} {y+5*k}Q{x} {y-4*k} {x+8*k} {y+5*k}',sw=4)
    elif kind=='plat': o=p(f'M{x-8*k} {y+1}H{x+8*k}',sw=4)
    elif kind=='zigzag': o=p(f'M{x-11*k} {y+2}l5.500 -5l5.500 5l5.500 -5l5.500 5',sw=4)
    elif kind=='dents': o=r(x-12*k,y-4*k,24*k,11*k,5,WHITE,3.6)+p(f'M{x-5*k} {y-4*k}v{11*k}M{x+4*k} {y-4*k}v{11*k}',sw=2.4)
    elif kind=='langue': o=p(f'M{x-9*k} {y}Q{x} {y+7*k} {x+9*k} {y}',sw=4)+p(f'M{x} {y+4}v5a5 5 0 0 0 9 0v-7z',RED,3)
    elif kind=='bisou': o=p(f'M{x-3} {y-3}q8 1 2 4q8 2 -2 5',sw=3.6)
    elif kind=='coin': o=p(f'M{x-6*k} {y+2*k}Q{x+4*k} {y+6*k} {x+10*k} {y-3*k}',sw=4)
    else: o=''
    return I(o)
def heart(x,y,q,fill=RED,sw=4): return p(f'M{x} {y+q}C{x-q*1.9} {y-q*.1} {x-q*1.1} {y-q*1.25} {x} {y-q*.35}C{x+q*1.1} {y-q*1.25} {x+q*1.9} {y-q*.1} {x} {y+q}Z',fill,sw)
def star(x,y,q,fill=YEL,sw=4,n=5,inner=.5,rot=-90):
    pts=[]
    for i in range(n*2):
        a=math.radians(rot+i*180/n); rr=q if i%2==0 else q*inner
        pts.append(f'{x+rr*math.cos(a):.1f} {y+rr*math.sin(a):.1f}')
    return p('M'+'L'.join(pts)+'Z',fill,sw)
def drop(x,y,q,fill=SKY,sw=3): return p(f'M{x} {y-q*1.5}C{x+q*1.2} {y-q*.1} {x+q} {y+q} {x} {y+q}C{x-q} {y+q} {x-q*1.2} {y-q*.1} {x} {y-q*1.5}Z',fill,sw)
def flame(x,y,q,sw=4): return g(p(f'M{x} {y-q*1.5}C{x+q*.3} {y-q*.7} {x+q} {y-q*.5} {x+q*.95} {y+q*.25}C{x+q*.9} {y+q} {x-q*.9} {y+q} {x-q*.95} {y+q*.25}C{x-q*.95} {y-q*.2} {x-q*.5} {y-q*.4} {x-q*.45} {y-q*.8}C{x-q*.2} {y-q*.6} {x-q*.1} {y-q*.9} {x} {y-q*1.5}Z',ORANGE,sw)+I(p(f'M{x} {y-q*.4}C{x+q*.6} {y+q*.1} {x+q*.45} {y+q*.7} {x} {y+q*.7}C{x-q*.45} {y+q*.7} {x-q*.5} {y+q*.1} {x} {y-q*.4}Z',YEL,0)),'','fl')
def zzz(x,y): return g(text('z',x,y,20,BLUE,st=BLUE,sw=1)+text('z',x+13,y-13,27,BLUE,st=BLUE,sw=1),'','mv')
def paw(x,y,q=11,fill=COAT): return c(x,y,q,fill)
def thumb(x,y,fill=COAT,flip=1,up=1):
    return g(p('M-9 -2h6l4 -13c1 -5 9 -4 8 2l-1.500 8h9c6 0 6 7 3 8c3 2 2 7 -2 7c1 3 -1 6 -5 6h-14l-7.500 -3z',fill)+I(p('M9 3h9M8 10h8',sw=2.6)), f'translate({x} {y}) scale({flip} {up})','th')

# ── la troupe ────────────────────────────────────────────────────
def oka(ey='rond', mo='sourire', blush=True, extra='', back='', brow=''):
    """L'okapi : la mascotte, celle du logo."""
    ears=p('M44 56C22 52 14 36 18 24C34 22 50 34 55 47Z',COAT)+p('M116 56C138 52 146 36 142 24C126 22 110 34 105 47Z',COAT)
    ears+=I(p('M42 49C29 46 24 38 25 31C35 32 44 39 48 46Z',PINK,0)+p('M118 49C131 46 136 38 135 31C125 32 116 39 112 46Z',PINK,0))
    horns=p('M66 40V24a5 5 0 0 1 10 0V38Z',COAT2)+p('M84 38V24a5 5 0 0 1 10 0V40Z',COAT2)
    head=p('M80 34C108 34 122 52 121 74C120 88 114 96 112 108C109 126 96 136 80 136C64 136 51 126 48 108C46 96 40 88 39 74C38 52 52 34 80 34Z',COAT)
    face=I(p('M80 88C99 88 110 98 109.500 109C107 125 95 134 80 134C65 134 53 125 50.500 109C50 98 61 88 80 88Z',CREAM,0)
        +p('M41.500 76C52 74 58 82 56 91C52 94 48 94 45 92C43 87 41.500 82 41.500 76Z',CREAM,0)+p('M118.500 76C108 74 102 82 104 91C108 94 112 94 115 92C117 87 118.500 82 118.500 76Z',CREAM,0)
        +p('M73 38h14M72 46h16',sw=4,st=CREAM)
        +e(72,101,3,4,INK,0)+e(88,101,3,4,INK,0))
    bl=I(e(49,99,6,4,PINK,0)+e(111,99,6,4,PINK,0)) if blush else ''
    return back+g(ears,'','ear')+horns+head+face+eyes(ey,61,99,71)+mouth(mo,80,113)+bl+extra
def duck(ey='rond', mo='', extra='', back='', body=YEL, bill=ORANGE, ouvert=False):
    """Le canard de débogage : il écoute, il ne juge pas."""
    b=p('M28 104C20 92 22 80 30 78C38 82 46 88 60 88H104C124 88 138 98 136 114C134 130 118 138 88 138H72C46 138 30 126 28 104Z',body)
    w=I(p('M74 108C82 100 104 100 114 108C110 122 86 126 74 108Z','#F2A91C',3.4))
    h=c(92,58,34,body)
    beak=(p('M116 52C130 46 144 50 146 56C140 60 128 62 117 60Z',bill)+p('M116 62C126 62 136 66 138 72C130 78 118 74 114 68Z',bill)) if ouvert else p('M116 54C130 50 146 54 147 61C142 70 126 72 115 68Z',bill)+I(p('M119 62C128 62 136 62 143 61',sw=2.6))
    return back+b+w+h+beak+eyes(ey,84,107,50,.95)+I(e(82,68,6,4,ORANGE,0))+extra
def bug(ey='rond', mo='sourire', body=GREEN, extra='', back=''):
    """Le bug : mignon, donc dangereux."""
    legs=p('M38 84L18 74M36 100H14M42 116L22 130M122 84L142 74M124 100H146M118 116L138 130',sw=6)
    ant=p('M64 40C60 26 50 20 42 22M96 40C100 26 110 20 118 22',sw=5)+c(41,22,5.5,RED)+c(119,22,5.5,RED)
    bod=e(80,98,46,42,body)
    d=I(p('M80 74V139',sw=4)+c(55,104,7.5,INK,0)+c(105,104,7.5,INK,0)+c(64,125,5.500,INK,0)+c(96,125,5.500,INK,0))
    hd=p('M80 32C104 32 116 46 115 62C114 78 100 84 80 84C60 84 46 78 45 62C44 46 56 32 80 32Z',INK)
    fc=I(p('M80 40C99 40 108 50 107 61C106 73 95 78 80 78C65 78 54 73 53 61C52 50 61 40 80 40Z',CREAM,0))
    return back+g(legs,'','leg')+ant+bod+d+hd+fc+eyes(ey,67,93,56,.85)+mouth(mo,80,67,.72)+extra
def cup(ey='rond', mo='sourire', fill=ORANGE, extra='', steam=True, back=''):
    st=g(p('M58 34c-7 -8 7 -12 0 -21M80 30c-7 -8 7 -12 0 -21M102 34c-7 -8 7 -12 0 -21',sw=6,st=GREY),'','mv') if steam else ''
    h=p('M116 66h10c18 0 18 36 0 36h-12',sw=15)+p('M116 66h10c18 0 18 36 0 36h-12',sw=7,st=fill)
    b=p('M36 50H122V106C122 126 108 138 90 138H68C50 138 36 126 36 106Z',fill)+e(79,50,43,10,CREAM)+I(e(79,51,35,6.5,COAT2,0))
    return back+st+h+b+eyes(ey,62,96,86)+mouth(mo,79,104)+I(e(50,100,6,4,PINK,0)+e(108,100,6,4,PINK,0))+extra
def laptop(ey='rond', mo='sourire', scr=SKY, extra='', back=''):
    b=r(26,30,108,78,10,INK)+I(r(34,38,92,62,4,scr,0))+p('M16 112H144L138 130H22Z',GREY)+I(p('M66 114H94L92 121H68Z',WHITE,0))
    return back+b+eyes(ey,62,98,62)+mouth(mo,80,80)+extra
def server(ey='rond', mo='sourire', extra='', back='', led=GREEN):
    b=r(36,20,88,118,12,'#5E6B73')+I(r(46,30,68,24,5,INK,0)+c(56,42,4,led,0)+c(68,42,4,YEL,0)+p('M84 42H106',sw=4,st=GREY)+r(46,58,68,46,5,CREAM,0)+r(46,108,68,20,5,INK,0)+p('M54 118H90',sw=4,st=GREY)+c(104,118,4,led,0))
    return back+b+eyes(ey,65,95,76,.9)+mouth(mo,80,91,.85)+extra
def dodu(fill, ey, mo, extra='', back='', shape=None):
    b=shape or p('M80 26C116 26 134 50 134 84C134 118 114 136 80 136C46 136 26 118 26 84C26 50 44 26 80 26Z',fill)
    return back+b+eyes(ey,60,100,76)+mouth(mo,80,96)+extra

# ── lettrages ────────────────────────────────────────────────────
def fit(lines, maxw, maxs): 
    return min(maxs, min(maxw/(twidth(l,1)-0.01*len(l)) for l in lines))
def mot(lines, forme, fill, ink=INK, rot=-4, maxs=46, deco='', back=''):
    lines=lines.split('|'); W={'bulle':112,'plaque':124,'eclat':88,'tampon':112,'term':112,'rond':86,'ruban':122,'panneau':74}[forme]
    size=fit(lines,W,maxs); lh=size*.98; H=lh*len(lines); cy=80
    top=cy-H/2+size*.80
    if forme=='bulle':
        top-=6; h=H+30; y=74-h/2; b=p(f'M30 {y}H130a18 18 0 0 1 18 18V{y+h-18}a18 18 0 0 1 -18 18H70L50 {y+h+20}L48 {y+h}H30a18 18 0 0 1 -18 -18V{y+18}a18 18 0 0 1 18 -18Z',fill)
    elif forme=='plaque': h=H+28; b=r(8,80-h/2,144,h,18,fill)
    elif forme=='eclat': b=star(80,80,74,fill,4,14,.80)
    elif forme=='rond': b=c(80,80,66,fill)+I(c(80,80,57,'none',2.6,ink))
    elif forme=='tampon': h=H+30; b=r(8,80-h/2,144,h,10,CREAM,6,fill)+I(r(16,80-h/2+8,128,h-16,5,'none',2.6,fill)); ink=fill
    elif forme=='term':
        h=H+48; y=80-h/2; b=r(10,y,140,h,14,INK)+I(p(f'M10 {y+20}V{y+14}a14 14 0 0 1 14 -14H136a14 14 0 0 1 14 14V{y+20}Z',fill,0)+c(24,y+10.5,3.6,RED,0)+c(35,y+10.5,3.6,CREAM,0)+c(46,y+10.5,3.6,DGREEN,0)); top+=10; ink=fill if ink==INK else ink
    elif forme=='ruban': h=H+24; y=80-h/2; b=p(f'M4 {y+12}H30V{y+h+12}H4L14 {y+h/2+12}Z',COAT2)+p(f'M156 {y+12}H130V{y+h+12}H156L146 {y+h/2+12}Z',COAT2)+r(16,y,128,h,6,fill)
    elif forme=='panneau': b=p('M53 12H107L148 53V107L107 148H53L12 107V53Z',fill)+I(p('M56.500 21H103.500L139 56.500V103.500L103.500 139H56.500L21 103.500V56.500Z','none',3,WHITE))
    t=I(''.join(text(l,80,top+i*lh,size,ink) for i,l in enumerate(lines)))
    return g(back+b+t+deco,f'rotate({rot} 80 80)')

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'troupe.py'),encoding='utf-8').read())

# ── assemblage ───────────────────────────────────────────────────
def outline(svg):
    svg=re.sub(r'<!--i-->.*?<!--/i-->','',svg,flags=re.S)
    def fx(m):
        tag,at=m.group(1),m.group(2)
        sw=float((re.search(r'stroke-width="([\d.]+)"',at) or [0,'0'])[1]); none='fill="none"' in at
        at=re.sub(r'\s(fill|stroke|stroke-width|stroke-linejoin|stroke-linecap)="[^"]*"','',' '+at)
        return f'<{tag}{at} stroke-width="{sw+11:g}"{" fill=%snone%s"%(chr(34),chr(34)) if none else ""}/>'
    return re.sub(r'<(path|circle|ellipse|rect)\s([^>]*?)/>',fx,svg)
CSS={
 'bob':'.w{animation:a .7s ease-in-out 4 alternate}@keyframes a{to{transform:translateY(-7px)}}',
 'wob':'.w{animation:a .32s ease-in-out 8 alternate}@keyframes a{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}',
 'shk':'.w{animation:a .09s linear 22 alternate}@keyframes a{from{transform:translate(-2.5px,1px)}to{transform:translate(2.5px,-1px)}}',
 'pop':'.w{animation:a .5s cubic-bezier(.2,1.5,.4,1) 2}@keyframes a{0%{transform:scale(.6) rotate(-8deg)}60%{transform:scale(1.06)}}',
 'nod':'.w{animation:a .45s ease-in-out 6 alternate;transform-origin:50% 92%}@keyframes a{to{transform:scaleY(.93) scaleX(1.03)}}',
}
SUB='.mv{animation:m .8s ease-in-out 4 alternate}@keyframes m{from{opacity:.35;transform:translateY(5px)}to{transform:translateY(-3px)}}.fl{animation:f .22s ease-in-out 12 alternate}@keyframes f{to{transform:scale(1.07,.9)}}.th{}'
def clean(x): return re.sub(r'<!--/?i-->','',x)
def num(x): return re.sub(r'(\d+\.\d{2,})',lambda m:f'{float(m[1]):.1f}',x)
# Ceux dont le dessin déborde du cadre commun ont le leur : x, y, côté.
CADRES={"ampoule":[-11,-16,182],"bug-ecrase":[-7,-7,173],"bug-prod":[-10,-10,179],"canard-coin":[-10,-8,176],"canard-colere":[-9,-11,177],"canard-fete":[-12,-18,184],"forfait":[-8,-9,175],"fusee":[-11,-9,182],"mot-bienvenue":[-11,-10,180],"mot-corrige":[-7,-7,174],"mot-courage":[-10,-10,180],"mot-ensemble":[-10,-11,181],"mot-lgtm":[-9,-9,177],"mot-prod":[-8,-8,176],"mot-urgent":[-8,-8,175],"oka-colere":[-8,-9,175],"oka-feu":[-20,-34,200],"oka-ko":[-9,-11,177],"oka-roi":[-8,-9,175],"oka-salut":[-6,-10,179],"pc-feu":[-21,-36,202],"serveur-ko":[-7,-8,174],"taxi":[-13,-10,179]}
NS=uuid.UUID('5d0e7a2c-1f4b-4c9e-9a53-0d5e6b7c8f90')
def main():
    out=os.path.join(ROOT,'public','stickers'); os.makedirs(out,exist_ok=True); cat=[]
    names=set()
    for pack,items in PACKS:
        for key,label,mv,art in items:
            assert key not in names,key; names.add(key)
            css=CSS[mv]+(SUB if 'class="mv"' in art or 'class="fl"' in art else '')
            css=re.sub(r'(?<![\w@}])\.(w|mv|fl)\{(?=animation)',r'#v:target .\1{',css); css=re.sub(r'\}\.(mv|fl)\{',r'}#v:target .\1{',css).replace('.th{}','')
            cx,cy,side=CADRES.get(key,(-6,-6,172))
            svg=num(f'<svg xmlns="http://www.w3.org/2000/svg" id="v" viewBox="{cx} {cy} {side} {side}"><style>.w,.mv,.fl{{transform-box:fill-box;transform-origin:50% 60%}}@media(prefers-reduced-motion:no-preference){{{css}}}</style><g class="w"><g fill="#fff" stroke="#fff" stroke-linejoin="round" stroke-linecap="round">{outline(art)}</g>{clean(art)}</g></svg>')
            open(os.path.join(out,key+'.svg'),'w',encoding='utf-8').write(svg)
            # L'identifiant suit le nom du fichier : réordonner la troupe ne
            # change pas ce qu'un ancien message affiche.
            cat.append({'id':str(uuid.uuid5(NS,key)),'name':key,'label':label,'pack':pack})
    json.dump(cat,open(os.path.join(ROOT,'lib','sticker-house.json'),'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    print(len(cat),'stickers')
if __name__=='__main__': main()
