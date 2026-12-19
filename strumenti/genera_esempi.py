#!/usr/bin/env python3
"""Aggiunge agli esempi (src/lib/esempi.json) quattro magazzini pensati per il debug:

- Garage      (600×350×260)  auto, basculante, gomme impilate (oggetti su oggetti), pile a terra, sacchi
- Soffitta    (500×420×190)  soffitto basso: armadio con scatole "sopra" quasi al soffitto, cassettiera piena,
                              valigie, scatole trasparenti, file di scatole a terra
- Officina    (800×600×350)  muro interno e pilastri (trasparenze), banco a 2 piani con pile miste,
                              pannello forato pieno, scaffale di legno col cappello, zona fusti/bidoni/botte
- Deposito    (1500×1000×500) prova di carico: 8 scaffaloni pieni (~200 scatole), pallet a terra
- Rimessa     (900×600×320)  attrezzi dell'orto e della campagna dal catalogo: macchine, attrezzi appoggiati
                              al muro, tubi, damigiane, fieno; caldaia e quadro elettrico fuori dalla ricerca

Gli "elementi" di una volta (pilastri, auto, caldaia…) sono ora oggetti del catalogo appoggiati a terra: anche quelli
di Capannone e Cantina vengono convertiti qui (stesso punto, stesse misure).

Gli id sono fissi (uuid5), quindi rilanciare lo script sostituisce questi magazzini senza duplicarli.
I numeri delle scatole sono unici in tutto l'archivio: Garage 101…, Soffitta 201…, Officina 301…, Deposito 401…, Rimessa 701….
"""
import json, uuid, random, pathlib

FILE = pathlib.Path(__file__).resolve().parent.parent / 'src/lib/esempi.json'
NS = uuid.UUID('6f1c1b2e-6a77-4d8e-9a43-7c3b2f9e0a11')
T0 = 1766000000000
random.seed(7)

def uid(*parti):
    return str(uuid.uuid5(NS, '/'.join(str(p) for p in parti)))

d = json.loads(FILE.read_text())
NOMI = ['Garage', 'Soffitta', 'Officina', 'Deposito', 'Rimessa']
# via eventuali versioni precedenti di questi magazzini
vecchi = {g['id'] for g in d['magazzini'] if g['nome'] in NOMI}
mob_vecchi = {m['id'] for m in d['mobili'] if m['magazzinoId'] in vecchi}
vani_vecchi = {v['id'] for v in d['vani'] if v['mobileId'] in mob_vecchi}
sc_vecchie = {s['id'] for s in d['scatole'] if s.get('vanoId') in vani_vecchi}
for _ in range(5):  # anche le scatole dentro altre scatole
    sc_vecchie |= {s['id'] for s in d['scatole'] if s.get('dentroScatolaId') in sc_vecchie}
d['magazzini'] = [g for g in d['magazzini'] if g['id'] not in vecchi]
d['mobili'] = [m for m in d['mobili'] if m['id'] not in mob_vecchi]
d['vani'] = [v for v in d['vani'] if v['id'] not in vani_vecchi]
d['scatole'] = [s for s in d['scatole'] if s['id'] not in sc_vecchie]
d['oggetti'] = [o for o in d['oggetti'] if o.get('vanoId') not in vani_vecchi and o.get('scatolaId') not in sc_vecchie]
d['arredi'] = [a for a in d.get('arredi', []) if a['magazzinoId'] not in vecchi]

def vano_terra(magazzino_id):
    pav = next(m for m in d['mobili'] if m['magazzinoId'] == magazzino_id and m['tipo'] == 'pavimento')
    return next(v for v in d['vani'] if v['mobileId'] == pav['id'])['id']

def da_elemento(a, P, vano):
    """Un vecchio elemento diventa un oggetto del catalogo a terra (come arredoInOggetto nell'app)."""
    l, p, h = a['larghezza'], a['profondita'], a['altezza']
    o = {'id': a['id'], 'nome': a.get('nome') or NOMI_CATALOGO.get(a['tipo'], 'Altro'), 'vanoId': vano, 'modello': a['tipo'],
         'misure': {'l': l, 'p': p, 'h': h}, 'aggiornato': a.get('creato', T0)}
    for k in ('colore', 'note'):
        if a.get(k): o[k] = a[k]
    for k in ('rotazione', 'rotX', 'rotZ'):
        if a.get(k): o[k] = a[k]
    if a.get('z'): o['quota'] = a['z']
    if a.get('rotX', 0) % 180: p, h = h, p
    if a.get('rotZ', 0) % 180: l, h = h, l
    if a.get('rotazione', 0) % 180: l, p = p, l
    o['posizione'] = {'x': round(a['x'] - l / 2), 'profondita': max(0, round(P - a['y'] - p / 2))}
    return o

NOMI_CATALOGO = {'pilastro': 'Pilastro', 'muro': 'Muro interno', 'gradini': 'Scala / gradini', 'scala-pioli': 'Scala a pioli', 'caldaia': 'Caldaia',
                 'quadro-elettrico': 'Quadro elettrico', 'termosifone': 'Termosifone', 'lavatrice': 'Lavatrice', 'frigorifero': 'Frigorifero',
                 'congelatore': 'Congelatore a pozzo', 'lavandino': 'Lavandino', 'tubo': 'Tubo / impianto', 'auto': 'Auto', 'moto': 'Moto',
                 'bicicletta': 'Bicicletta', 'botte': 'Botte', 'damigiana': 'Damigiana', 'generico': 'Altro (blocco)'}
