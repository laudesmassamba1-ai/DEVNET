#!/usr/bin/env python3
"""
Dessine les mots et les objets de DevNet (`public/stickers/*.svg`). Le catalogue
s'écrit ensuite avec `catalogue.py`.

    python3 scripts/stickers/build.py <archivo-900.ttf>

Chaque dessin est composé de pièces partagées. Une forme pleine
porte sa lumière en haut à gauche et son ombre en bas à droite ; son contour
est un ton plus sombre qu'elle, jamais noir. Un liseré fin détache la
silhouette d'un fond clair comme d'un fond sombre. Le mouvement ne joue que si
l'image est appelée avec `#v` — la grille de choix reste immobile.
"""
import math, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = TTFont(sys.argv[1]); GS = FONT.getGlyphSet(); CMAP = FONT.getBestCmap(); UPM = FONT['head'].unitsPerEm

INK='#1F120C'; ORANGE='#FF7A45'; CREAM='#FBEBD6'; RED='#E33A55'; PINK='#F39CC4'; YEL='#FFC044'
GREEN='#3DD58A'; DGREEN='#0F7F4A'; SKY='#84CFF8'; BLUE='#2F83B8'; COAT='#7E3A22'; COAT2='#4C2013'; WHITE='#FFFFFF'; GREY='#C2BCB4'
SLATE='#4A5963'; AMBER='#E89B1C'; TAUPE='#E5CBAE'; EDGE='#FFF9F1'

def mix(a,b,t):
    A,B=(tuple(int(h[i:i+2],16) for i in (1,3,5)) for h in (a,b))
    return '#%02X%02X%02X'%tuple(round(x+(y-x)*t) for x,y in zip(A,B))
def ombre(f,t=.24):
    # Une ombre de jaune tire vers l'orange : vers le noir, elle devient boue.
    chaud=int(f[1:3],16)>200 and int(f[3:5],16)>110 and int(f[5:7],16)<110
    return mix(f,'#8E2A08' if chaud else '#2A0C1E',t*(1.25 if chaud else 1))

# ── pièces de base ───────────────────────────────────────────────
# Une forme pleine prend un contour de sa propre couleur, assombrie.
def s(fill, sw=4, st=INK):
    if fill!='none' and st==INK and sw: st=ombre(fill,.42) if fill!=INK else '#3A2A22'; sw=min(sw,4)*.6
    return f'fill="{fill}" stroke="{st}" stroke-width="{sw:g}" stroke-linejoin="round" stroke-linecap="round"'
_n=[0]
def vol(tag, box, fill, sw):
    """L'ombre propre : la forme, plus claire, glissée vers la lumière et rognée par elle-même."""
    x0,y0,x1,y1=box; m=min(x1-x0,y1-y0)
    if fill in('none',INK) or not sw or m<17: return ''
    _n[0]+=1; k=f'k{_n[0]}'; d=max(2.2,min(7,m*.085))
    return (f'<!--j--><clipPath id="{k}"><{tag}/></clipPath><g clip-path="url(#{k})"><{tag} fill="{ombre(fill)}"/>'
            f'<{tag} fill="{fill}" transform="translate({-d:g} {-d:g})"/></g><!--/j-->')
def bbox(d):
    b=BoundsPen(None); parse_path(d,b); return b.bounds or (0,0,0,0)
