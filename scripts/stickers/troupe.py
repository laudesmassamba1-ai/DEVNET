# La distribution : chaque ligne est (fichier, nom lisible, mouvement, dessin).
# Exécuté par build.py, qui fournit les pièces.

def signe(t, y=128, fill=CREAM, ink=INK, w=96):
    """Une pancarte tenue sous le menton."""
    z=fit([t],w-14,24)
    return r(80-w/2,y-17,w,30,7,fill)+I(text(t,80,y-2+z*.36,z,ink))+paw(80-w/2,y,9)+paw(80+w/2,y,9)
lunettes=r(42,60,36,22,8,INK)+r(82,60,36,22,8,INK)+p('M76 68H84',sw=5)+I(p('M50 66l8 0M90 66l8 0',sw=3.4,st=WHITE))
rondes=I(c(61,71,15,'none',4)+c(99,71,15,'none',4)+p('M76 70Q80 66 84 70',sw=4))
casque=p('M34 78C30 8 130 8 126 78',sw=12)+p('M34 78C30 8 130 8 126 78',sw=5,st=RED)+r(24,68,18,32,8,RED)+r(118,68,18,32,8,RED)
bonnet=p('M42 48C44 18 116 18 118 48C104 42 56 42 42 48Z',RED)+r(38,42,84,14,7,CREAM)+c(80,20,9,CREAM)
couronne=p('M50 38L46 10L64 24L80 4L96 24L114 10L110 38Z',YEL)+I(c(80,28,4,RED,0)+c(62,31,3,SKY,0)+c(98,31,3,SKY,0))
larmes=g(drop(48,96,7)+drop(112,96,7),'','mv')
sueur=drop(126,50,8)
coeurs=g(heart(22,40,10,RED,3.4)+heart(140,54,8,PINK,3.4)+heart(132,20,7,RED,3),'','mv')
etincelles=g(star(20,38,10,YEL,3,4,.36)+star(142,46,12,YEL,3,4,.36)+star(130,124,8,YEL,3,4,.36),'','mv')
points=g(c(124,28,6,WHITE,3.4)+c(138,18,8,WHITE,3.4),'','mv')
colere=g(p('M124 26l14 -6M128 36l16 2M118 18l6 -14',sw=5,st=RED),'','mv')
def ordi(y=122): return r(40,y-10,80,34,7,'#5E6B73')+I(c(80,y+7,6,CREAM,0))+paw(38,y+18,9)+paw(122,y+18,9)