# elementi rimasti (Capannone, Cantina): diventano oggetti
for a in d['arredi']:
    gg = next(x for x in d['magazzini'] if x['id'] == a['magazzinoId'])
    d['oggetti'].append(da_elemento(a, gg['profondita'], vano_terra(gg['id'])))
d['arredi'] = []
# ritocchi: prima gli elementi non contavano come ingombro e si sovrapponevano a zone e scaffali
def ritocca(mag, nome, **campi):
    gid = next(x['id'] for x in d['magazzini'] if x['nome'] == mag)
    terra_v = vano_terra(gid)
    for o in d['oggetti']:
        if o.get('vanoId') == terra_v and o['nome'] == nome:
            o['posizione'].update(campi); return
def sposta_mobile(mag, tipo, x0, **campi):
    gid = next(x['id'] for x in d['magazzini'] if x['nome'] == mag)
    for m in d['mobili']:
        if m['magazzinoId'] == gid and m['tipo'] == tipo and m.get('x') == x0: m.update(campi); return
sposta_mobile('Capannone', 'zona', 260, x=420)
ritocca('Cantina', 'Scala / gradini', x=0)
sposta_mobile('Cantina', 'scaffale', 120, x=172)
for o in [o for o in d['oggetti'] if o['nome'] == 'Botte' and o.get('posizione', {}).get('profondita') == 45]: o['posizione']['profondita'] = 62

# ---------------------------------------------------------------------------------------------------------
def magazzino(nome, l, p, h, **extra):
    g = {'id': uid('mag', nome), 'nome': nome, 'larghezza': l, 'profondita': p, 'altezza': h, 'creato': T0, 'aperture': [], **extra}
    d['magazzini'].append(g)
    # il pavimento (mobile invisibile) con il suo vano "a terra"
    pav = {'id': uid(nome, 'pavimento'), 'magazzinoId': g['id'], 'tipo': 'pavimento', 'codice': '', 'nRipiani': 0, 'nCassetti': 0,
           'larghezza': l, 'profondita': p, 'altezza': 1, 'x': l / 2, 'y': p / 2, 'rotazione': 0, 'z': 0, 'creato': T0}
    d['mobili'].append(pav)
    vt = {'id': uid(nome, 'pavimento', 'vano'), 'mobileId': pav['id'], 'tipo': 'zona', 'indice': 1, 'nome': 'A terra'}
    d['vani'].append(vt)
    g['_terra'] = vt['id']
    return g

def apertura(g, tipo, lato, pos, larghezza, altezza, quota=0, **extra):
    g['aperture'].append({'id': uid(g['nome'], 'ap', tipo, lato, pos), 'tipo': tipo, 'lato': lato, 'pos': pos,
                          'larghezza': larghezza, 'altezza': altezza, 'quota': quota, **extra})

def ha_cappello(m):
    if m['tipo'] == 'mensola' or 'colonne' not in m: return False
    legno = m.get('materiale') in ('legno', 'truciolato')
    return not (m['tipo'] == 'scaffale' and not legno and m.get('fianchi') != 'chiusi')

def mobile(g, chiave, tipo, x, y, rot=0, **campi):
    """Mobile e i suoi vani (stessa numerazione dell'app: ripiani dal basso, cassetti dall'alto)."""
    m = {'id': uid(g['nome'], 'mob', chiave), 'magazzinoId': g['id'], 'tipo': tipo, 'codice': chiave[:2].upper(),
         'nRipiani': campi.pop('nRipiani', 0), 'nCassetti': 0, 'x': x, 'y': y, 'rotazione': rot, 'creato': T0, **campi}
    d['mobili'].append(m)
    vani = {}
    def vano(tp, indice, colonna=None, nome=''):
        v = {'id': uid(m['id'], tp, indice, colonna), 'mobileId': m['id'], 'tipo': tp, 'indice': indice, 'nome': nome}
        if colonna is not None: v['colonna'] = colonna
        d['vani'].append(v)
        vani[(tp, indice, colonna)] = v['id']
    if 'colonne' in m:
        multi = len(m['colonne']) > 1
        for ci, c in enumerate(m['colonne'], 1):
            n_cas = sum(1 for e in c['elementi'] if e['tipo'] == 'cassetto')
            kr = kc = 0
            for e in c['elementi']:  # dal basso verso l'alto
                if e['tipo'] == 'ripiano':
                    kr += 1; vano('ripiano', kr, ci, f"{'Colonna %d, ' % ci if multi else ''}{kr}° ripiano")
                else:
                    kc += 1; i = n_cas - kc + 1; vano('cassetto', i, ci, f"{'Colonna %d, ' % ci if multi else ''}{i}° cassetto")
        if ha_cappello(m): vano('sopra', 1, None, 'Sopra')
    elif tipo == 'tavolo':
        vano('piano', 1, None, 'Piano')
        if m['nRipiani'] >= 2: vano('piano', 2, None, 'Ripiano sotto')
    elif tipo == 'pannello':
        vano('pannello', 1, None, 'Pannello')
    else:
        vano('zona', 1, None, 'Zona')
    m['_vani'] = vani
    return m