def p(d, fill='none', sw=4, st=INK): return f'<path d="{d}" {s(fill,sw,st)}/>'+(vol(f'path d="{d}"',bbox(d),fill,sw) if fill!='none' else '')
def c(x,y,r,fill,sw=4,st=INK): return f'<circle cx="{x}" cy="{y}" r="{r}" {s(fill,sw,st)}/>'+vol(f'circle cx="{x}" cy="{y}" r="{r}"',(x-r,y-r,x+r,y+r),fill,sw)
def e(x,y,rx,ry,fill,sw=4,st=INK,rot=0):
    t=f' transform="rotate({rot} {x} {y})"' if rot else ''
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" {s(fill,sw,st)}{t}/>'+('' if rot else vol(f'ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}"',(x-rx,y-ry,x+rx,y+ry),fill,sw))
def r(x,y,w,h,rx,fill,sw=4,st=INK): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" {s(fill,sw,st)}/>'+vol(f'rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}"',(x,y,x+w,y+h),fill,sw)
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
def eyes(kind, x1, x2, y, k=1, on=INK):
    """`on` : la couleur des yeux dessinés au trait (clairs sur un pelage sombre)."""
    o=''
    def globe(x,dx=0,dy=0,q=9.2,ir=5.6): return e(x,y,q*k,(q-.4)*k,WHITE,0)+c(x+dx*k,y+dy*k,ir*k,INK,0)+c(x+(dx-1.9)*k,y+(dy-2.1)*k,1.9*k,WHITE,0)
    def cil(x,a,b,sw=3.4): return p(f'M{x-9.6*k:g} {y+a*k:g}Q{x:g} {y+b*k:g} {x+9.6*k:g} {y+a*k:g}',sw=sw*k,st=ombre(COAT2,.5) if on!=INK else INK)
    for i,x in enumerate((x1,x2)):
        sgn=-1 if i==0 else 1
        if kind=='rond': o+=(globe(x,.6*-sgn,.6)+cil(x,-3.6,-11.5)) if on!=INK else c(x,y,5.8*k,INK,0)+c(x-1.8*k,y-2.2*k,1.9*k,WHITE,0)
        elif kind=='grand': o+=globe(x,0,.6,10.6,5.4)
        elif kind=='larme': o+=globe(x,0,1.2,10,7.2)+c(x+2.6*k,y+3.4*k,2*k,SKY,0)
        elif kind=='joie': o+=p(f'M{x-7.5*k} {y+3*k}Q{x} {y-8*k} {x+7.5*k} {y+3*k}',sw=4.4*k,st=on)
        elif kind=='dodo': o+=p(f'M{x-7.5*k} {y-1*k}Q{x} {y+6.5*k} {x+7.5*k} {y-1*k}',sw=4.2*k,st=on)
        elif kind=='croix': o+=p(f'M{x-5*k} {y-5*k}L{x+5*k} {y+5*k}M{x+5*k} {y-5*k}L{x-5*k} {y+5*k}',sw=4.4*k,st=on)
        elif kind=='plat': o+=globe(x,1.4,1.6)+p(f'M{x-10.5*k} {y-10*k}H{x+10.5*k}V{y-1.6*k}H{x-10.5*k}Z',COAT if on!=INK else ombre(YEL,.2),0)+p(f'M{x-9.4*k} {y-1.6*k}H{x+9.4*k}',sw=3.4*k,st=ombre(COAT2,.5) if on!=INK else INK)
        elif kind=='cote': o+=globe(x,3.6,.6)
        elif kind=='haut': o+=globe(x,2,-3.6)
        elif kind=='fache': o+=globe(x,-1.6*sgn,1.4)+p(f'M{x+sgn*11*k} {y-14*k}V{y-7*k}L{x-sgn*10*k} {y+.5*k}V{y-14*k}Z',COAT if on!=INK else 'none',0)+p(f'M{x+sgn*10*k} {y-8*k}L{x-sgn*9*k} {y-.5*k}',sw=4.6*k,st=ombre(COAT2,.5) if on!=INK else INK)
        elif kind=='coeur': o+=heart(x,y,9.5*k,RED,0)
        elif kind=='etoile': o+=star(x,y,11*k,YEL,0)
        elif kind=='clin': o+=eyes('rond',x,x,y,k,on).replace('<!--i-->','').replace('<!--/i-->','') if i==0 and on==INK else (globe(x,.6,.6)+cil(x,-3.6,-11.5)) if i==0 else p(f'M{x-7*k} {y+1.5*k}Q{x} {y-4.5*k} {x+8*k} {y+1.5*k}',sw=4.4*k,st=on)
        elif kind=='spirale': o+=e(x,y,9.6*k,9.2*k,WHITE,0)+p(f'M{x} {y}q3 -3 4 1q-1 6 -6 4q-6 -4 -1 -9q7 -4 10 3',sw=2.4*k)
        elif kind=='triste': o+=(globe(x,0,1.8) if on!=INK else c(x,y,5.8*k,INK,0)+c(x-1.8*k,y-2.2*k,1.9*k,WHITE,0))+p(f'M{x+sgn*9*k} {y-8*k}L{x-sgn*6*k} {y-14*k}',sw=4*k,st=on)
    return I(o)