OKA=[
('oka-salut','Mbote !','wob',oka('joie','rire',extra=g(p('M-13 14C-18 2 -16 -4 -12 -6C-8 -7 -7 -3 -6 0V-15a4 4 0 0 1 8 0V-3V-18a4 4 0 0 1 8 0V-2V-13a4 4 0 0 1 8 0V8C18 20 10 26 2 26C-6 26 -10 22 -13 14Z',COAT)+I(p('M2 -3V4M10 -2V4',sw=2.6)),'translate(132 112) rotate(16)')+g(p('M152 78q9 6 8 16M110 82q-3 5 -2 10',sw=4,st=ORANGE),'','mv'))),
('oka-mdr','Mort de rire','shk',oka('joie','rire',extra=larmes)),
('oka-amour','Trop d’amour','bob',oka('coeur','rire',extra=coeurs)),
('oka-pleure','En larmes','nod',oka('larme','cri',blush=False,extra=g(p('M50 82C44 98 44 112 50 122C56 112 56 98 54 84Z',SKY,3)+p('M110 82C116 98 116 112 110 122C104 112 104 98 106 84Z',SKY,3),'','mv'))),
('oka-colere','Très énervé','shk',oka('fache','dents',blush=False,extra=colere)),
('oka-choc','Sous le choc','pop',oka('grand','cri',blush=False,extra=sueur)),
('oka-reflechit','Je réfléchis','nod',oka('haut','coin',extra=paw(104,134,11)+points)),
('oka-dodo','Dodo','nod',oka('dodo','o',extra=zzz(118,34))),
('oka-cool','Trop cool','bob',oka('','coin',extra=lunettes)),
('oka-pouce','Validé','pop',oka('joie','sourire',extra=thumb(132,120))),
('oka-pouce-bas','Refusé','pop',oka('plat','moue',blush=False,extra=thumb(132,112,up=-1))),
('oka-casque','En mode focus','nod',oka('dodo','sourire',extra=casque+g(text('♪' if CMAP.get(0x266a) else '~',146,40,30,INK),'','mv'))),
('oka-code','Je code','shk',oka('grand','plat',extra=ordi())),
('oka-malade','Pas bien','nod',oka('spirale','zigzag',blush=False,extra=sueur+r(88,110,40,8,4,WHITE,3))),
('oka-feu','En feu','bob',oka('fache','rire',blush=False,back=flame(38,54,34)+flame(122,54,34)+flame(80,36,38))),
('oka-roi','Le boss','bob',oka('joie','coin',extra=couronne)),
('oka-noel','Joyeuses fêtes','bob',oka('joie','rire',extra=bonnet)),
('oka-gene','Gêné','wob',oka('cote','zigzag',extra=sueur+I(e(48,96,9,6,RED,0)+e(112,96,9,6,RED,0)))),
('oka-clin','Clin d’œil','pop',oka('clin','langue')),
('oka-bisou','Bisou','pop',oka('dodo','bisou',extra=g(heart(108,112,9,RED,3.4)+heart(130,96,7,RED,3),'','mv'))),
('oka-etoiles','Émerveillé','pop',oka('etoile','rire',extra=etincelles)),
('oka-ko','K.-O.','nod',oka('croix','langue',blush=False,extra=g(star(40,22,9,YEL,3)+star(80,10,9,YEL,3)+star(120,22,9,YEL,3),'','mv'))),
('oka-suspect','Suspect','nod',oka('plat','coin',blush=False,extra=rondes)),
('oka-prof','C’est noté','nod',oka('rond','sourire',extra=rondes+signe('NOTÉ',y=136))),
('oka-popcorn','Je regarde','nod',oka('grand','o',extra=c(58,116,8,CREAM)+c(74,110,9,CREAM)+c(90,112,9,CREAM)+c(103,117,8,CREAM)+p('M46 120H114L106 154H54Z',RED)+I(p('M66 122L69 152M80 122V152M94 122L91 152',sw=6,st=CREAM)))),
('oka-triste','Déçu','nod',oka('triste','moue',extra=drop(50,92,6))),
('oka-priere','S’il te plaît','wob',oka('larme','moue',extra=p('M80 116C72 122 68 138 68 152H92C92 138 88 122 80 116Z',COAT)+I(p('M80 122V152',sw=3)))),
('oka-cafe','Pause café','nod',oka('joie','sourire',extra=p('M112 118h8c12 0 12 20 0 20h-8',sw=5)+r(76,112,40,34,8,ORANGE)+I(p('M84 122H108',sw=4,st=CREAM))+paw(78,132,9)+g(p('M90 104q-6 -6 0 -12M102 104q-6 -6 0 -12',sw=4,st=GREY),'','mv'))),
('oka-ok','OK pour moi','pop',oka('joie','sourire',extra=signe('OK',y=136,fill=GREEN))),
('oka-non','C’est non','shk',oka('fache','moue',blush=False,extra=signe('NON',y=136,fill=RED,ink=WHITE))),
]
DUCK=[
('canard-ecoute','Le canard t’écoute','nod',duck('rond')),
('canard-coin','Coin !','bob',duck('grand',ouvert=True,extra=g(text('COIN',30,42,22,INK),'','mv'))),
('canard-detective','J’enquête','wob',duck('cote',extra=p('M60 36C58 14 122 8 126 34Z',COAT)+r(52,30,82,10,5,COAT2)+p('M44 128L58 114',sw=9,st=COAT2)+c(68,102,17,SKY,5)+I(p('M60 98q3 -7 10 -7',sw=3.4,st=WHITE)))),
('canard-cool','Canard cool','bob',duck('',extra=r(76,42,24,18,6,INK)+r(102,42,20,18,6,INK)+p('M98 49H104',sw=5)+I(p('M82 47h6M107 47h5',sw=3,st=WHITE)))),
('canard-colere','Canard vexé','shk',duck('fache',ouvert=True,extra=g(p('M58 24l-12 -8M52 36l-14 -1M70 14l-4 -12',sw=5,st=RED),'','mv'))),
('canard-amour','Canard amoureux','bob',duck('coeur',extra=g(heart(40,42,11,RED,3.6)+heart(24,62,7,PINK,3),'','mv'))),
('canard-dodo','Canard fatigué','nod',duck('dodo',extra=zzz(30,48))),
('canard-pirate','Pirate du code','wob',duck('rond',extra=p('M62 44L122 36',sw=5)+e(107,50,10,9,INK,3)+p('M54 38C58 10 126 2 132 30C110 24 78 28 54 38Z',INK)+I(c(92,20,5,CREAM,0)))),
('canard-pluie','Il pleut des bugs','nod',duck('triste',extra=g(drop(26,28,6)+drop(48,16,6)+drop(134,24,6)+drop(146,86,6)+drop(16,60,6),'','mv'))),
('canard-fete','On fête ça','pop',duck('joie',ouvert=True,extra=p('M70 30L92 -2L110 26C98 22 82 24 70 30Z',RED)+I(p('M80 22l18 -10',sw=4,st=YEL))+c(92,0,6,YEL,3)+g(r(24,40,9,9,2,GREEN,3)+r(40,20,8,8,2,SKY,3)+r(140,30,9,9,2,PINK,3)+r(20,66,7,7,2,YEL,3),'','mv'))),
]
BUG=[
('bug-coucou','Coucou, c’est le bug','wob',bug('grand','rire')),
('bug-ruse','C’est une fonctionnalité','bob',bug('plat','coin')),
('bug-ecrase','Bug écrasé','pop',bug('croix','langue',extra=g(star(28,40,10,YEL,3)+star(134,46,10,YEL,3)+star(80,14,9,YEL,3),'','mv'))),
('bug-prod','Bug en prod','shk',bug('fache','dents',body=RED,back=flame(30,70,28)+flame(130,70,28))),
('bug-peur','Ne me corrige pas','shk',bug('larme','moue',extra=drop(128,50,7))),
('bug-dodo','Bug qui dort','nod',bug('dodo','sourire',extra=zzz(122,40))),
('bug-amour','Bug adopté','bob',bug('coeur','rire',body=PINK)),
('bug-loupe','Trouvé !','pop',bug('grand','cri',extra=c(80,78,56,'none',9)+c(80,78,56,'none',4,GREY)+p('M122 120L144 144',sw=16)+p('M124 122L143 143',sw=8,st=ORANGE))),
]
mt=lambda:0
OBJ=[
('cafe-vivant','Café, donc je suis','nod',cup('joie','sourire')),
('cafe-vide','Plus de café','nod',cup('croix','moue',fill=GREY,steam=False)),
('cafe-nerveux','Sixième café','shk',cup('spirale','dents',fill=RED)),
('pc-heureux','Ça compile','bob',laptop('joie','rire',GREEN)),
('pc-feu','Le PC chauffe','shk',laptop('fache','zigzag',ORANGE,back=flame(44,30,28)+flame(80,22,30)+flame(116,30,28))),
('pc-bleu','Écran bleu','nod',laptop('croix','moue','#3B8FD6',extra=I(text('0x0000',80,98,13,WHITE)))),
('pc-amour','Il marche du premier coup','bob',laptop('coeur','sourire',PINK,extra=coeurs)),
('serveur-ok','Serveur en ligne','bob',server('joie','sourire')),
('serveur-ko','Serveur tombé','shk',g(server('croix','langue',led=RED),'rotate(-9 80 80)')+g(p('M118 26c-6 -8 6 -10 0 -20M134 34c-6 -8 6 -10 0 -20',sw=6,st=GREY),'','mv')),
('ampoule','J’ai une idée','pop',g(p('M80 4V-2M30 22l-5 -5M130 22l5 -5M14 66H8M152 66h-6',sw=6,st=YEL),'','mv')+r(60,116,40,28,8,GREY)+I(p('M62 126H98M62 135H98',sw=3))+p('M80 14C108 14 126 34 126 60C126 84 108 94 104 118H56C52 94 34 84 34 60C34 34 52 14 80 14Z',YEL)+eyes('joie',64,96,62)+mouth('rire',80,80)),
('fusee','On déploie','bob',g(flame(80,134,18),'rotate(180 80 134)')+p('M52 88L30 118L54 116ZM108 88L130 118L106 116Z',RED)+p('M80 4C106 24 112 60 106 118H54C48 60 54 24 80 4Z',CREAM)+I(p('M80 6C92 15 99 27 103 41H57C61 27 68 15 80 6Z',RED,0))+eyes('joie',68,92,66,.9)+mouth('sourire',80,80)+I(p('M56 104H104',sw=6,st=ORANGE))),
('disquette','Sauvegarde d’abord','nod',p('M26 22H118L136 40V138H26Z',BLUE)+I(r(52,24,56,34,3,GREY,0)+r(88,28,12,25,2,INK,0)+r(40,72,82,64,5,CREAM,0))+eyes('rond',64,98,96)+mouth('sourire',81,112)),
('branche','On fusionne','pop',p('M48 40V120M112 40C112 84 48 70 48 104',sw=19)+p('M48 40V120M112 40C112 84 48 70 48 104',sw=10,st=ORANGE)+c(48,34,19,GREEN)+c(112,34,19,SKY)+c(48,126,19,YEL)+eyes('rond',42,54,31,.62)+eyes('rond',106,118,31,.62)+eyes('joie',42,54,123,.62)+mouth('sourire',48,39,.5)+mouth('sourire',112,39,.5)+mouth('sourire',48,130,.5)),
('groupe','Délestage','nod',p('M80 8C108 8 126 28 126 54C126 78 108 88 104 110H56C52 88 34 78 34 54C34 28 52 8 80 8Z','#4B4A48')+r(60,110,40,28,8,GREY)+I(p('M62 120H98M62 129H98',sw=3)+p('M62 28C52 36 48 46 49 56',sw=5,st='#77736E'))+I(c(64,58,8,WHITE,0)+c(96,58,8,WHITE,0)+c(64,60,4,INK,0)+c(96,60,4,INK,0)+p('M70 80Q80 72 90 80',sw=4,st=WHITE))+g(p('M20 20L38 38M140 20L122 38',sw=6,st=RED),'','mv')),
('reseau','Pas de réseau','shk',r(22,104,20,34,6,GREEN)+r(52,82,20,56,6,GREY)+r(82,56,20,82,6,GREY)+r(112,28,20,110,6,GREY)+I(eyes('triste',86,98,74,.62)+mouth('moue',92,88,.5))+g(c(38,42,24,RED)+I(p('M28 32L48 52M48 32L28 52',sw=7,st=WHITE)),'','mv')),
('forfait','Forfait épuisé','nod',r(42,4,76,148,16,INK)+I(r(50,18,60,112,5,CREAM,0)+c(80,141,4,GREY,0))+eyes('larme',66,94,58,.85)+mouth('moue',80,80,.85)+I(text('0 Mo',80,116,20,RED))),
('taxi','J’arrive','bob',g(p('M4 92H18M0 108H14M6 124H18',sw=5,st=GREY),'','mv')+p('M34 78L50 44H112L132 78H144a8 8 0 0 1 8 8V118H22V86a8 8 0 0 1 8 -8Z',GREEN)+r(68,28,30,16,5,YEL)+I(p('M48 76L58 52H78V76ZM86 52H108L121 76H86Z',CREAM,0)+p('M24 98H150',sw=7,st=WHITE))+c(50,120,16,INK)+c(124,120,16,INK)+I(c(50,120,6,GREY,0)+c(124,120,6,GREY,0))+eyes('rond',94,109,66,.6)),
('coeur-code','Cœur de dev','bob',heart(80,82,62,RED,4)+eyes('joie',60,100,68)+mouth('rire',80,86)),
('cent','Cent pour cent','pop',mot('100','eclat',YEL,RED,-8,60,deco=I(p('M44 112Q80 100 116 108M52 122Q80 112 108 118',sw=5,st=RED)))),
('trophee','Bien joué','pop',p('M44 34H22C18 66 36 78 54 80M116 34H138C142 66 124 78 106 80',sw=9)+p('M44 34H22C18 66 36 78 54 80M116 34H138C142 66 124 78 106 80',sw=3,st=YEL)+r(48,126,64,16,5,COAT)+p('M70 96H90V128H70Z',YEL)+p('M40 18H120C120 70 108 102 80 102C52 102 40 70 40 18Z',YEL)+eyes('joie',64,96,48)+mouth('rire',80,64)+etincelles),
('manette','On joue ?','wob',p('M44 46H116C140 46 152 78 150 106C148 126 130 128 120 112L112 100H48L40 112C30 128 12 126 10 106C8 78 20 46 44 46Z','#4B5A63')+I(p('M30 76H50M40 66V86',sw=7,st=CREAM)+c(116,68,5,RED,0)+c(128,78,5,YEL,0)+c(116,88,5,GREEN,0)+c(104,78,5,SKY,0))+I(p('M70 70q4 -5 8 0M84 70q4 -5 8 0M74 82q7 7 14 0',sw=3.6,st=CREAM))),
('pizza','Pizza et code','bob',p('M16 40C50 14 110 14 144 40L80 150Z',YEL)+p('M12 44C48 10 112 10 148 44C144 56 136 54 132 50C100 28 60 28 28 50C24 54 16 56 12 44Z','#C9772F')+I(c(52,62,9,RED,3)+c(108,62,9,RED,3)+c(80,122,7,RED,3))+eyes('joie',66,94,76,.9)+mouth('rire',80,90,.9)),
('cle','Accès accordé','pop',g(p('M96 68H150V84H142V96H128V84H118V94H106V84H96Z',YEL)+c(62,76,42,YEL)+eyes('clin',48,76,70)+mouth('sourire',62,88)+I(c(62,46,5,INK,0)),'rotate(-14 80 80)')+etincelles),
('poubelle','Supprimé','wob',p('M34 50H126L116 144H44Z',GREY)+g(p('M26 34H134V48H26Z',GREY)+p('M66 34V24H94V34',sw=5),'rotate(-7 80 40)')+I(p('M54 122L56 136M80 122V136M106 122L104 136',sw=5))+eyes('rond',62,98,78)+mouth('rire',80,94)),
]
MOTS=[
('mot-ca-marche','Chez moi, ça marche','wob',mot('CHEZ MOI|ÇA MARCHE','plaque',GREEN)),
('mot-lgtm','LGTM','pop',mot('LGTM','tampon',DGREEN,rot=-9,maxs=54)),
('mot-merci','Merci','bob',mot('MERCI','bulle',PINK,rot=-3,maxs=42)),
('mot-ensemble','On est ensemble','bob',mot('ON EST|ENSEMBLE','ruban',YEL,rot=-3)),
('mot-comment','C’est comment ?','wob',mot('C’EST|COMMENT ?','bulle',SKY,rot=3)),
('mot-mbote','Mbote','bob',mot('MBOTE','bulle',ORANGE,rot=-5,maxs=44)),
('mot-force','git push --force','shk',mot('git push|--force','term',GREEN,rot=-3,maxs=28)),
('mot-404','404 introuvable','shk',mot('404','eclat',RED,WHITE,-6,60)),
('mot-stop','Stop','shk',mot('STOP','panneau',RED,WHITE,-4,40)),
('mot-urgent','Urgent','shk',mot('URGENT','tampon',RED,rot=-10,maxs=48)),
('mot-prod','Pas le vendredi','wob',mot('PAS LE|VENDREDI','tampon',RED,rot=-6)),
('mot-bravo','Bravo','pop',mot('BRAVO','eclat',ORANGE,rot=-7,maxs=44)),
('mot-ptdr','PTDR','shk',mot('PTDR','eclat',YEL,rot=8,maxs=44)),
('mot-ok','OK','pop',mot('OK','rond',GREEN,rot=-8,maxs=58)),
('mot-non','Non','shk',mot('NON','rond',RED,WHITE,6,48)),
('mot-oui','Oui','pop',mot('OUI','rond',SKY,rot=-6,maxs=54)),
('mot-courage','Courage','bob',mot('COURAGE','ruban',ORANGE,rot=-4)),
('mot-bienvenue','Bienvenue','bob',mot('BIENVENUE','ruban',GREEN,rot=3)),
('mot-pardon','Pardon','nod',mot('PARDON','bulle',CREAM,rot=-3)),
('mot-patience','Deux minutes','nod',mot('DEUX|MINUTES','plaque',YEL,rot=4)),
('mot-calme','On se calme','nod',mot('ON SE|CALME','plaque',SKY,rot=-4)),
('mot-dehors','Je sors','wob',mot('exit 0','term',YEL,rot=4,maxs=34)),
('mot-todo','TODO','wob',mot('// TODO','term',SKY,rot=-4,maxs=30)),
('mot-null','null','nod',mot('null','term',PINK,rot=3,maxs=46)),
('mot-corrige','Corrigé','pop',mot('CORRIGÉ','tampon',DGREEN,rot=7)),
('mot-genie','Génie','pop',mot('GÉNIE','eclat',SKY,rot=-6,maxs=46)),
('mot-felicitations','Félicitations','bob',mot('FÉLICI-|TATIONS','bulle',YEL,rot=-3)),
('mot-bonne-nuit','Bonne nuit','nod',mot('BONNE|NUIT','bulle','#1F4E6B',CREAM,-4)),
]
PACKS=[('okapi',OKA),('canard',DUCK),('bug',BUG),('objets',OBJ),('mots',MOTS)]