def colonne(n, larghezza, elementi, ante='nessuna'):
    return [{'larghezza': larghezza, 'ante': ante, 'elementi': [dict(e) for e in elementi]} for _ in range(n)]
R = lambda h: {'tipo': 'ripiano', 'altezza': h}
C = lambda h: {'tipo': 'cassetto', 'altezza': h}

def arredo(g, chiave, tipo, x, y, l, p, h, z=0, rot=0, **extra):
    """Cosa grande del catalogo a terra (pilastro, auto…), dato il centro nella pianta come i vecchi elementi."""
    a = {'id': uid(g['nome'], 'arr', chiave), 'magazzinoId': g['id'], 'tipo': tipo, 'x': x, 'y': y, 'z': z,
         'larghezza': l, 'profondita': p, 'altezza': h, 'rotazione': rot, 'creato': T0, **extra}
    o = da_elemento(a, g['profondita'], g['_terra'])
    d['oggetti'].append(o)
    return o

def cosa(g, chiave, modello, nome, x, z, misure=None, **extra):
    """Oggetto del catalogo a terra: x dal muro sinistro, z dal muro davanti (cm)."""
    return oggetto(chiave, nome, g['_terra'], misure=misure, pos=terra(x, z), modello=modello, **extra)

def scatola(numero, vanoId, scritta=None, l=40, h=30, p=30, forma='scatola', materiale='cartone', pos=None, contenuto=(), **extra):
    s = {'id': uid('scatola', numero), 'numero': numero, 'vanoId': vanoId, 'forma': forma, 'materiale': materiale,
         'larghezza': l, 'altezza': h, 'profondita': p, 'aggiornato': T0, **extra}
    if scritta: s['scritta'] = scritta
    if pos: s['posizione'] = pos
    d['scatole'].append(s)
    for i, c in enumerate(contenuto):
        nome, q = (c, None) if isinstance(c, str) else c
        o = {'id': uid('ogg', numero, i), 'nome': nome, 'scatolaId': s['id'], 'aggiornato': T0}
        if q: o['quantita'] = q
        d['oggetti'].append(o)
    return s

def dentro(numero, genitore, scritta=None, contenuto=(), **extra):
    """Scatola dentro un'altra scatola."""
    s = scatola(numero, None, scritta, contenuto=contenuto, **extra)
    del s['vanoId']
    s['dentroScatolaId'] = genitore['id']
    return s

def oggetto(chiave, nome, vanoId=None, forma=None, misure=None, pos=None, **extra):
    o = {'id': uid('ogg', chiave), 'nome': nome, 'aggiornato': T0, **extra}
    if vanoId: o['vanoId'] = vanoId
    if forma: o['forma'] = forma
    if misure: o['misure'] = dict(zip('lph', misure))
    if pos: o['posizione'] = pos
    d['oggetti'].append(o)
    return o

V = lambda m, tp, i, col=None: m['_vani'][(tp, i, col)]
sopra = lambda x, dx=0, dz=0: {'sopraId': x['id'], **({'dx': dx} if dx else {}), **({'dz': dz} if dz else {})}
terra = lambda x, z: {'x': x, 'profondita': z}  # cm dal muro sinistro / dal muro davanti (in basso nella pianta)

# =========================================================================================================
# GARAGE — auto, gomme impilate (oggetti su oggetti), pile e sacchi a terra
g = magazzino('Garage', 600, 350, 260, pavimento='cemento', materialeMuri='cemento')
apertura(g, 'basculante', 'sotto', 300, 240, 210)
apertura(g, 'porta-metallo', 'sinistra', 60, 90, 210, cardini='sinistra')
apertura(g, 'finestra-vasistas', 'sopra', 420, 80, 40, quota=190)
arredo(g, 'auto', 'auto', 330, 175, 180, 430, 150, rot=90, colore='#8a1f1f')
sg = mobile(g, 'scaffale', 'scaffale', 110, 30, 0, materiale='metallo', profondita=50, fianchi='aperti',
            colonne=colonne(2, 90, [R(45), R(45), R(45), R(45)]), colore='#2f4f7a')
me = mobile(g, 'mensola', 'mensola', 560, 15, 0, materiale='legno', profondita=25, zoccolo=0, z=150, fianchi='aperti',
            colonne=colonne(1, 70, [R(30)]), nome='attrezzi auto')