def mouth(kind,x,y,k=1,on=INK):
    if kind=='sourire': o=p(f'M{x-8*k} {y}Q{x} {y+9*k} {x+8*k} {y}',sw=4,st=on)
    elif kind=='rire': o=p(f'M{x-13*k} {y-3*k}H{x+13*k}Q{x+12*k} {y+14*k} {x} {y+14*k}Q{x-12*k} {y+14*k} {x-13*k} {y-3*k}Z',COAT2,0)+p(f'M{x-7*k} {y+10*k}Q{x} {y+4*k} {x+7*k} {y+10*k}Q{x} {y+15*k} {x-7*k} {y+10*k}Z',RED,0)
    elif kind=='o': o=e(x,y+2,5.5*k,7*k,COAT2,0)
    elif kind=='cri': o=e(x,y+4,10*k,13*k,COAT2,0)+e(x,y+11*k,5*k,3.6*k,RED,0)
    elif kind=='moue': o=p(f'M{x-8*k} {y+5*k}Q{x} {y-4*k} {x+8*k} {y+5*k}',sw=4,st=on)
    elif kind=='plat': o=p(f'M{x-8*k} {y+1}H{x+8*k}',sw=4,st=on)
    elif kind=='zigzag': o=p(f'M{x-11*k} {y+2}l5.500 -5l5.500 5l5.500 -5l5.500 5',sw=4,st=on)
    elif kind=='dents': o=r(x-12*k,y-4*k,24*k,11*k,5,WHITE,0)+p(f'M{x-5*k} {y-4*k}v{11*k}M{x+4*k} {y-4*k}v{11*k}',sw=2.4)
    elif kind=='langue': o=p(f'M{x-9*k} {y}Q{x} {y+7*k} {x+9*k} {y}',sw=4,st=on)+p(f'M{x} {y+4}v5a5 5 0 0 0 9 0v-7z',RED,0)
    elif kind=='bisou': o=p(f'M{x-3} {y-3}q8 1 2 4q8 2 -2 5',sw=3.6,st=on)
    elif kind=='coin': o=p(f'M{x-6*k} {y+2*k}Q{x+4*k} {y+6*k} {x+10*k} {y-3*k}',sw=4,st=on)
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

# ── la troupe ────────────────────────────────────────────────────
def cup(ey='rond', mo='sourire', fill=ORANGE, extra='', steam=True, back=''):
    st=g(p('M58 34c-7 -8 7 -12 0 -21M80 30c-7 -8 7 -12 0 -21M102 34c-7 -8 7 -12 0 -21',sw=6,st=GREY),'','mv') if steam else ''
    h=p('M116 66h10c18 0 18 36 0 36h-12',sw=12,st=ombre(fill,.24))+p('M115 65h10c18 0 18 36 0 36h-12',sw=8,st=fill)
    b=p('M36 50H122V106C122 126 108 138 90 138H68C50 138 36 126 36 106Z',fill)+e(79,50,43,10,CREAM)+I(e(79,51,35,6.5,COAT2,0))
    return back+st+h+b+eyes(ey,62,96,86)+mouth(mo,79,104)+I(p('M46 62V104',sw=5,st=mix(fill,WHITE,.4)))+extra
def laptop(ey='rond', mo='sourire', scr=SKY, extra='', back=''):
    b=r(26,30,108,78,10,INK)+I(r(34,38,92,62,4,scr,0))+p('M16 112H144L138 130H22Z',GREY)+I(p('M66 114H94L92 121H68Z',WHITE,0))
    return back+b+eyes(ey,62,98,62)+mouth(mo,80,80)+extra
def server(ey='rond', mo='sourire', extra='', back='', led=GREEN):
    b=r(36,20,88,118,12,SLATE)+I(r(46,30,68,24,5,INK,0)+c(56,42,4,led,0)+c(68,42,4,YEL,0)+p('M84 42H106',sw=4,st=GREY)+r(46,58,68,46,5,CREAM,0)+r(46,108,68,20,5,INK,0)+p('M54 118H90',sw=4,st=GREY)+c(104,118,4,led,0))
    return back+b+eyes(ey,65,95,76,.9)+mouth(mo,80,91,.85)+extra

