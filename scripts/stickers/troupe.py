# La distribution : chaque ligne est (fichier, nom lisible, mouvement, dessin).
# Exécuté par build.py, qui fournit les pièces.


OBJ=[
('cafe-vivant','Café, donc je suis','nod',cup('joie','sourire')),
('cafe-vide','Plus de café','nod',cup('croix','moue',fill=GREY,steam=False)),
('pc-feu','Le PC chauffe','shk',laptop('fache','zigzag',ORANGE,back=flame(44,30,28)+flame(80,22,30)+flame(116,30,28))),
('pc-bleu','Écran bleu','nod',laptop('croix','moue','#3B8FD6',extra=I(text('0x0000',80,98,13,WHITE)))),
('serveur-ok','Serveur en ligne','bob',server('joie','sourire')),
('serveur-ko','Serveur tombé','shk',g(server('croix','langue',led=RED),'rotate(-9 80 80)')+g(p('M118 26c-6 -8 6 -10 0 -20M134 34c-6 -8 6 -10 0 -20',sw=6,st=GREY),'','mv')),
('branche','On fusionne','pop',p('M48 40V120M112 40C112 84 48 70 48 104',sw=19)+p('M48 40V120M112 40C112 84 48 70 48 104',sw=10,st=ORANGE)+c(48,34,19,GREEN)+c(112,34,19,SKY)+c(48,126,19,YEL)+eyes('rond',42,54,31,.62)+eyes('rond',106,118,31,.62)+eyes('joie',42,54,123,.62)+mouth('sourire',48,39,.5)+mouth('sourire',112,39,.5)+mouth('sourire',48,130,.5)),
('reseau','Pas de réseau','shk',r(22,104,20,34,6,GREEN)+r(52,82,20,56,6,GREY)+r(82,56,20,82,6,GREY)+r(112,28,20,110,6,GREY)+I(eyes('triste',86,98,74,.62)+mouth('moue',92,88,.5))+g(c(38,42,24,RED)+I(p('M28 32L48 52M48 32L28 52',sw=7,st=WHITE)),'','mv')),
('forfait','Forfait épuisé','nod',r(42,4,76,148,16,INK)+I(r(50,18,60,112,5,CREAM,0)+c(80,141,4,GREY,0))+eyes('larme',66,94,58,.85)+mouth('moue',80,80,.85)+I(text('0 Mo',80,116,20,RED))),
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
PACKS=[('code',OBJ),('mots',MOTS)]