scatola(101, V(sg, 'ripiano', 1, 1), 'Catene neve', 40, 15, 30, materiale='plastica', colore='#c23a2b', contenuto=['Catene neve 9mm'])
scatola(102, V(sg, 'ripiano', 1, 1), 'Lampadine auto', 20, 10, 15, contenuto=[('Lampadina H7', 4), ('Fusibili', 20)])
scatola(103, V(sg, 'ripiano', 2, 1), 'Olio', 30, 30, 25, forma='cassetta', materiale='plastica', contenuto=[('Olio motore 5W30', 3), 'Imbuto'])
scatola(104, V(sg, 'ripiano', 2, 2), 'Lavaggio', 45, 28, 35, materiale='plastica trasparente', contenuto=['Shampoo auto', 'Spugne', 'Panno microfibra'])
scatola(105, V(sg, 'ripiano', 3, 2), 'Kit pronto soccorso', 30, 18, 20, forma='valigetta', materiale='plastica', colore='#c23a2b')
scatola(106, V(sg, 'ripiano', 4, 1), 'Natale esterno', 60, 30, 40, contenuto=['Luci da esterno', 'Prolunga 25 m'])
scatola(107, V(me, 'ripiano', 1, 1), None, 20, 12, 18, forma='valigetta', materiale='metallo', contenuto=['Chiavi a bussola'])
oggetto('g-compressore', 'Compressore', V(sg, 'ripiano', 1, 2), 'parallelepipedo', (35, 25, 30), colore='#e0a81f')
oggetto('g-spray', 'Spray sbloccante', V(me, 'ripiano', 1, 1), 'cilindro', (6, 6, 20), colore='#2b6cb0')
# 4 gomme invernali impilate: oggetti sopra oggetti, a terra
gomme = []
for i in range(4):
    gomme.append(oggetto(f'g-gomma{i}', 'Gomma invernale', g['_terra'], modello='gomma', rotZ=90,
                         pos=sopra(gomme[-1]) if gomme else terra(30, 230)))
# pila di 3 scatole a terra + un oggetto in cima alla pila
p1 = scatola(110, g['_terra'], 'Piastrelle', 50, 30, 40, pos=terra(20, 40), contenuto=[('Piastrelle 20×20', 60)])
p2 = scatola(111, g['_terra'], 'Fughe', 45, 25, 35, pos=sopra(p1), contenuto=['Stucco', 'Spatola'])
p3 = scatola(112, g['_terra'], 'Avanzi bagno', 40, 25, 30, materiale='legno', pos=sopra(p2, dx=2))
oggetto('g-casco', 'Casco moto', g['_terra'], modello='casco', colore='#e8e6e0', pos=sopra(p3))
scatola(113, g['_terra'], 'Sale', 45, 15, 30, sacco=True, materiale='plastica', pos=terra(110, 40))
scatola(114, g['_terra'], 'Pellet', 40, 12, 60, sacco=True, materiale='plastica', colore='#3a8a4c', pos=terra(550, 30))
s115 = scatola(115, g['_terra'], 'Pellet', 40, 12, 60, sacco=True, materiale='plastica', colore='#3a8a4c', pos=terra(550, 95))
scatola(116, g['_terra'], 'Pellet', 40, 12, 60, sacco=True, materiale='plastica', colore='#3a8a4c', pos=sopra(s115))
oggetto('g-tanica', 'Tanica benzina', g['_terra'], modello='tanica', pos=terra(160, 45))
cosa(g, 'g-bici', 'bicicletta', 'Bici da corsa', 545, 170, rotazione=0, colore='#c23a2b')
cosa(g, 'g-aspira', 'aspirapolvere-bidone', 'Aspiratutto', 240, 290)
cosa(g, 'g-scopa', 'scopa', 'Scopa', 300, 330)
cosa(g, 'g-idro', 'idropulitrice', 'Idropulitrice', 200, 10)

# =========================================================================================================
# SOFFITTA — soffitto basso: armadio con scatole "sopra" quasi al soffitto, cassetti pieni, valigie
g = magazzino('Soffitta', 500, 420, 190, pavimento='legno', materialeMuri='intonaco')
apertura(g, 'porta-legno', 'sotto', 40, 80, 180, cardini='sinistra')
apertura(g, 'finestra-vasistas', 'sopra', 200, 80, 40, quota=130)
apertura(g, 'finestra-vasistas', 'destra', 150, 60, 40, quota=130)
arm = mobile(g, 'armadio', 'armadio', 110, 32, 0, materiale='legno', fianchi='chiusi', schienale=True, profondita=60,
             colonne=colonne(2, 60, [C(20), R(40), R(40), R(30)], ante='battente'), colore='#8a5a3a')
cas = mobile(g, 'cassettiera', 'cassettiera', 260, 25, 0, materiale='legno', zoccolo=10, fianchi='chiusi', profondita=45,
             colonne=colonne(1, 80, [C(20), C(20), C(15), C(15), C(15)]), nome='del nonno')