# ── lettrages ────────────────────────────────────────────────────
def fit(lines, maxw, maxs): 
    return min(maxs, min(maxw/(twidth(l,1)-0.01*len(l)) for l in lines))
def socle(d, fill, h=7):
    """L'épaisseur d'une plaque : la même forme, plus sombre, posée dessous."""
    return g(p(d,ombre(fill,.46),0),f'translate(0 {h})')+p(d,fill,0)
def rr(x,y,w,h,q): return f'M{x+q} {y}H{x+w-q}A{q} {q} 0 0 1 {x+w} {y+q}V{y+h-q}A{q} {q} 0 0 1 {x+w-q} {y+h}H{x+q}A{q} {q} 0 0 1 {x} {y+h-q}V{y+q}A{q} {q} 0 0 1 {x+q} {y}Z'
def sceau(q,n,a):
    """Un bord en vagues douces, à la place des pointes."""
    pts=[(80+(q+a*math.cos(n*t))*math.cos(t),78+(q+a*math.cos(n*t))*math.sin(t)) for t in (2*math.pi*i/(n*14) for i in range(n*14))]
    return 'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
def mot(lines, forme, fill, ink=INK, rot=-4, maxs=46, deco='', back=''):
    rot=0
    lines=lines.split('|'); W={'bulle':122,'plaque':126,'eclat':100,'tampon':114,'term':116,'rond':96,'ruban':116,'panneau':92}[forme]
    size=fit(lines,W,maxs); lh=size*.98; H=lh*len(lines); cy=80
    top=cy-H/2+size*.80
    if forme=='bulle':
        top-=6; h=H+34; y=74-h/2; q=24; b=socle(f'M{8+q} {y}H{152-q}A{q} {q} 0 0 1 152 {y+q}V{y+h-q}A{q} {q} 0 0 1 {152-q} {y+h}H66C62 {y+h+12} 52 {y+h+19} 38 {y+h+20}C44 {y+h+12} 45 {y+h+6} 43 {y+h}H{8+q}A{q} {q} 0 0 1 8 {y+h-q}V{y+q}A{q} {q} 0 0 1 {8+q} {y}Z',fill)
    elif forme=='plaque': h=H+34; b=socle(rr(6,78-h/2,148,h,22),fill); top-=2
    elif forme=='eclat': b=socle(sceau(68,12,4.2),fill); top-=2
    elif forme=='rond': b=socle('M80 12A66 66 0 1 1 79.900 12Z',fill); top-=2
    elif forme=='tampon': h=H+36; b=socle(rr(6,78-h/2,148,h,16),CREAM)+I(r(14,78-h/2+8,132,h-16,10,'none',4,fill)); ink=fill; top-=2
    elif forme=='term':
        h=H+54; y=78-h/2; b=socle(rr(8,y,144,h,18),'#2B2530')+I(p(f'M8 {y+22}V{y+18}a18 18 0 0 1 18 -18H134a18 18 0 0 1 18 18V{y+22}Z',fill,0)+c(26,y+11.5,3.6,INK,0)+c(38,y+11.5,3.6,INK,0)+c(50,y+11.5,3.6,INK,0)); top+=9; ink=fill if ink==INK else ink
    elif forme=='ruban': h=H+30; y=78-h/2; b=p(f'M2 {y+14}H34V{y+h+14}H2L13 {y+h/2+14}Z',ombre(fill,.42),0)+p(f'M158 {y+14}H126V{y+h+14}H158L147 {y+h/2+14}Z',ombre(fill,.42),0)+socle(rr(14,y,132,h,8),fill); top-=2
    elif forme=='panneau': b=socle('M53 10H107L148 51V105L107 146H53L12 105V51Z',fill)+I(p('M57 20H103L138 55V101L103 136H57L22 101V55Z','none',4,WHITE)); top-=2
    t=I(''.join(text(l,80,top+i*lh,size,ink) for i,l in enumerate(lines)))
    return g(back+b+t+deco,f'rotate({rot} 80 80)')

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'troupe.py'),encoding='utf-8').read())