scatola(201, V(arm, 'sopra', 1), 'Lampadari', 50, 30, 40, contenuto=['Lampadario sala', 'Abat-jour'])
scatola(202, V(arm, 'sopra', 1), 'Tende', 40, 25, 40, contenuto=['Tende cucina'])
scatola(203, V(arm, 'ripiano', 1, 1), 'Lenzuola', 50, 25, 40, materiale='plastica trasparente', contenuto=[('Lenzuola matrimoniali', 4), ('Federe', 8)])
scatola(204, V(arm, 'ripiano', 2, 1), 'Coperte', 50, 30, 40, materiale='plastica trasparente', colore='#3a8a4c', contenuto=['Piumone', 'Plaid'])
scatola(205, V(arm, 'ripiano', 1, 2), 'Scarpe', 35, 15, 25, contenuto=['Scarponi', 'Stivali pioggia'])
scatola(206, V(arm, 'ripiano', 1, 2), 'Scarpe 2', 35, 15, 25, contenuto=['Sandali'])
scatola(207, V(arm, 'cassetto', 1, 1), 'Fotografie', 30, 10, 25, contenuto=[('Album foto', 6), 'Negativi'])
oggetto('s-coltelli', 'Coltelli d\'argento', V(cas, 'cassetto', 1, 1))
oggetto('s-tovaglie', 'Tovaglie ricamate', V(cas, 'cassetto', 2, 1), quantita=5)
oggetto('s-lettere', 'Lettere della nonna', V(cas, 'cassetto', 3, 1))
oggetto('s-candele', 'Candele', V(cas, 'cassetto', 4, 1), quantita=12)
scatola(208, V(cas, 'cassetto', 5, 1), 'Bottoni', 20, 8, 15, materiale='metallo', contenuto=['Bottoni', 'Aghi', 'Filo'])
oggetto('s-orologio', 'Orologio a pendolo', V(cas, 'sopra', 1), 'parallelepipedo', (30, 15, 50), colore='#8a5a3a')
# valigie a terra (in piedi e coricate), pila di scatole basse
scatola(210, g['_terra'], 'Vestiti estate', 70, 45, 25, forma='valigetta', materiale='plastica', colore='#2b6cb0', pos=terra(330, 380))
scatola(211, g['_terra'], 'Vestiti inverno', 80, 50, 30, forma='valigetta', materiale='plastica', colore='#3a3d44', pos=terra(410, 380))
v1 = scatola(212, g['_terra'], 'Libri scuola', 40, 30, 30, pos=terra(20, 200), contenuto=[('Libri elementari', 15)])
v2 = scatola(213, g['_terra'], 'Libri università', 40, 30, 30, pos=sopra(v1), contenuto=[('Libri ingegneria', 12)])
scatola(214, g['_terra'], 'Fumetti', 35, 25, 28, pos=sopra(v2), contenuto=[('Topolino', 120)])
for i, (scr, x) in enumerate([('Giochi', 90), ('Lego', 140), ('Peluche', 190), ('Puzzle', 240)]):
    s = scatola(215 + i, g['_terra'], scr, 45, 35, 40, materiale='plastica' if i % 2 else 'cartone', pos=terra(x - 20 + i * 8, 260))
s219 = scatola(219, g['_terra'], 'Albero di Natale', 120, 25, 30, pos=terra(330, 140), contenuto=['Albero 180 cm'])
dentro(220, s219, 'Puntali', contenuto=['Puntale stella', 'Palline rosse'], l=20, h=15, p=20)
oggetto('s-culla', 'Culla', g['_terra'], 'parallelepipedo', (90, 50, 80), colore='#e8e6e0', pos=terra(200, 150))
oggetto('s-manichino', 'Manichino sartoria', g['_terra'], 'cilindro', (35, 35, 150), colore='#e8e6e0', pos=terra(460, 220))

# =========================================================================================================
# OFFICINA — muro interno e pilastri (trasparenze), banco a 2 piani, pannello pieno, fusti e bidoni
g = magazzino('Officina', 800, 600, 350, pavimento='resina', materialeMuri='mattoni')
apertura(g, 'portone', 'sotto', 520, 220, 260)
apertura(g, 'porta-vetro', 'sinistra', 400, 90, 210, cardini='destra')
for i in range(3): apertura(g, 'finestra', 'sopra', 100 + i * 220, 120, 100, quota=180)
arredo(g, 'muro', 'muro', 400, 300, 15, 260, 300, rot=0, nome='tramezzo')  # muro interno a metà stanza
arredo(g, 'pil1', 'pilastro', 200, 300, 35, 35, 350)
arredo(g, 'pil2', 'pilastro', 600, 300, 35, 35, 350)
arredo(g, 'term', 'termosifone', 12, 200, 100, 10, 60, z=15, rot=270)
arredo(g, 'quadro', 'quadro-elettrico', 12, 520, 40, 12, 50, z=150, rot=270)
arredo(g, 'scala', 'scala-pioli', 780, 120, 45, 12, 220, rot=90)
ban = mobile(g, 'banco', 'tavolo', 160, 120, 0, larghezza=200, profondita=80, altezza=90, nRipiani=2, nome='banco da lavoro')
pan = mobile(g, 'pannello', 'pannello', 160, 5, 0, larghezza=200, profondita=5, altezza=100, z=110)
sl = mobile(g, 'scaffale-legno', 'scaffale', 650, 40, 0, materiale='legno', profondita=45, fianchi='chiusi', schienale=True,
            colonne=colonne(2, 80, [R(50), R(40), R(40), R(35)]))
cm = mobile(g, 'cassettiera-alta', 'cassettiera', 780, 420, 90, materiale='metallo', colore='#c23a2b', zoccolo=12, fianchi='chiusi', profondita=45,
            colonne=colonne(1, 60, [C(10)] * 8), nome='minuteria')
zf = mobile(g, 'zona-fusti', 'zona', 640, 500, 0, larghezza=220, profondita=150, altezza=60, nome='fusti e bidoni')
# pannello forato: solo elenco
for i, t in enumerate(['Martello', 'Tenaglie', 'Pinze', 'Seghetto', 'Metro', 'Livella', 'Squadra', 'Cacciaviti piatti', 'Cacciaviti a croce', 'Chiavi inglesi']):
    oggetto(f'o-pan{i}', t, V(pan, 'pannello', 1))
# banco: pile miste (scatola su oggetto piatto, oggetto su scatola)
morsa = oggetto('o-morsa', 'Morsa', V(ban, 'piano', 1), 'parallelepipedo', (25, 15, 20), colore='#2b6cb0', pos={'x': 10, 'profondita': 10})
cv = oggetto('o-cassa-viti', 'Cassa avvitatori', V(ban, 'piano', 1), 'parallelepipedo', (45, 12, 35), colore='#3a8a4c', pos={'x': 120, 'profondita': 20})
s301 = scatola(301, V(ban, 'piano', 1), 'Punte', 30, 10, 25, forma='valigetta', materiale='plastica', colore='#e0a81f', pos=sopra(cv), contenuto=['Punte ferro', 'Punte legno', 'Punte muro'])
oggetto('o-flessibile', 'Smerigliatrice', V(ban, 'piano', 1), 'parallelepipedo', (30, 10, 12), colore='#d4572a', pos=sopra(s301))
scatola(302, V(ban, 'piano', 2), 'Viti grandi', 40, 25, 30, forma='cassetta', materiale='plastica', colore='#2b6cb0', contenuto=[('Viti 8×80', 200)])
scatola(303, V(ban, 'piano', 2), 'Stracci', 50, 30, 40, sacco=True, materiale='tela')
# scaffale di legno col cappello: scatole sopra fino al soffitto
for i in range(6):
    scatola(310 + i, V(sl, 'ripiano', 1 + i % 4, 1 + i % 2), ['Vernici', 'Pennelli', 'Silicone', 'Colla', 'Nastri', 'Guanti'][i],
            35, 25 + (i % 3) * 5, 30, materiale=['metallo', 'cartone', 'plastica', 'cartone', 'legno', 'plastica trasparente'][i])
s316 = scatola(316, V(sl, 'sopra', 1), 'Rotoli isolante', 60, 50, 40, sacco=True, materiale='plastica', colore='#e8e6e0')
scatola(317, V(sl, 'sopra', 1), 'Lana di roccia', 60, 40, 40, sacco=True, materiale='plastica', colore='#e0a81f', pos=sopra(s316))
# cassettiera alta: cassetti con scatoline dentro (elenco)
for i in range(8):
    scatola(320 + i, V(cm, 'cassetto', i + 1, 1), f'Minuteria {i + 1}', 15, 8, 20, materiale='plastica', contenuto=[(['Dadi M6', 'Rondelle', 'Viti legno', 'Tasselli', 'Fascette', 'Chiodi', 'Rivetti', 'Molle'][i], 50)])
# zona fusti: tutti i cilindri
scatola(330, V(zf, 'zona', 1), 'Olio esausto', 58, 88, 58, forma='cilindro', materiale='metallo', colore='#2f4f7a', pos={'x': 5, 'profondita': 5})
scatola(331, V(zf, 'zona', 1), 'Gasolio', 58, 88, 58, forma='cilindro', materiale='metallo', colore='#c23a2b', pos={'x': 70, 'profondita': 5})
scatola(332, V(zf, 'zona', 1), 'Acqua distillata', 30, 45, 30, forma='cilindro', materiale='plastica', colore='#2b6cb0', pos={'x': 140, 'profondita': 10})
scatola(333, V(zf, 'zona', 1), 'Segatura', 40, 50, 40, forma='cilindro', materiale='cartone', pos={'x': 175, 'profondita': 10})
scatola(334, V(zf, 'zona', 1), 'Vino della casa', 50, 70, 50, forma='cilindro', materiale='legno', pos={'x': 10, 'profondita': 80})
scatola(335, V(zf, 'zona', 1), 'Bulloni', 20, 25, 20, forma='cilindro', materiale='plastica trasparente', pos={'x': 80, 'profondita': 90})
# a terra: cassette di tutti i materiali impilate
c1 = scatola(340, g['_terra'], 'Legna', 50, 28, 35, forma='cassetta', materiale='legno', pos=terra(330, 40))
c2 = scatola(341, g['_terra'], 'Ritagli', 50, 28, 35, forma='cassetta', materiale='plastica', colore='#3a8a4c', pos=sopra(c1))
scatola(342, g['_terra'], 'Ferro', 50, 25, 35, forma='cassetta', materiale='metallo', pos=sopra(c2))
scatola(343, g['_terra'], 'Mele', 50, 20, 30, forma='cassetta', materiale='cartone', pos=terra(330, 120))