# ── assemblage ───────────────────────────────────────────────────
def outline(svg):
    svg=re.sub(r'<!--j-->.*?<!--/j-->','',svg,flags=re.S)
    svg=re.sub(r'<!--i-->.*?<!--/i-->','',svg,flags=re.S)
    def fx(m):
        tag,at=m.group(1),m.group(2)
        sw=float((re.search(r'stroke-width="([\d.]+)"',at) or [0,'0'])[1]); none='fill="none"' in at
        at=re.sub(r'\s(fill|stroke|stroke-width|stroke-linejoin|stroke-linecap)="[^"]*"','',' '+at)
        return f'<{tag}{at} stroke-width="{sw+7:g}"{" fill=%snone%s"%(chr(34),chr(34)) if none else ""}/>'
    return re.sub(r'<(path|circle|ellipse|rect)\s([^>]*?)/>',fx,svg)
# Des mouvements lents, qui se posent : rien ne tremble, rien ne penche.
CSS={
 'bob':'.w{animation:a 1.3s cubic-bezier(.45,0,.55,1) 2 alternate}@keyframes a{to{transform:translateY(-6px)}}',
 'wob':'.w{animation:a 1.1s cubic-bezier(.45,0,.55,1) 2 alternate}@keyframes a{to{transform:translate(4px,-3px)}}',
 'shk':'.w{animation:a .9s cubic-bezier(.45,0,.55,1) 2 alternate}@keyframes a{to{transform:scale(1.05)}}',
 'pop':'.w{animation:a .7s cubic-bezier(.22,.8,.25,1)}@keyframes a{from{transform:scale(.86)}}',
 'nod':'.w{animation:a 1.4s cubic-bezier(.45,0,.55,1) 2 alternate}@keyframes a{to{transform:translateY(4px)}}',
}
SUB='.mv{animation:m 1.2s cubic-bezier(.22,.8,.25,1) both}@keyframes m{from{opacity:0;transform:translateY(9px)}}.fl{animation:f .9s ease-in-out 4 alternate}@keyframes f{to{transform:scale(1.04,1.08)}}.th{}'
def clean(x): return re.sub(r'<!--/?[ij]-->','',x)
def num(x): return re.sub(r'(\d+\.\d{2,})',lambda m:f'{float(m[1]):.1f}',x)
# Ceux dont le dessin déborde du cadre commun ont le leur : x, y, côté.
CADRES={"forfait":[-8,-9,175],"mot-bienvenue":[-11,-10,180],"mot-corrige":[-7,-7,174],"mot-courage":[-10,-10,180],"mot-ensemble":[-10,-11,181],"mot-lgtm":[-9,-9,177],"mot-prod":[-8,-8,176],"mot-urgent":[-8,-8,175],"pc-feu":[-21,-36,202],"serveur-ko":[-7,-8,174]}
def main():
    out=os.path.join(ROOT,'public','stickers'); os.makedirs(out,exist_ok=True)
    names=set()
    for pack,items in PACKS:
        for key,label,mv,art in items:
            assert key not in names,key; names.add(key)
            _n[0]=0; css=CSS[mv]+(SUB if 'class="mv"' in art or 'class="fl"' in art else '')
            css=re.sub(r'(?<![\w@}])\.(w|mv|fl)\{(?=animation)',r'#v:target .\1{',css); css=re.sub(r'\}\.(mv|fl)\{',r'}#v:target .\1{',css).replace('.th{}','')
            cx,cy,side=CADRES.get(key,(-6,-6,172))
            svg=num(f'<svg xmlns="http://www.w3.org/2000/svg" id="v" viewBox="{cx} {cy} {side} {side}"><style>.w,.mv,.fl{{transform-box:fill-box;transform-origin:50% 60%}}@media(prefers-reduced-motion:no-preference){{{css}}}</style><g class="w"><g fill="{EDGE}" stroke="{EDGE}" stroke-linejoin="round" stroke-linecap="round">{outline(art)}</g>{clean(art)}</g></svg>')
            open(os.path.join(out,key+'.svg'),'w',encoding='utf-8').write(svg)
    print(len(names),'dessins ; lancer ensuite catalogue.py')
if __name__=='__main__': main()