# =========================================================================================================
# DEPOSITO — prova di carico: 8 scaffaloni pieni e pallet a terra
g = magazzino('Deposito', 1500, 1000, 500, pavimento='cemento', materialeMuri='lamiera')
apertura(g, 'saracinesca', 'sinistra', 300, 400, 400)
apertura(g, 'porta-metallo', 'destra', 100, 90, 210)
for i in range(4): arredo(g, f'pil{i}', 'pilastro', 375 + i * 250, 500, 40, 40, 500)
n = 401
materiali = ['cartone'] * 6 + ['plastica', 'plastica trasparente', 'legno', 'metallo']
for f in range(8):
    x = 200 + (f % 4) * 350
    y = 150 if f < 4 else 820
    sc = mobile(g, f'scaffalone{f}', 'scaffale', x, y, 0 if f < 4 else 180, materiale='metallo', profondita=80, fianchi='aperti',
                colonne=colonne(3, 100, [R(60), R(60), R(60), R(60), R(50)]), colore='#2f4f7a')
    for col in (1, 2, 3):
        for r in (1, 2, 3, 4, 5):
            for k in range(random.choice([1, 2, 2])):
                mat = random.choice(materiali)
                forma = random.choice(['scatola'] * 6 + ['cassetta', 'valigetta'])
                if forma == 'valigetta' and mat in ('cartone', 'plastica trasparente'): mat = 'plastica'
                scatola(n, V(sc, 'ripiano', r, col), f'Lotto {n}', random.choice([30, 40, 45]), random.choice([20, 25, 30, 40]), random.choice([30, 40, 60]),
                        forma=forma, materiale=mat, contenuto=[f'Articolo {n}-{j}' for j in range(random.randint(0, 3))])
                n += 1
# pallet a terra: pile di sacchi e scatole
for pz in range(4):
    base = terra(150 + pz * 300, 250)
    prima = scatola(n, g['_terra'], f'Pallet {pz + 1}', 100, 40, 80, materiale='legno', pos=base); n += 1
    sotto = prima
    for k in range(3):
        sotto = scatola(n, g['_terra'], f'Sacchi {pz + 1}.{k + 1}', 90, 15, 70, sacco=True, materiale=random.choice(['tela', 'plastica']), pos=sopra(sotto)); n += 1
oggetto('d-transpallet', 'Transpallet', g['_terra'], 'parallelepipedo', (55, 120, 120), colore='#e0a81f', pos=terra(1420, 300))
banc = None
for i in range(3):
    banc = oggetto(f'd-bancale{i}', 'Bancale vuoto', g['_terra'], modello='pallet', pos=sopra(banc) if banc else terra(1360, 20))
arredo(g, 'muletto', 'generico', 1300, 650, 110, 220, 210, nome='Muletto', colore='#e0a81f')

# =========================================================================================================
# RIMESSA — orto e campagna: tutto dal catalogo (macchine, attrezzi al muro, tubi, damigiane, fieno)
g = magazzino('Rimessa', 900, 600, 320, pavimento='terra battuta', materialeMuri='mattoni')
apertura(g, 'portone', 'sotto', 650, 220, 260)
apertura(g, 'finestra', 'sopra', 600, 100, 80, quota=180)
P = 600
# attrezzi a mano in piedi contro il muro di fondo, uno accanto all'altro
attrezzi = [('vanga', 'Vanga'), ('badile', 'Badile'), ('zappa', 'Zappa'), ('zappa', 'Zappa grande'), ('rastrello', 'Rastrello'),
            ('rastrello-foglie', 'Rastrello foglie'), ('forca', 'Forca'), ('tridente', 'Forcone'), ('piccone', 'Piccone'),
            ('mazza', 'Mazza'), ('scure', 'Scure'), ('falce', 'Falce'), ('scopa-saggina', 'Scopa di saggina'), ('svettatoio', 'Svettatoio')]
x = 20
for i, (k, nome) in enumerate(attrezzi):
    larg = {'rastrello': 36, 'rastrello-foglie': 47, 'piccone': 75, 'falce': 62, 'scopa-saggina': 30, 'forca': 18, 'tridente': 18, 'mazza': 9}.get(k, 18)
    prof = {'piccone': 4, 'falce': 14, 'mazza': 20, 'zappa': 20, 'scure': 17}.get(k, 9)
    cosa(g, f'r-att{i}', k, nome, x, P - prof - 2)
    x += larg + 6
# macchine
cosa(g, 'r-motozappa', 'motozappa', 'Motozappa Honda', 40, 330)
cosa(g, 'r-tosaerba', 'tosaerba', 'Tosaerba', 170, 380)
cosa(g, 'r-trattorino', 'trattorino', 'Trattorino', 620, 360, rotazione=90)
cosa(g, 'r-decesp', 'decespugliatore', 'Decespugliatore Stihl', 760, P - 32)
cosa(g, 'r-motosega', 'motosega', 'Motosega', 250, 300)
cosa(g, 'r-soffiatore', 'soffiatore', 'Soffiatore', 300, 300)
cosa(g, 'r-biotrit', 'biotrituratore', 'Biotrituratore', 820, 200)
cosa(g, 'r-generatore', 'generatore', 'Generatore', 820, 120)
cosa(g, 'r-carriola', 'carriola', 'Carriola', 490, 250, rotazione=90)
cosa(g, 'r-carrello', 'tubo-carrello', 'Avvolgitubo', 520, 470)
cosa(g, 'r-pompa', 'pompa-zaino', 'Pompa a spalla verderame', 580, 520)
cosa(g, 'r-irroratore', 'irroratore', 'Irroratore 5 L', 650, 540)
cosa(g, 'r-annaff1', 'annaffiatoio', 'Annaffiatoio', 700, 540)
cosa(g, 'r-annaff2', 'annaffiatoio', 'Annaffiatoio piccolo', 740, 545, misure=(16, 30, 30), colore='#2b6cb0')
# tubi arrotolati impilati, rotoli, reti
t1 = cosa(g, 'r-tubo1', 'tubo-rotolo', 'Tubo 25 m', 20, 230)
t2 = oggetto('r-tubo2', 'Tubo 15 m', g['_terra'], modello='tubo-rotolo', colore='#e0a81f', pos=sopra(t1))
oggetto('r-tubo3', 'Tubo gocciolante', g['_terra'], modello='tubo-goccia', pos=sopra(t2))
cosa(g, 'r-rete', 'rete-rotolo', 'Rete recinzione', 90, 240)
cosa(g, 'r-canne', 'canne', 'Canne per pomodori', 130, 245)
cosa(g, 'r-paletti', 'paletti', 'Paletti di castagno', 150, 240)
cosa(g, 'r-telo', 'telo-rotolo', 'Telo pacciamatura', 180, 250)
# cantina e campagna
for i in range(3): cosa(g, f'r-dam{i}', 'damigiana', 'Damigiana vino' if i < 2 else 'Damigiana olio', 20 + i * 52, 20)
cosa(g, 'r-botte', 'botte', 'Botte', 190, 20)
cosa(g, 'r-tanica', 'tanica', 'Tanica miscela', 280, 20, colore='#3a8a4c')
f1 = cosa(g, 'r-fieno1', 'balla-fieno', 'Fieno', 340, 10)
oggetto('r-fieno2', 'Fieno', g['_terra'], modello='balla-fieno', pos=sopra(f1))
cosa(g, 'r-mangime', 'sacco-mangime', 'Mangime galline', 450, 10)
c1 = cosa(g, 'r-cass1', 'cassetta-vendemmia', 'Cassette vendemmia', 530, 10)
c2 = oggetto('r-cass2', 'Cassette vendemmia', g['_terra'], modello='cassetta-vendemmia', pos=sopra(c1))
oggetto('r-cass3', 'Cassette vendemmia', g['_terra'], modello='cassetta-vendemmia', pos=sopra(c2))
cosa(g, 'r-vasi', 'vaso', 'Vasi di terracotta', 600, 10)
cosa(g, 'r-scala', 'scala-frutta', 'Scala per le olive', 850, P - 90)
ce = cosa(g, 'r-ceppo', 'ceppo', 'Ceppo', 770, 140)
oggetto('r-accetta', 'Accetta', g['_terra'], modello='accetta', rotZ=90, pos=sopra(ce))
cosa(g, 'r-legna', 'legna', 'Legna', 640, 140)
# impianti: si vedono ma non escono nella ricerca
arredo(g, 'quadro', 'quadro-elettrico', 12, 330, 40, 12, 50, z=150, rot=270)
arredo(g, 'caldaia', 'caldaia', 20, 220, 45, 35, 75, z=120, rot=270)
arredo(g, 'pil', 'pilastro', 450, 320, 35, 35, 320)
# uno scaffale per le cose piccole
sr = mobile(g, 'scaffale', 'scaffale', 22, 470, 270, materiale='metallo', profondita=40, fianchi='aperti',
            colonne=colonne(1, 92, [R(40), R(40), R(40), R(40)]))
scatola(701, V(sr, 'ripiano', 1, 1), 'Semi', 30, 15, 20, forma='cassetta', materiale='plastica', contenuto=['Semi pomodoro', 'Semi zucchine', 'Semi insalata', 'Semi fagiolini'])
scatola(702, V(sr, 'ripiano', 1, 1), 'Concimi', 40, 25, 30, materiale='plastica', contenuto=['Concime granulare', 'Solfato di rame', 'Zolfo'])
scatola(703, V(sr, 'ripiano', 2, 1), 'Legature', 30, 15, 20, contenuto=['Rafia', 'Spago', 'Fascette'])
oggetto('r-cesoie', 'Cesoie Felco', V(sr, 'ripiano', 3, 1), modello='cesoie', pos={'x': 10, 'profondita': 5})
oggetto('r-trapiant', 'Trapiantatore', V(sr, 'ripiano', 3, 1), modello='trapiantatore', pos={'x': 30, 'profondita': 5})
oggetto('r-segh', 'Seghetto da potatura', V(sr, 'ripiano', 3, 1), modello='seghetto-potatura', pos={'x': 45, 'profondita': 5})
oggetto('r-falcetto', 'Falcetto', V(sr, 'ripiano', 3, 1), modello='falcetto', pos={'x': 60, 'profondita': 5})

# ---------------------------------------------------------------------------------------------------------
for g in d['magazzini']: g.pop('_terra', None)
for m in d['mobili']: m.pop('_vani', None)
FILE.write_text(json.dumps(d, ensure_ascii=False, indent=1))
nums = [s['numero'] for s in d['scatole']]
assert len(nums) == len(set(nums)), 'numeri di scatola doppi'
print('magazzini:', [g['nome'] for g in d['magazzini']])
print('scatole:', len(d['scatole']), 'oggetti:', len(d['oggetti']), 'mobili:', len(d['mobili']), 'vani:', len(d['vani']), 'arredi:', len(d['arredi']))
