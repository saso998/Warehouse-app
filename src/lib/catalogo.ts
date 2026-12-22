// Catalogo degli oggetti con una forma propria (attrezzi, macchine, veicoli, cose di casa, impianti…).
// Ogni modello è fatto di pezzi semplici descritti come dati, in centimetri, alla misura tipica:
//   x = larghezza (sinistra→destra), y = altezza (dal pavimento, è il CENTRO del pezzo), z = profondità (+ = davanti).
// Nel 3D il modello viene poi stirato per avere esattamente le misure scelte (anche una sola: es. solo la lunghezza).
// Colori dei pezzi: 'P' = colore principale (quello scelto dall'utente o quello tipico), 'P2' = principale più scuro,
// oppure una delle sigle qui sotto, oppure un colore #rrggbb.

export type Forma = 'b' | 'r' | 'c' | 'kt' | 'cx' | 'cz' | 's' | 'k' | 'kd' | 'kx' | 'kz' | 'tx' | 'ty' | 'tz' | 'a' | 'az';
/** [forma, x, y, z, larghezza, altezza, profondità, colore, rotX, rotY, rotZ] (cm, gradi) */
export type Parte = [Forma, number, number, number, number, number, number, string, number?, number?, number?];
export type Categoria = 'orto' | 'macchine' | 'campagna' | 'garage' | 'veicoli' | 'casa' | 'tempo-libero' | 'struttura';
export interface Modello {
  k: string;
  nome: string;
  cat: Categoria;
  colore: string;
  parti: Parte[];
  /** compare nella ricerca? (impianti e struttura di solito no) */
  cerca: boolean;
  /** parole in più per trovarlo nel catalogo e nella ricerca */
  parole?: string;
  /** cm da terra (cose appese al muro: caldaia, quadro elettrico…) */
  quota?: number;
  /** misure tipiche (cm), calcolate dai pezzi */
  l: number; p: number; h: number;
}

export const CATEGORIE: { k: Categoria; nome: string }[] = [
  { k: 'orto', nome: 'Orto e giardino' },
  { k: 'macchine', nome: 'Macchine a motore' },
  { k: 'campagna', nome: 'Campagna e cantina' },
  { k: 'garage', nome: 'Garage e officina' },
  { k: 'veicoli', nome: 'Veicoli' },
  { k: 'casa', nome: 'Casa e pulizie' },
  { k: 'tempo-libero', nome: 'Sport e tempo libero' },
  { k: 'struttura', nome: 'Impianti e struttura' },
];

export const COLORI_PEZZI: Record<string, { c: string; r?: number; met?: number; op?: number }> = {
  L: { c: '#a8794a', r: 0.8 }, // legno
  L2: { c: '#7a5532', r: 0.85 }, // legno scuro
  A: { c: '#b9bec4', r: 0.35, met: 0.75 }, // acciaio
  G: { c: '#5f646b', r: 0.45, met: 0.5 }, // ferro / grigio scuro
  N: { c: '#1e1f22', r: 0.6 }, // nero
  K: { c: '#262626', r: 0.9 }, // gomma
  B: { c: '#eeeeea', r: 0.5 }, // bianco
  R: { c: '#c23a2b', r: 0.5 },
  V: { c: '#3a8a4c', r: 0.55 },
  Y: { c: '#e0a81f', r: 0.5 },
  O: { c: '#d4572a', r: 0.5 },
  U: { c: '#2b6cb0', r: 0.5 }, // blu
  M: { c: '#6b4a2e', r: 0.85 }, // marrone
  F: { c: '#d8c27a', r: 0.95 }, // paglia, fieno
  C: { c: '#b08a5a', r: 0.9 }, // cartone
  T: { c: '#cfe3ea', r: 0.1, op: 0.45 }, // vetro, plastica trasparente
  Z: { c: '#9aa1a8', r: 0.6 }, // grigio chiaro
  E: { c: '#4f7a4a', r: 0.9 }, // verde foglia
};

// ---- pezzi -----------------------------------------------------------------------------------------------
type Rot = [number, number, number] | undefined;
const p = (f: Forma, x: number, y: number, z: number, w: number, h: number, d: number, c = 'P', r?: Rot): Parte =>
  r ? [f, x, y, z, w, h, d, c, r[0], r[1], r[2]] : [f, x, y, z, w, h, d, c];
/** parallelepipedo */
const B = (x: number, y: number, z: number, w: number, h: number, d: number, c = 'P', r?: Rot) => p('b', x, y, z, w, h, d, c, r);
/** parallelepipedo arrotondato */
const RB = (x: number, y: number, z: number, w: number, h: number, d: number, c = 'P', r?: Rot) => p('r', x, y, z, w, h, d, c, r);
/** cilindro in piedi */
const C = (x: number, y: number, z: number, dx: number, h: number, dz = dx, c = 'P', r?: Rot) => p('c', x, y, z, dx, h, dz, c, r);
/** tronco di cono, più largo in alto (secchi, vasi) */
const KT = (x: number, y: number, z: number, dx: number, h: number, dz = dx, c = 'P') => p('kt', x, y, z, dx, h, dz, c);
/** cilindro sdraiato lungo x */
const CX = (x: number, y: number, z: number, l: number, dy: number, dz = dy, c = 'P', r?: Rot) => p('cx', x, y, z, l, dy, dz, c, r);
/** cilindro sdraiato lungo z */
const CZ = (x: number, y: number, z: number, dx: number, dy: number, l: number, c = 'P', r?: Rot) => p('cz', x, y, z, dx, dy, l, c, r);
/** sfera / ellissoide */
const S = (x: number, y: number, z: number, w: number, h: number, d = w, c = 'P', r?: Rot) => p('s', x, y, z, w, h, d, c, r);
/** cono con la punta in su (kd: in giù; kx/kz: sdraiato, punta verso +x / +z) */
const K = (x: number, y: number, z: number, dx: number, h: number, dz = dx, c = 'P', r?: Rot) => p('k', x, y, z, dx, h, dz, c, r);
/** ruota / anello verticale che rotola avanti-indietro (asse x): spessore t, diametro D */
const TX = (x: number, y: number, z: number, t: number, D: number, c = 'K') => p('tx', x, y, z, t, D, D, c);
/** anello verticale di fronte (asse z) */
const TZ = (x: number, y: number, z: number, t: number, D: number, c = 'K') => p('tz', x, y, z, D, D, t, c);
/** anello sdraiato (asse y): rotoli di tubo, gomme coricate */
const TY = (x: number, y: number, z: number, t: number, D: number, c = 'K') => p('ty', x, y, z, D, t, D, c);
/** maniglia ad arco (mezzo anello) nel piano x-y: larga W, alta H; y = centro */
const AR = (x: number, y: number, z: number, W: number, H: number, t = 2.5, c = 'N', r?: Rot) => p('a', x, y, z, W, H, t, c, r);
/** arco nel piano z-y */
const AZ = (x: number, y: number, z: number, D: number, H: number, t = 2.5, c = 'N') => p('az', x, y, z, t, H, D, c);

/** Ruota con mozzo, che rotola avanti-indietro. */
const ruota = (x: number, y: number, z: number, D: number, t: number, cer = 'G'): Parte[] => [TX(x, y, z, t, D, 'K'), CX(x, y, z, t * 0.8, D * 0.55, D * 0.55, cer)];
/** Manico di legno in piedi, da y0 a y1. */
const asta = (y0: number, y1: number, d = 3.5, c = 'L', x = 0, z = 0) => C(x, (y0 + y1) / 2, z, d, y1 - y0, d, c);
/** Motore a scoppio (blocco con serbatoio e tappo). */
/** Telaio tubolare (generatori, motopompe): largo w, alto h, profondo d. */
const telaio = (w: number, h: number, d: number, c = 'G'): Parte[] => [
  ...[-1, 1].flatMap((sx) => [CZ(sx * w / 2, 2, 0, 3, 3, d, c), CZ(sx * w / 2, h, 0, 3, 3, d, c), C(sx * w / 2, h / 2, -d / 2, 3, h, 3, c), C(sx * w / 2, h / 2, d / 2, 3, h, 3, c)]),
  CX(0, h, -d / 2, w, 3, 3, c), CX(0, h, d / 2, w, 3, 3, c),
];
const motore = (x: number, y: number, z: number, s = 1): Parte[] => [
  RB(x, y, z, 28 * s, 24 * s, 26 * s, 'N'), RB(x, y + 15 * s, z - 2 * s, 22 * s, 8 * s, 18 * s, 'P'), C(x + 6 * s, y + 20 * s, z, 4 * s, 3 * s, 4 * s, 'N'),
];

// ---- il catalogo ----------------------------------------------------------------------------------------
type Opz = { cerca?: boolean; parole?: string; quota?: number; /** misure tipiche vere, quando i pezzi semplici non bastano a darle */ mis?: [number, number, number] };
const M: (Omit<Modello, 'l' | 'p' | 'h'> & { mis?: [number, number, number] })[] = [];
const m = (k: string, nome: string, cat: Categoria, colore: string, parti: Parte[], o: Opz = {}) =>
  M.push({ k, nome, cat, colore, parti, cerca: o.cerca ?? cat !== 'struttura', parole: o.parole, quota: o.quota, mis: o.mis });

// ===== ORTO E GIARDINO: attrezzi a mano (in piedi, come si appoggiano al muro) =====
m('vanga', 'Vanga', 'orto', '#6b7077', [asta(26, 108), CX(0, 110, 0, 14, 3.2, 3.2, 'L'), B(0, 13, 0, 18, 26, 1.2, 'P'), C(0, 27, 0, 4, 4, 4, 'G')], { mis: [18, 5, 111] });
m('badile', 'Badile', 'orto', '#3a3d44', [asta(30, 118), AR(0, 123, 0, 13, 10, 2.5, 'N'), B(0, 15, 1, 24, 30, 2, 'P', [-10, 0, 0]), C(0, 31, 0, 4.5, 5, 4.5, 'G')], { parole: 'pala', mis: [24, 8, 127] });
m('pala-neve', 'Pala da neve', 'orto', '#c23a2b', [asta(30, 125, 3.2, 'Z'), AR(0, 130, 0, 13, 10, 2.5, 'N'), B(0, 18, 2, 50, 36, 2, 'P', [-12, 0, 0])]);
m('zappa', 'Zappa', 'orto', '#5f646b', [asta(0, 122), C(0, 122, 0, 5, 7, 5, 'G'), B(0, 122, 9, 15, 3, 16, 'P', [12, 0, 0])], { mis: [15, 22, 125] });
m('zappetta', 'Zappetta', 'orto', '#5f646b', [asta(0, 40, 3, 'L'), C(0, 40, 0, 4, 5, 4, 'G'), B(0, 41, 6, 8, 2, 10, 'P', [10, 0, 0]), B(0, 41, -5, 2, 2, 8, 'P')], { parole: 'zappino sarchiello' });
m('piccone', 'Piccone', 'orto', '#5f646b', [asta(0, 88, 4), CZ(0, 88, 0, 4, 4, 70, 'P'), K(0, 88, 37, 4, 6, 4, 'P', [90, 0, 0])], { mis: [6, 75, 90] });
m('rastrello', 'Rastrello', 'orto', '#5f646b', [asta(0, 145, 3), B(0, 146, 0, 36, 2.5, 3, 'P'), ...Array.from({ length: 12 }, (_, i) => B(-16.5 + i * 3, 146, 4, 1, 1, 7, 'P'))]);
m('rastrello-foglie', 'Rastrello per foglie', 'orto', '#3a8a4c', [asta(0, 120, 3), ...Array.from({ length: 11 }, (_, i) => { const a = (-40 + i * 8) * Math.PI / 180; return B(Math.sin(a) * 18, 120 + Math.cos(a) * 18, 0, 1.5, 36, 0.6, 'P', [0, 0, -(-40 + i * 8)]); })], { parole: 'scopa giardino ventaglio', mis: [45, 5, 155] });
m('forca', 'Forca', 'orto', '#5f646b', [asta(28, 120), AR(0, 125, 0, 13, 10, 2.5, 'N'), B(0, 27, 0, 18, 3, 3, 'P'), ...[-7, -2.5, 2.5, 7].map((x) => B(x, 13, 0, 1.5, 26, 1.5, 'P'))], { parole: 'forcone vangatore', mis: [18, 5, 133] });
m('tridente', 'Tridente', 'orto', '#5f646b', [asta(0, 120), ...[-8, 0, 8].map((x) => C(x, 140, 0, 1.4, 38, 1.4, 'P')), B(0, 122, 0, 18, 3, 2, 'P')], { parole: 'forcone fieno', mis: [17, 5, 159] });
m('mazza', 'Mazza', 'orto', '#3a3d44', [asta(0, 85, 4), CZ(0, 89, 0, 9, 9, 20, 'P')], { parole: 'mazzetta' });
m('accetta', 'Accetta', 'orto', '#c23a2b', [asta(0, 40, 3.5, 'L'), B(0, 40, 5, 2, 9, 12, 'A')], { parole: 'ascia' });
m('scure', 'Scure', 'orto', '#3a3d44', [asta(0, 80, 4, 'L'), B(0, 76, 7, 2.5, 14, 16, 'P')], { parole: 'ascia grande', mis: [3, 19, 86] });
m('roncola', 'Roncola', 'orto', '#5f646b', [asta(0, 14, 3.5, 'L'), B(0, 24, 2, 1, 20, 6, 'P'), B(0, 33, 6, 1, 4, 6, 'P', [-30, 0, 0])]);
m('falce', 'Falce fienaia', 'orto', '#5f646b', [asta(0, 160, 3.5), CX(6, 105, 0, 12, 2.5, 2.5, 'L'), B(0, 160, 30, 1, 6, 60, 'P', [-8, 0, 0])]);
m('falcetto', 'Falcetto', 'orto', '#5f646b', [asta(0, 13, 3, 'L'), AZ(0, 19, 5, 12, 12, 1.2, 'A')], { mis: [3, 12, 25] });
m('cesoie', 'Cesoie da potatura', 'orto', '#c23a2b', [B(-1, 8, 0, 2, 16, 1.5, 'P', [0, 0, 6]), B(1, 8, 0, 2, 16, 1.5, 'P', [0, 0, -6]), B(0, 19, 0, 2.5, 7, 0.8, 'A')], { parole: 'forbici potatura', mis: [6, 2, 23] });
m('troncarami', 'Troncarami', 'orto', '#3a8a4c', [C(-3, 32, 0, 2.5, 64, 2.5, 'P', [0, 0, 4]), C(3, 32, 0, 2.5, 64, 2.5, 'P', [0, 0, -4]), B(0, 70, 0, 4, 12, 1.5, 'A')], { parole: 'forbici lunghe' });
m('svettatoio', 'Svettatoio', 'orto', '#e0a81f', [asta(0, 240, 3, 'P'), B(0, 248, 3, 2, 14, 6, 'A'), C(4, 160, 0, 0.6, 150, 0.6, 'N')], { parole: 'potatore asta', mis: [5, 8, 254] });
m('seghetto-potatura', 'Seghetto da potatura', 'orto', '#c23a2b', [B(0, 7, 0, 3, 14, 2.5, 'P'), B(0, 30, 0, 0.8, 32, 4, 'A')], { mis: [4, 6, 46] });
m('trapiantatore', 'Trapiantatore', 'orto', '#3a8a4c', [C(0, 6, 0, 3, 12, 3, 'P'), B(0, 19, 1, 6, 15, 1, 'A', [-8, 0, 0])], { parole: 'paletta giardino', mis: [6, 3, 26] });
m('annaffiatoio', 'Annaffiatoio', 'orto', '#3a8a4c', [C(0, 15, 0, 22, 30, 16), CZ(0, 26, 18, 2.5, 2.5, 24, 'P', [-35, 0, 0]), C(0, 36, 27, 5, 2, 5, 'P'), AZ(0, 34, -4, 20, 12, 2.2, 'P')], { parole: 'innaffiatoio', mis: [22, 52, 39] });
m('irroratore', 'Irroratore a pompa', 'orto', '#e8e6e0', [C(0, 22, 0, 22, 44, 22), C(0, 47, 0, 8, 10, 8, 'R'), CZ(9, 30, 10, 1.2, 1.2, 40, 'N', [-60, 0, 0])], { parole: 'pompa a pressione spruzzino verderame', mis: [24, 30, 49] });
m('pompa-zaino', 'Pompa a zaino', 'orto', '#e0a81f', [RB(0, 30, 0, 38, 50, 18), C(0, 58, 0, 10, 6, 10, 'N'), C(20, 30, 5, 1.5, 55, 1.5, 'N'), CZ(-22, 60, 10, 1.2, 1.2, 50, 'A', [-50, 0, 0])], { parole: 'atomizzatore a spalla irroratrice' });
m('tubo-carrello', 'Avvolgitubo con carrello', 'orto', '#3a8a4c', [...ruota(-22, 15, 0, 30, 4), ...ruota(22, 15, 0, 30, 4), CX(0, 32, 0, 36, 30, 30, 'V'), TX(0, 32, 0, 32, 34, 'P'), C(-20, 55, -8, 2.5, 50, 2.5, 'G'), C(20, 55, -8, 2.5, 50, 2.5, 'G'), CX(0, 80, -8, 42, 3, 3, 'G')], { parole: 'tubo gomma acqua' });
m('tubo-muro', 'Avvolgitubo da muro', 'orto', '#3a8a4c', [B(0, 20, -8, 30, 40, 2, 'Z'), CZ(0, 22, 4, 28, 28, 20, 'V'), TZ(0, 22, 4, 18, 30, 'P'), C(15, 22, 4, 3, 10, 3, 'N')], { parole: 'tubo acqua', quota: 60, mis: [30, 25, 40] });
m('tubo-rotolo', 'Tubo arrotolato', 'orto', '#3a8a4c', [TY(0, 3, 0, 3, 50, 'P'), TY(0, 6, 0, 3, 46, 'P'), TY(0, 9, 0, 3, 50, 'P')], { parole: 'tubo gomma acqua irrigazione', mis: [49, 49, 11] });
m('tubo-goccia', 'Rotolo ala gocciolante', 'orto', '#1e1f22', [CX(0, 15, 0, 30, 30, 30, 'P'), CX(0, 15, 0, 32, 8, 8, 'Z')], { parole: 'irrigazione goccia manichetta' });
m('irrigatore', 'Irrigatore', 'orto', '#3a8a4c', [B(0, 2, 0, 16, 4, 16, 'P'), C(0, 10, 0, 3, 14, 3, 'G'), CX(0, 18, 0, 22, 2, 2, 'A')], { parole: 'spruzzatore girandola', mis: [19, 21, 18] });
m('carriola', 'Carriola', 'orto', '#3a8a4c', [...ruota(0, 20, 52, 38, 9), RB(0, 50, 0, 62, 32, 80, 'P'), CZ(-24, 40, -45, 3.5, 3.5, 70, 'G', [-8, 0, 0]), CZ(24, 40, -45, 3.5, 3.5, 70, 'G', [-8, 0, 0]), C(-20, 15, -20, 3, 30, 3, 'G'), C(20, 15, -20, 3, 30, 3, 'G')]);
m('carrello-giardino', 'Carrello da giardino', 'orto', '#3a8a4c', [...ruota(-40, 15, -25, 28, 7), ...ruota(40, 15, -25, 28, 7), ...ruota(-40, 15, 25, 28, 7), ...ruota(40, 15, 25, 28, 7), B(0, 45, 0, 90, 35, 60), C(0, 30, 50, 2.5, 60, 2.5, 'G', [55, 0, 0])], { parole: 'rimorchio cassone' });
m('vaso', 'Vaso', 'orto', '#c96a3c', [KT(0, 15, 0, 30, 30, 30), TY(0, 30, 0, 3, 32, 'P')], { parole: 'vaso terracotta fioriera' });
m('vaso-pianta', 'Pianta in vaso', 'orto', '#c96a3c', [KT(0, 14, 0, 30, 28), S(0, 50, 0, 46, 50, 46, 'E')], { parole: 'pianta limone ulivo' });
m('fioriera', 'Fioriera', 'orto', '#c96a3c', [B(0, 15, 0, 80, 30, 25), B(0, 31, 0, 74, 2, 20, 'M')], { parole: 'cassetta fiori balconiera' });
m('canne', 'Fascio di canne', 'orto', '#d8c27a', [...Array.from({ length: 9 }, (_, i) => C((i % 3) * 3 - 3, 100, Math.floor(i / 3) * 3 - 3, 2, 200, 2, 'P')), TY(0, 60, 0, 1.5, 11, 'N'), TY(0, 150, 0, 1.5, 11, 'N')], { parole: 'tutori bambù pali' });
m('paletti', 'Fascio di paletti', 'orto', '#7a5532', [...Array.from({ length: 7 }, (_, i) => C((i % 3) * 6 - 6, 90, Math.floor(i / 3) * 6 - 6, 5, 180, 5, 'P')), TY(0, 50, 0, 2, 20, 'G'), TY(0, 130, 0, 2, 20, 'G')], { parole: 'pali tutori castagno', mis: [18, 17, 176] });
m('rete-rotolo', 'Rotolo di rete', 'orto', '#3a8a4c', [C(0, 50, 0, 30, 100, 30, 'P'), C(0, 50, 0, 32, 96, 32, 'T')], { parole: 'rete recinzione plastificata' });
m('telo-rotolo', 'Rotolo telo pacciamatura', 'orto', '#1e1f22', [CX(0, 10, 0, 120, 20, 20, 'P'), CX(0, 10, 0, 124, 6, 6, 'C')], { parole: 'telo nero tessuto non tessuto', mis: [124, 23, 20] });
m('cesto', 'Cesto di vimini', 'orto', '#b8955a', [C(0, 15, 0, 40, 30, 30, 'P'), AR(0, 40, 0, 30, 20, 2, 'P')], { parole: 'cesta paniere' });
m('scala-frutta', 'Scala a tre piedi', 'orto', '#a8794a', [B(-22, 115, 0, 5, 230, 5, 'P', [0, 0, -7]), B(22, 115, 0, 5, 230, 5, 'P', [0, 0, 7]), C(0, 110, -40, 4, 225, 4, 'P', [-20, 0, 0]), ...Array.from({ length: 7 }, (_, i) => B(0, 25 + i * 28, 0, 38 - i * 4, 3, 4, 'P'))], { parole: 'scala raccolta frutta olive' });
m('compostiera', 'Compostiera', 'orto', '#1e1f22', [C(0, 40, 0, 75, 80, 75, 'P'), C(0, 82, 0, 70, 6, 70, 'P2'), B(0, 12, 38, 30, 20, 1, 'P2')], { parole: 'compost' });
m('cisterna', 'Bidone acqua piovana', 'orto', '#3a8a4c', [C(0, 55, 0, 60, 110), C(0, 111, 0, 62, 4, 62, 'N'), CZ(0, 12, 32, 3, 3, 6, 'A')], { parole: 'cisterna serbatoio acqua' });
m('mini-serra', 'Serra da balcone', 'orto', '#cfe3ea', [B(0, 80, 0, 70, 160, 50, 'T'), ...[[-34, -24], [34, -24], [-34, 24], [34, 24]].map(([x, z]) => C(x, 80, z, 2, 160, 2, 'V'))], { parole: 'serretta' });
m('spaventapasseri', 'Spaventapasseri', 'orto', '#a8794a', [asta(0, 170, 4), CX(0, 130, 0, 100, 4, 4, 'L'), S(0, 160, 0, 26, 26, 26, 'F'), K(0, 180, 0, 40, 14, 40, 'F'), B(0, 120, 0, 40, 40, 12, '#3a5f8a')], { mis: [100, 48, 187] });

// ===== MACCHINE A MOTORE =====
m('tosaerba', 'Tosaerba', 'macchine', '#c23a2b', [RB(0, 20, 0, 50, 26, 56), ...ruota(-25, 11, -22, 22, 5), ...ruota(25, 11, -22, 22, 5), ...ruota(-25, 9, 22, 18, 5), ...ruota(25, 9, 22, 18, 5), ...motore(0, 40, 6, 0.9), B(0, 33, -38, 36, 24, 22, 'N'), C(-18, 60, -45, 2.5, 60, 2.5, 'G', [-35, 0, 0]), C(18, 60, -45, 2.5, 60, 2.5, 'G', [-35, 0, 0]), CX(0, 85, -62, 40, 3, 3, 'N')], { parole: 'rasaerba falciatrice prato' });
m('trattorino', 'Trattorino rasaerba', 'macchine', '#3a8a4c', [RB(0, 50, 10, 90, 40, 170), ...ruota(-42, 30, -55, 60, 22), ...ruota(42, 30, -55, 60, 22), ...ruota(-42, 18, 55, 36, 14), ...ruota(42, 18, 55, 36, 14), RB(0, 95, -30, 45, 40, 40, 'N'), C(0, 105, 25, 4, 40, 4, 'N', [-25, 0, 0]), TZ(0, 125, 30, 3, 32, 'N'), B(0, 12, 0, 110, 12, 80, 'P2')], { parole: 'trattore rasaerba', mis: [113, 206, 119] });
m('decespugliatore', 'Decespugliatore', 'macchine', '#d4572a', [C(0, 100, 0, 3.5, 170, 3.5, 'G', [0, 0, 0]), RB(0, 175, 0, 20, 22, 18), CX(0, 150, 0, 50, 3, 3, 'N'), B(0, 14, 6, 26, 6, 26, 'N'), C(0, 10, 0, 18, 3, 18, 'O')], { parole: 'tagliaerba filo motore' });
m('motozappa', 'Motozappa', 'macchine', '#c23a2b', [...motore(0, 55, 0, 1.2), ...Array.from({ length: 6 }, (_, i) => TX(-40 + i * 16, 20, 0, 4, 36, 'G')), CX(0, 20, 0, 100, 4, 4, 'G'), B(0, 38, 0, 50, 8, 40, 'P'), C(-18, 75, -45, 3, 80, 3, 'G', [-50, 0, 0]), C(18, 75, -45, 3, 80, 3, 'G', [-50, 0, 0]), CX(0, 100, -75, 45, 3, 3, 'N')], { parole: 'zappatrice fresa', mis: [101, 126, 99] });
m('motocoltivatore', 'Motocoltivatore', 'macchine', '#c23a2b', [...motore(0, 55, 15, 1.4), ...ruota(-35, 30, 0, 60, 16), ...ruota(35, 30, 0, 60, 16), B(0, 40, 45, 70, 20, 40, 'P2'), C(-22, 75, -60, 3, 100, 3, 'G', [-55, 0, 0]), C(22, 75, -60, 3, 100, 3, 'G', [-55, 0, 0]), CX(0, 105, -100, 55, 3.5, 3.5, 'N')], { parole: 'trattorino fresa' });
m('motosega', 'Motosega', 'macchine', '#d4572a', [RB(0, 14, -10, 22, 22, 30), AR(0, 28, -6, 18, 12, 3, 'N'), B(0, 12, 28, 1.5, 9, 50, 'A'), B(0, 12, 28, 2.2, 10.5, 52, 'N')], { parole: 'sega catena', mis: [25, 93, 29] });
m('soffiatore', 'Soffiatore', 'macchine', '#d4572a', [RB(0, 18, 0, 28, 30, 32), CZ(0, 10, 40, 8, 8, 50, 'N'), AR(0, 38, 0, 20, 10, 3, 'N')], { parole: 'aspirafoglie', mis: [22, 85, 37] });
m('tagliasiepi', 'Tagliasiepi', 'macchine', '#3a8a4c', [RB(0, 10, -15, 14, 18, 30), AZ(0, 22, -12, 18, 10, 3, 'N'), B(0, 8, 35, 3, 6, 60, 'A')], { parole: 'tosasiepi', mis: [20, 100, 23] });
m('biotrituratore', 'Biotrituratore', 'macchine', '#3a8a4c', [RB(0, 55, 0, 50, 60, 60), K(0, 100, 0, 40, 30, 40, 'P', [180, 0, 0]), ...ruota(-28, 14, -20, 26, 6), ...ruota(28, 14, -20, 26, 6), B(0, 12, 20, 40, 24, 30, 'N')], { parole: 'trituratore rami cippatrice', mis: [60, 75, 115] });
m('idropulitrice', 'Idropulitrice', 'macchine', '#e0a81f', [RB(0, 40, 0, 34, 60, 34), ...ruota(-18, 12, -10, 22, 6), ...ruota(18, 12, -10, 22, 6), C(0, 85, -12, 2.5, 30, 2.5, 'N'), TX(20, 45, 0, 3, 24, 'N')], { parole: 'pulitrice alta pressione karcher', mis: [42, 45, 97] });
m('generatore', 'Generatore', 'macchine', '#e0a81f', [...motore(-6, 20, 0, 1.2), RB(14, 22, 0, 18, 26, 26, 'N'), B(0, 6, 0, 50, 3, 40, 'G'), ...telaio(55, 50, 45, 'N')], { parole: 'gruppo elettrogeno' });
m('compressore', 'Compressore', 'macchine', '#c23a2b', [CX(0, 25, 0, 70, 34, 34), ...motore(10, 50, 0, 0.8), ...ruota(-30, 10, 14, 18, 5), ...ruota(-30, 10, -14, 18, 5), AR(32, 55, 0, 4, 14, 3, 'N')], { parole: 'aria', mis: [70, 56, 65] });
m('betoniera', 'Betoniera', 'macchine', '#e0a81f', [S(0, 80, 10, 60, 60, 70), K(0, 115, 22, 40, 30, 40, 'P', [-35, 0, 0]), B(0, 40, 0, 60, 6, 60, 'G'), ...ruota(-35, 20, 0, 40, 8), ...ruota(35, 20, 0, 40, 8), C(0, 30, -40, 3, 60, 3, 'G', [-30, 0, 0])], { parole: 'mescolatrice cemento', mis: [80, 93, 123] });
m('spaccalegna', 'Spaccalegna', 'macchine', '#c23a2b', [CZ(0, 45, 0, 14, 14, 110, 'G'), B(0, 35, 0, 30, 8, 120), RB(0, 70, -45, 30, 30, 30), ...ruota(-20, 15, -50, 30, 7), ...ruota(20, 15, -50, 30, 7), B(0, 60, 50, 4, 26, 6, 'A')], { parole: 'spacca legna' });
m('atomizzatore', 'Atomizzatore', 'macchine', '#d4572a', [RB(0, 35, 0, 40, 60, 30), C(0, 70, 0, 14, 8, 14, 'N'), CZ(-20, 60, 25, 8, 8, 40, 'N', [-40, 0, 0])], { parole: 'nebulizzatore spalla', mis: [43, 67, 69] });
m('motopompa', 'Motopompa', 'macchine', '#c23a2b', [...motore(0, 18, -4, 1.1), CZ(0, 12, 16, 10, 10, 16, 'G'), C(0, 12, 22, 9, 9, 9, 'N'), ...telaio(45, 44, 45, 'N')], { parole: 'pompa acqua irrigazione' });
m('pompa-immersione', 'Pompa a immersione', 'macchine', '#2b6cb0', [C(0, 18, 0, 16, 36), AR(0, 40, 0, 12, 8, 2, 'N'), TY(0, 3, 0, 2, 30, 'N')], { parole: 'pompa sommersa pozzo' });
m('saldatrice', 'Saldatrice', 'garage', '#2b6cb0', [RB(0, 18, 0, 22, 34, 44), AR(0, 38, 0, 16, 8, 2.5, 'N'), B(0, 22, 22.2, 16, 10, 0.5, 'N')], { parole: 'saldatore inverter' });

// ===== CAMPAGNA E CANTINA =====
m('balla-fieno', 'Balla di fieno', 'campagna', '#d8c27a', [B(0, 20, 0, 90, 40, 45), CX(0, 20, 12, 91, 41, 0.5, 'N'), CX(0, 20, -12, 91, 41, 0.5, 'N')], { parole: 'paglia balla quadra' });
m('rotoballa', 'Rotoballa', 'campagna', '#d8c27a', [CX(0, 70, 0, 120, 140, 140)], { parole: 'balla tonda fieno paglia' });
m('mangiatoia', 'Mangiatoia', 'campagna', '#7a5532', [B(0, 40, 0, 120, 30, 50), ...[[-56, -22], [56, -22], [-56, 22], [56, 22]].map(([x, z]) => B(x, 15, z, 5, 30, 5, 'P'))]);
m('abbeveratoio', 'Abbeveratoio', 'campagna', '#9aa1a8', [B(0, 20, 0, 100, 40, 45, 'P'), B(0, 39, 0, 92, 2, 38, '#6fa3c0')]);
m('conigliera', 'Gabbia / conigliera', 'campagna', '#a8794a', [B(0, 55, 0, 100, 60, 60, 'G'), B(0, 88, 0, 106, 6, 66, 'P'), ...[[-48, -28], [48, -28], [-48, 28], [48, 28]].map(([x, z]) => B(x, 12, z, 5, 25, 5, 'P'))], { parole: 'gabbia animali pollaio' });
m('pollaio', 'Pollaio piccolo', 'campagna', '#a8794a', [B(0, 50, 0, 120, 70, 80), K(0, 100, 0, 135, 30, 95, 'M'), B(-30, 30, 41, 25, 30, 1, 'N')], { mis: [134, 115, 103] });
m('bidone-latte', 'Bidone del latte', 'campagna', '#b9bec4', [C(0, 25, 0, 34, 50, 34, 'A'), K(0, 56, 0, 30, 12, 30, 'A'), C(0, 66, 0, 16, 10, 16, 'A')], { parole: 'bidone alluminio' });
m('torchio', 'Torchio', 'campagna', '#a8794a', [C(0, 40, 0, 60, 60, 60), C(0, 75, 0, 6, 50, 6, 'G'), CX(0, 100, 0, 70, 5, 5, 'G'), B(0, 6, 0, 80, 12, 80, 'L2')], { parole: 'pressa vino uva' });
m('pigiatrice', 'Pigiadiraspatrice', 'campagna', '#c23a2b', [B(0, 65, 0, 80, 30, 50), K(0, 95, 0, 80, 30, 50, 'P', [180, 0, 0]), C(0, 25, 0, 30, 50, 30, 'G')], { parole: 'pigiatrice uva vendemmia' });
m('tino', 'Tino', 'campagna', '#8a5a2e', [C(0, 45, 0, 100, 90, 100), ...[10, 45, 80].map((y) => TY(0, y, 0, 3, 103, 'G'))], { parole: 'tinozza vino' });
m('legna', 'Catasta di legna', 'campagna', '#8a5a2e', [...Array.from({ length: 15 }, (_, i) => CZ(-40 + (i % 5) * 20, 10 + Math.floor(i / 5) * 19, 0, 18, 18, 50, 'P'))], { parole: 'legna da ardere ciocchi', mis: [104, 49, 63] });
m('ceppo', 'Ceppo da spacco', 'campagna', '#8a5a2e', [C(0, 25, 0, 45, 50, 45), C(0, 50.5, 0, 42, 1, 42, '#c9a06a')], { parole: 'ciocco' });
m('pallet', 'Bancale', 'campagna', '#c9a06a', [...[-50, 0, 50].map((x) => B(x, 6, 0, 10, 8, 80, 'L2')), ...Array.from({ length: 7 }, (_, i) => B(0, 11.5, -36 + i * 12, 120, 2.2, 10, 'P'))], { parole: 'pallet epal' });
m('bombola', 'Bombola del gas', 'campagna', '#d4572a', [C(0, 28, 0, 30, 50), S(0, 52, 0, 30, 14, 30), C(0, 62, 0, 4, 8, 4, 'A'), TY(0, 66, 0, 2, 18, 'P')], { parole: 'gpl gas propano' });
m('fusto-metallo', 'Fusto di metallo', 'campagna', '#2b6cb0', [C(0, 44, 0, 58, 88), TY(0, 30, 0, 1.5, 59, 'P2'), TY(0, 60, 0, 1.5, 59, 'P2')], { parole: 'bidone 200 litri olio' });
m('tanica', 'Tanica', 'campagna', '#c23a2b', [RB(0, 18, 0, 34, 36, 17), AR(0, 38, -3, 12, 6, 2.5, 'P'), C(10, 38, 4, 4, 4, 4, 'N')], { parole: 'benzina gasolio taniche' });
m('tanica-acqua', 'Tanica dell\'acqua', 'campagna', '#2b6cb0', [RB(0, 22, 0, 38, 44, 26), C(12, 46, 0, 6, 5, 6, 'N'), AR(-6, 46, 0, 14, 6, 2.5, 'P')], { parole: 'cisternetta acqua', mis: [37, 30, 49] });
m('cisternetta', 'Cisternetta', 'campagna', '#e8e6e0', [B(0, 60, 0, 100, 100, 120, 'T'), B(0, 60, 0, 96, 80, 116, 'B'), B(0, 6, 0, 104, 12, 124, 'G'), ...[-50, 0, 50].map((x) => C(x, 60, 61, 2, 110, 2, 'G'))], { parole: 'ibc serbatoio 1000 litri' });
m('vino-bottiglie', 'Bottiglie di vino', 'campagna', '#2f5a3a', [...Array.from({ length: 6 }, (_, i) => C(-14 + (i % 3) * 8 + 6, 14, (Math.floor(i / 3) - 0.5) * 8, 7.5, 24, 7.5, 'P')), ...Array.from({ length: 6 }, (_, i) => C(-14 + (i % 3) * 8 + 6, 29, (Math.floor(i / 3) - 0.5) * 8, 2.5, 8, 2.5, 'P')), B(0, 10, 0, 28, 20, 18, 'C')], { parole: 'cassa vino' });
m('damigiana', 'Damigiana', 'campagna', '#5c8f5a', [S(0, 22, 0, 45, 44, 45, 'P'), C(0, 49, 0, 8, 14, 8, 'P'), C(0, 10, 0, 47, 20, 47, 'F')], { parole: 'vino olio' });
m('botte', 'Botte', 'campagna', '#8a5a2e', [CZ(0, 32, 0, 64, 64, 90), ...[-30, -12, 12, 30].map((z) => p('tz', 0, 32, z, 66, 66, 1.5, 'G')), B(0, 3, -30, 60, 6, 8, 'L2'), B(0, 3, 30, 60, 6, 8, 'L2')], { parole: 'vino barrique' });
m('cassetta-vendemmia', 'Cassetta da vendemmia', 'campagna', '#3a8a4c', [B(0, 15, 0, 55, 30, 35), B(0, 29, 0, 52, 2, 32, 'N')], { parole: 'cassetta frutta plastica' });
m('sacco-mangime', 'Sacco di mangime', 'campagna', '#d8c27a', [RB(0, 15, 0, 60, 30, 40), B(0, 15, 20.5, 40, 12, 0.5, '#3a8a4c')], { parole: 'sacco crocchette granaglie' });

// ===== GARAGE E OFFICINA =====
m('gomma', 'Gomma auto', 'garage', '#262626', [TX(0, 31, 0, 20, 62, 'P'), CX(0, 31, 0, 18, 38, 38, 'Z')], { parole: 'pneumatico ruota gomme invernali estive' });
m('gomme-pila', 'Pila di 4 gomme', 'garage', '#262626', [...[10, 31, 52, 73].map((y) => TY(0, y, 0, 20, 62, 'P')), C(0, 41, 0, 38, 82, 38, 'Z')], { parole: 'pneumatici treno gomme' });
m('cerchio', 'Cerchio', 'garage', '#b9bec4', [CX(0, 22, 0, 18, 44, 44, 'P'), CX(0, 22, 0, 19, 16, 16, 'G')], { parole: 'cerchione lega' });
m('cric', 'Cric', 'garage', '#c23a2b', [B(0, 6, 0, 25, 6, 60, 'P'), B(0, 14, 20, 10, 10, 12, 'G'), C(0, 10, -45, 2.5, 3, 40, 'G', [90, 0, 0])], { parole: 'sollevatore crick' });
m('cavalletto', 'Cavalletto', 'garage', '#c23a2b', [K(0, 18, 0, 25, 36, 25, 'P'), C(0, 42, 0, 4, 14, 4, 'G')], { parole: 'cavalletti auto', mis: [22, 20, 49] });
m('cassetta-attrezzi', 'Cassetta degli attrezzi', 'garage', '#c23a2b', [RB(0, 11, 0, 46, 22, 22), AR(0, 26, 0, 22, 8, 2.5, 'N'), B(0, 17, 11.5, 46, 1, 0.5, 'N')], { parole: 'valigetta attrezzi cassetta utensili' });
m('carrello-attrezzi', 'Carrello attrezzi', 'garage', '#c23a2b', [B(0, 50, 0, 70, 80, 45), ...Array.from({ length: 5 }, (_, i) => B(0, 20 + i * 15, 23, 64, 0.8, 0.5, 'N')), ...ruota(-30, 7, -18, 12, 4), ...ruota(30, 7, -18, 12, 4), ...ruota(-30, 7, 18, 12, 4), ...ruota(30, 7, 18, 12, 4), CX(0, 95, -25, 60, 3, 3, 'A')], { parole: 'cassettiera officina' });
m('trapano', 'Trapano', 'garage', '#2b6cb0', [RB(0, 18, 0, 6, 10, 20), B(0, 9, -4, 5, 14, 5, 'N'), C(0, 18, 14, 2, 2, 8, 'A', [90, 0, 0]), B(0, 2, -4, 7, 4, 9, 'N')], { parole: 'avvitatore' });
m('smerigliatrice', 'Smerigliatrice', 'garage', '#3a8a4c', [CZ(0, 5, -8, 8, 8, 30), C(0, 5, 10, 13, 2, 13, 'Z'), CX(5, 6, 6, 10, 3, 3, 'N')], { parole: 'flessibile flex mola', mis: [20, 43, 8] });
m('trapano-colonna', 'Trapano a colonna', 'garage', '#3a8a4c', [B(0, 2, 0, 30, 4, 40, 'G'), C(0, 60, -12, 6, 115, 6, 'A'), RB(0, 105, 0, 22, 22, 40), B(0, 55, 4, 26, 3, 26, 'G'), C(0, 88, 10, 3, 12, 3, 'A')], { mis: [28, 47, 117] });
m('mola-banco', 'Mola da banco', 'garage', '#5f646b', [CX(0, 14, 0, 22, 14, 14), TX(-18, 14, 0, 2.5, 18, 'Z'), TX(18, 14, 0, 2.5, 18, 'Z'), B(0, 2, 0, 20, 4, 16, 'G')], { parole: 'smerigliatrice da banco', mis: [39, 22, 23] });
m('morsa', 'Morsa', 'garage', '#2b6cb0', [B(0, 4, 0, 16, 8, 22), B(0, 13, 6, 16, 10, 4), B(0, 13, -6, 16, 10, 4), CZ(0, 9, 16, 2, 2, 14, 'A')], { mis: [20, 34, 18] });
m('estintore', 'Estintore', 'garage', '#c23a2b', [C(0, 25, 0, 16, 50), S(0, 50, 0, 16, 8, 16), B(0, 56, 0, 4, 5, 10, 'N'), CZ(5, 45, 6, 1.5, 1.5, 14, 'N', [40, 0, 0])], { mis: [20, 17, 59] });
m('bombola-saldatura', 'Bombola (ossigeno, argon)', 'garage', '#5f646b', [C(0, 65, 0, 22, 130), S(0, 130, 0, 22, 10, 22), C(0, 138, 0, 5, 8, 5, 'A')], { parole: 'bombola gas tecnico' });
m('scala-alluminio', 'Scala in alluminio', 'garage', '#b9bec4', [B(-20, 100, 0, 4, 200, 6, 'P'), B(20, 100, 0, 4, 200, 6, 'P'), ...Array.from({ length: 7 }, (_, i) => B(0, 20 + i * 27, 0, 36, 3, 4, 'P'))], { parole: 'scala pioli' });
m('scala-libretto', 'Scala a libretto', 'garage', '#b9bec4', [...[-1, 1].map((s) => B(-22, 80, s * 22, 4, 160, 5, 'P', [s * 8, 0, 0])), ...[-1, 1].map((s) => B(22, 80, s * 22, 4, 160, 5, 'P', [s * 8, 0, 0])), ...Array.from({ length: 5 }, (_, i) => B(0, 25 + i * 30, 18 - i * 3, 44, 2.5, 10, 'P')), B(0, 160, 0, 44, 3, 25, 'O')], { parole: 'scaletta sgabello' });
m('cavalletti-legno', 'Cavalletti da lavoro', 'garage', '#a8794a', [B(0, 75, 0, 100, 8, 8), ...[-45, 45].map((x) => B(x, 37, 0, 5, 75, 50, 'P'))], { parole: 'cavalletto falegname', mis: [100, 56, 81] });
m('portapacchi', 'Barre portapacchi', 'garage', '#1e1f22', [B(0, 3, -15, 130, 3, 4), B(0, 3, 15, 130, 3, 4)], { mis: [146, 35, 9] });
m('box-tetto', 'Box da tetto', 'garage', '#1e1f22', [S(0, 20, 0, 80, 40, 190)], { parole: 'baule portabagagli' });
m('batteria-auto', 'Batteria auto', 'garage', '#1e1f22', [B(0, 9, 0, 28, 18, 17), C(-9, 19, 0, 2, 2, 2, 'R'), C(9, 19, 0, 2, 2, 2, 'N')]);
m('caricabatterie', 'Caricabatterie', 'garage', '#e0a81f', [RB(0, 10, 0, 22, 20, 14), AR(0, 22, 0, 14, 6, 2, 'N')], { mis: [25, 18, 24] });
m('prolunga', 'Avvolgicavo / prolunga', 'garage', '#e0a81f', [CX(0, 18, 0, 22, 30, 30), TX(0, 18, 0, 16, 26, 'O'), AR(0, 38, 0, 24, 8, 3, 'N')], { parole: 'cavo elettrico rullo prolunga' });
m('tubo-aria', 'Tubo aria arrotolato', 'garage', '#e0a81f', [TY(0, 2, 0, 2, 36, 'P'), TY(0, 4, 0, 2, 32, 'P'), TY(0, 6, 0, 2, 36, 'P')], { parole: 'tubo compressore spirale', mis: [37, 36, 7] });
m('latta-vernice', 'Latta di vernice', 'garage', '#e8e6e0', [C(0, 11, 0, 20, 22, 20, 'A'), C(0, 11, 0, 20.2, 14, 20.2, 'P'), AR(0, 24, 0, 18, 6, 0.6, 'G')], { parole: 'pittura secchio idropittura' });
m('secchio-muratore', 'Secchio da muratore', 'garage', '#1e1f22', [KT(0, 14, 0, 34, 28, 34), AR(0, 32, 0, 34, 10, 1.5, 'G')], { parole: 'secchio malta' });
m('cariola-muratore', 'Carriola da muratore', 'garage', '#5f646b', [...ruota(0, 20, 52, 38, 9), B(0, 50, 0, 64, 32, 80), CZ(-24, 40, -45, 3.5, 3.5, 70, 'N', [-8, 0, 0]), CZ(24, 40, -45, 3.5, 3.5, 70, 'N', [-8, 0, 0])], { parole: 'carriola cantiere' });

// ===== VEICOLI =====
m('auto', 'Auto', 'veicoli', '#5a6b80', [RB(0, 48, 0, 172, 56, 430), RB(0, 98, -25, 150, 46, 220, 'P'), B(0, 100, -25, 152, 26, 190, '#33404c'), B(0, 100, 86, 140, 26, 6, '#33404c', [-35, 0, 0]), B(0, 100, -136, 140, 24, 6, '#33404c', [30, 0, 0]), B(-60, 52, 216, 30, 10, 2, 'B'), B(60, 52, 216, 30, 10, 2, 'B'), B(-60, 55, -216, 26, 8, 2, 'R'), B(60, 55, -216, 26, 8, 2, 'R'), ...[[-80, -140], [80, -140], [-80, 140], [80, 140]].flatMap(([x, z]) => ruota(x, 32, z, 64, 20))], { parole: 'macchina automobile', mis: [180, 430, 146] });
m('moto', 'Moto', 'veicoli', '#3d4450', [...ruota(0, 32, -70, 64, 12), ...ruota(0, 32, 70, 64, 12), RB(0, 65, 0, 35, 40, 90), RB(0, 88, -25, 28, 10, 60, 'N'), CX(0, 105, 60, 70, 3, 3, 'G'), C(0, 80, 65, 4, 50, 4, 'A', [-20, 0, 0])], { parole: 'motocicletta', mis: [78, 206, 119] });
m('scooter', 'Scooter', 'veicoli', '#c23a2b', [...ruota(0, 20, -60, 40, 10), ...ruota(0, 20, 60, 40, 10), RB(0, 50, -25, 38, 50, 80), B(0, 25, 20, 34, 8, 60, 'N'), RB(0, 70, 55, 30, 70, 20), CX(0, 110, 55, 62, 3, 3, 'G')], { parole: 'motorino vespa', mis: [68, 180, 112] });
m('bicicletta', 'Bicicletta', 'veicoli', '#2f8a4c', [TX(0, 34, -52, 2.5, 68, 'K'), TX(0, 34, 52, 2.5, 68, 'K'), CZ(0, 60, 0, 3, 3, 60, 'P', [-8, 0, 0]), C(0, 50, -18, 3, 40, 3, 'P', [20, 0, 0]), C(0, 70, 40, 3, 50, 3, 'P', [-15, 0, 0]), CZ(0, 34, -30, 2, 2, 40, 'P'), B(0, 76, -28, 10, 4, 22, 'N'), CX(0, 98, 45, 50, 2.5, 2.5, 'G')], { parole: 'bici' });
m('bici-bambino', 'Bici da bambino', 'veicoli', '#d4572a', [TX(0, 20, -30, 2.5, 40, 'K'), TX(0, 20, 30, 2.5, 40, 'K'), CZ(0, 36, 0, 3, 3, 40, 'P'), C(0, 42, 22, 3, 30, 3, 'P', [-15, 0, 0]), B(0, 50, -16, 9, 4, 18, 'N'), CX(0, 58, 26, 40, 2.5, 2.5, 'G'), ...ruota(-14, 8, -32, 14, 3, 'B'), ...ruota(14, 8, -32, 14, 3, 'B')], { parole: 'bicicletta rotelle' });
m('monopattino', 'Monopattino', 'veicoli', '#1e1f22', [...ruota(0, 10, -45, 20, 5), ...ruota(0, 10, 45, 20, 5), B(0, 12, 0, 16, 4, 90), C(0, 60, 45, 4, 100, 4, 'G'), CX(0, 110, 45, 50, 3, 3, 'N')], { parole: 'monopattino elettrico' });
m('passeggino', 'Passeggino', 'veicoli', '#3a3d44', [...[[-22, -30], [22, -30], [-22, 30], [22, 30]].flatMap(([x, z]) => ruota(x, 10, z, 20, 4)), B(0, 55, 0, 44, 40, 50), C(0, 70, -30, 3, 70, 3, 'G', [-25, 0, 0]), CX(0, 100, -45, 46, 3, 3, 'N')], { parole: 'carrozzina' });
m('quad', 'Quad', 'veicoli', '#c23a2b', [...[[-50, -60], [50, -60], [-50, 60], [50, 60]].flatMap(([x, z]) => ruota(x, 25, z, 50, 25)), RB(0, 60, 0, 80, 40, 160), B(0, 85, -20, 30, 12, 60, 'N'), CX(0, 100, 50, 80, 3, 3, 'G')], { parole: 'atv' });
m('trattore', 'Trattore', 'veicoli', '#c23a2b', [...ruota(-75, 70, -80, 140, 40), ...ruota(75, 70, -80, 140, 40), ...ruota(-65, 40, 110, 80, 25), ...ruota(65, 40, 110, 80, 25), RB(0, 90, 60, 70, 70, 150), RB(0, 150, -70, 110, 150, 110, 'T'), B(0, 160, -70, 112, 6, 112), C(20, 170, 120, 8, 60, 8, 'N')], { parole: 'trattore agricolo' });
m('rimorchio', 'Rimorchio', 'veicoli', '#5f646b', [B(0, 55, 0, 140, 40, 220), ...ruota(-75, 25, 0, 50, 15), ...ruota(75, 25, 0, 50, 15), CZ(0, 40, 140, 6, 6, 80)], { parole: 'carrello rimorchio' });
m('carrello-tenda', 'Carrello appendice', 'veicoli', '#e8e6e0', [RB(0, 70, 0, 130, 70, 180), ...ruota(-70, 22, 0, 44, 14), ...ruota(70, 22, 0, 44, 14), CZ(0, 30, 120, 6, 6, 70, 'G')], { parole: 'carrellino bagagli' });

// ===== CASA E PULIZIE =====
m('aspirapolvere-bidone', 'Aspirapolvere a bidone', 'casa', '#e0a81f', [C(0, 28, 0, 36, 56), C(0, 58, 0, 30, 6, 30, 'N'), ...ruota(-16, 5, 10, 10, 3), ...ruota(16, 5, 10, 10, 3), TX(22, 30, 0, 3, 26, 'N'), C(28, 40, 0, 3, 70, 3, 'A')], { parole: 'bidone aspiratutto aspiraliquidi', mis: [49, 45, 74] });
m('aspirapolvere', 'Aspirapolvere', 'casa', '#6b4bb0', [C(0, 60, 0, 4, 110, 4, 'A'), B(0, 3, 6, 26, 6, 18, 'N'), RB(0, 85, -4, 12, 30, 12), B(0, 117, 0, 4, 8, 8, 'N')], { parole: 'scopa elettrica', mis: [26, 30, 110] });
m('robot-aspirapolvere', 'Robot aspirapolvere', 'casa', '#1e1f22', [C(0, 4.5, 0, 34, 9)], { parole: 'roomba' });
m('scopa', 'Scopa', 'casa', '#2b6cb0', [asta(10, 130, 2.5, 'P'), B(0, 6, 0, 28, 8, 6, 'P'), B(0, 2, 0, 28, 4, 5, 'N')], { parole: 'saggina' });
m('scopa-saggina', 'Scopa di saggina', 'casa', '#d8c27a', [asta(30, 130, 3, 'L'), K(0, 15, 0, 30, 32, 8, 'P', [180, 0, 0])], { parole: 'scopa paglia cortile', mis: [31, 7, 131] });
m('scopettone', 'Scopettone da esterno', 'casa', '#1e1f22', [asta(10, 140, 3, 'L'), B(0, 6, 0, 50, 6, 8, 'L'), B(0, 2, 0, 50, 4, 7, 'P')], { parole: 'spazzolone', mis: [50, 7, 140] });
m('paletta', 'Paletta', 'casa', '#3a8a4c', [B(0, 2, 6, 26, 4, 22), C(0, 20, -6, 2.5, 30, 2.5, 'P', [-15, 0, 0])], { parole: 'paletta scopa' });
m('mocio', 'Mocio con secchio', 'casa', '#2b6cb0', [B(0, 15, 0, 40, 30, 28), C(0, 70, 0, 2.5, 120, 2.5, 'A'), S(0, 30, 0, 14, 10, 14, 'B')], { parole: 'lavapavimenti secchio' });
m('secchio', 'Secchio', 'casa', '#2b6cb0', [KT(0, 14, 0, 32, 28, 32), AR(0, 32, 0, 32, 10, 1, 'G')], { parole: 'secchio plastica' });
m('bacinella', 'Bacinella', 'casa', '#3a8a4c', [KT(0, 8, 0, 50, 16, 40)], { parole: 'catino mastello' });
m('stendibiancheria', 'Stendibiancheria', 'casa', '#e8e6e0', [B(0, 1.5, 0, 55, 3, 10), B(0, 90, 0, 55, 180, 3, 'A')], { parole: 'stendino chiuso' });
m('asse-stiro', 'Asse da stiro', 'casa', '#2b6cb0', [B(0, 60, 0, 38, 120, 4), B(0, 60, 2.5, 30, 110, 1, 'A')], { parole: 'asse stiro chiusa' });
m('carta-cucina', 'Rotoli carta da cucina', 'casa', '#eeeeea', [...[-11, 11].map((x) => C(x, 13, 0, 22, 26, 22, 'P')), B(0, 13, 0, 46, 27, 23, 'T')], { parole: 'scottex rotoli carta' });
m('carta-igienica', 'Pacco carta igienica', 'casa', '#eeeeea', [...Array.from({ length: 12 }, (_, i) => C(-15 + (i % 4) * 10, 5 + Math.floor(i / 8) * 10, (Math.floor(i / 4) % 2) * 10 - 5, 10, 10, 10, 'P')), B(0, 10, 0, 42, 21, 22, 'T')], { parole: 'rotoli carta igienica' });
m('acqua-cassa', 'Confezione d\'acqua', 'casa', '#9fd3e8', [...Array.from({ length: 6 }, (_, i) => C(-17 + (i % 3) * 17, 16, (Math.floor(i / 3) - 0.5) * 9, 9, 32, 9, 'T')), ...Array.from({ length: 6 }, (_, i) => C(-17 + (i % 3) * 17, 33, (Math.floor(i / 3) - 0.5) * 9, 3, 3, 3, 'U')), B(0, 16, 0, 52, 33, 19, 'T')], { parole: 'bottiglie acqua minerale' });
m('birra-cassa', 'Cassa di birra', 'casa', '#c23a2b', [B(0, 14, 0, 40, 28, 30), ...Array.from({ length: 6 }, (_, i) => C(-12 + (i % 3) * 12, 32, (Math.floor(i / 3) - 0.5) * 12, 3, 8, 3, '#7a4a1a'))], { parole: 'birre bottiglie' });
m('ventilatore', 'Ventilatore', 'casa', '#eeeeea', [C(0, 2, 0, 30, 4, 30), asta(4, 100, 3, 'P'), CZ(0, 112, 0, 40, 40, 12)], { parole: 'pala' });
m('stufetta', 'Stufetta', 'casa', '#eeeeea', [RB(0, 25, 0, 40, 50, 20)], { parole: 'stufa elettrica termoventilatore radiatore', mis: [36, 22, 51] });
m('stufa-pellet', 'Stufa a pellet', 'casa', '#3a3d44', [RB(0, 50, 0, 50, 100, 50), B(0, 55, 25.5, 30, 30, 1, 'T')], { parole: 'stufa legna' });
m('condizionatore', 'Condizionatore portatile', 'casa', '#eeeeea', [RB(0, 38, 0, 45, 76, 35), CZ(0, 60, -25, 12, 12, 20, 'Z')], { parole: 'climatizzatore pinguino' });
m('deumidificatore', 'Deumidificatore', 'casa', '#eeeeea', [RB(0, 30, 0, 35, 60, 25)]);
m('valigia', 'Valigia', 'casa', '#2b6cb0', [RB(0, 37, 0, 45, 70, 26), C(-13, 80, -5, 2, 20, 2, 'A'), C(13, 80, -5, 2, 20, 2, 'A'), CX(0, 90, -5, 28, 2.5, 2.5, 'N'), ...ruota(-16, 2, -10, 4, 3), ...ruota(16, 2, -10, 4, 3)], { parole: 'trolley bagaglio' });
m('borsone', 'Borsone', 'casa', '#3a3d44', [CX(0, 15, 0, 60, 30, 30), AR(0, 34, 0, 30, 10, 2, 'N')], { parole: 'borsa sacca viaggio' });
m('materasso', 'Materasso', 'casa', '#eeeeea', [RB(0, 95, 0, 160, 190, 20)], { parole: 'materasso in piedi' });
m('tappeto', 'Tappeto arrotolato', 'casa', '#a83a3a', [CX(0, 12, 0, 200, 24, 24)], { parole: 'tappeto' });
m('sedia', 'Sedia', 'casa', '#a8794a', [B(0, 45, 0, 42, 3, 42), ...[[-19, -19], [19, -19], [-19, 19], [19, 19]].map(([x, z]) => B(x, 22, z, 3, 44, 3, 'P')), B(0, 70, -19, 42, 40, 3, 'P')]);
m('sedia-pieghevole', 'Sedia pieghevole', 'casa', '#5f646b', [B(0, 45, 0, 44, 90, 6), B(0, 45, 2, 40, 84, 2, '#2b6cb0')], { parole: 'sedia chiusa' });
m('sdraio', 'Sdraio', 'tempo-libero', '#2b6cb0', [B(0, 55, 0, 60, 110, 8, 'L'), B(0, 55, 2, 52, 100, 2, 'P')], { parole: 'sedia sdraio chiusa' });
m('tavolo-pieghevole', 'Tavolo pieghevole', 'casa', '#eeeeea', [B(0, 60, 0, 120, 120, 6), B(0, 60, 0, 110, 110, 8, 'G')], { parole: 'tavolo campeggio chiuso', mis: [120, 6, 123] });
m('ombrellone', 'Ombrellone', 'tempo-libero', '#d4572a', [asta(0, 220, 4, 'A'), C(0, 160, 0, 22, 120, 22, 'P')], { parole: 'ombrellone chiuso' });
m('gazebo', 'Gazebo (nella sacca)', 'tempo-libero', '#3a3d44', [CX(0, 15, 0, 160, 30, 30)], { parole: 'gazebo pieghevole sacca', mis: [180, 31, 38] });
m('albero-natale', 'Albero di Natale', 'casa', '#3a8a4c', [C(0, 6, 0, 30, 12, 30, 'R'), K(0, 90, 0, 90, 150, 90), K(0, 165, 0, 10, 12, 10, 'Y')], { parole: 'natale' });
m('presepe', 'Presepe', 'casa', '#8a5a2e', [B(0, 2, 0, 80, 4, 50, 'E'), B(0, 25, -15, 50, 40, 20), K(0, 52, -15, 60, 15, 24, 'P')], { parole: 'natale capanna' });
m('lampada', 'Lampada da terra', 'casa', '#eeeeea', [C(0, 1.5, 0, 28, 3, 28, 'G'), asta(3, 150, 2.5, 'G'), K(0, 162, 0, 40, 26, 40, 'P')], { parole: 'piantana' });
m('specchio', 'Specchio', 'casa', '#a8794a', [B(0, 75, 0, 60, 150, 4), B(0, 75, 2.2, 52, 140, 0.5, 'T')]);
m('quadro', 'Quadro', 'casa', '#a8794a', [B(0, 35, 0, 90, 70, 3), B(0, 35, 1.7, 80, 60, 0.5, '#7a9ab8')], { parole: 'cornice dipinto' });
m('televisore', 'Televisore', 'casa', '#1e1f22', [B(0, 40, 0, 110, 65, 6), B(0, 3, 0, 40, 6, 20, 'G')], { parole: 'tv' });
m('materassino', 'Materassino gonfiabile', 'tempo-libero', '#2b6cb0', [RB(0, 10, 0, 40, 20, 30)]);
m('culla', 'Culla', 'casa', '#eeeeea', [B(0, 55, 0, 90, 50, 50), ...[[-43, -23], [43, -23], [-43, 23], [43, 23]].map(([x, z]) => C(x, 40, z, 4, 80, 4, 'P'))], { parole: 'lettino bambino' });
m('seggiolone', 'Seggiolone', 'casa', '#eeeeea', [B(0, 70, 0, 40, 30, 40), ...[[-20, -20], [20, -20], [-20, 20], [20, 20]].map(([x, z]) => C(x, 35, z, 3, 70, 3, 'A')), B(0, 80, 20, 44, 3, 20)]);
m('frigo-portatile', 'Frigo portatile', 'tempo-libero', '#2b6cb0', [RB(0, 20, 0, 50, 36, 32), B(0, 39, 0, 50, 6, 32, 'B'), AR(0, 46, 0, 30, 6, 2.5, 'N')], { parole: 'borsa frigo ghiacciaia' });
m('barbecue', 'Barbecue', 'tempo-libero', '#1e1f22', [S(0, 85, 0, 57, 50, 57), ...[0, 120, 240].map((r) => C(Math.sin(r * Math.PI / 180) * 20, 40, Math.cos(r * Math.PI / 180) * 20, 3, 80, 3, 'G')), C(0, 115, 0, 6, 4, 6, 'N')], { parole: 'griglia kettle', mis: [69, 58, 116] });

// ===== SPORT E TEMPO LIBERO =====
m('sci', 'Sci', 'tempo-libero', '#c23a2b', [B(-4, 85, 0, 7, 170, 3), B(4, 85, 0, 7, 170, 3), C(-12, 65, 0, 1.5, 130, 1.5, 'A'), C(12, 65, 0, 1.5, 130, 1.5, 'A')], { parole: 'sci bastoncini', mis: [32, 9, 170] });
m('snowboard', 'Snowboard', 'tempo-libero', '#2b6cb0', [RB(0, 78, 0, 28, 156, 3)], { mis: [24, 17, 155] });
m('tenda', 'Tenda da campeggio (sacca)', 'tempo-libero', '#3a8a4c', [CX(0, 10, 0, 60, 20, 20)], { parole: 'tenda campeggio', mis: [67, 21, 25] });
m('sacco-pelo', 'Sacco a pelo', 'tempo-libero', '#2b6cb0', [C(0, 22, 0, 24, 44, 24)], { parole: 'sacco a pelo' });
m('canna-pesca', 'Canne da pesca', 'tempo-libero', '#1e1f22', [C(-2, 90, 0, 1.5, 180, 1.5), C(2, 85, 0, 1.5, 170, 1.5), S(-2, 40, 4, 6, 6, 6, 'G')], { parole: 'pesca', mis: [10, 7, 180] });
m('pallone', 'Pallone', 'tempo-libero', '#eeeeea', [S(0, 11, 0, 22, 22, 22)], { parole: 'palla calcio basket' });
m('racchette', 'Racchette', 'tempo-libero', '#e0a81f', [p('tz', 0, 45, 0, 28, 34, 2, 'P'), C(0, 14, 0, 3, 28, 3, 'N')], { parole: 'tennis padel', mis: [28, 5, 62] });
m('canoa', 'Canoa / kayak', 'tempo-libero', '#d4572a', [S(0, 18, 0, 60, 36, 350)], { parole: 'kayak barca' });
m('canotto', 'Canotto (sgonfio)', 'tempo-libero', '#d4572a', [RB(0, 15, 0, 50, 30, 40)], { parole: 'gommone' });
m('tavola-surf', 'Tavola da surf', 'tempo-libero', '#2b6cb0', [S(0, 100, 0, 55, 200, 7)], { parole: 'surf sup', mis: [55, 14, 200] });
m('casco', 'Casco', 'tempo-libero', '#e8e6e0', [S(0, 13, 0, 26, 26, 30), B(0, 13, 13, 18, 8, 4, 'N')], { parole: 'casco moto bici' });
m('pesi', 'Pesi e manubri', 'tempo-libero', '#3a3d44', [CX(0, 6, -10, 35, 3, 3, 'A'), TX(-14, 6, -10, 4, 14, 'P'), TX(14, 6, -10, 4, 14, 'P'), CX(0, 6, 10, 35, 3, 3, 'A'), TX(-14, 6, 10, 4, 14, 'P'), TX(14, 6, 10, 4, 14, 'P')], { parole: 'manubri palestra' });
m('cyclette', 'Cyclette', 'tempo-libero', '#3a3d44', [B(0, 3, 0, 50, 6, 100, 'G'), RB(0, 40, 30, 20, 50, 30), C(0, 70, -10, 4, 50, 4, 'G', [20, 0, 0]), B(0, 95, -18, 24, 6, 28, 'N'), CX(0, 110, 40, 50, 3, 3, 'N'), C(0, 90, 40, 4, 40, 4, 'G')], { parole: 'bici da camera' });

// ===== IMPIANTI E STRUTTURA (di solito non servono nella ricerca) =====
m('pilastro', 'Pilastro', 'struttura', '#b9b4ab', [B(0, 150, 0, 30, 300, 30)]);
m('muro', 'Muro interno', 'struttura', '#cfc9bf', [B(0, 150, 0, 300, 300, 15)], { parole: 'tramezzo parete' });
m('gradini', 'Scala / gradini', 'struttura', '#9c958a', Array.from({ length: 8 }, (_, i) => B(0, (i + 1) * 9.4, -87.5 + i * 25 + 12.5, 90, (i + 1) * 18.75, 25, 'P')), { parole: 'scala muratura' });
m('scala-pioli', 'Scala a pioli', 'struttura', '#b8bcc2', [B(-20, 100, 0, 4, 200, 6, 'P'), B(20, 100, 0, 4, 200, 6, 'P'), ...Array.from({ length: 7 }, (_, i) => B(0, 20 + i * 27, 0, 36, 3, 4, 'P'))], { cerca: true });
m('caldaia', 'Caldaia', 'struttura', '#f2f2f0', [RB(0, 37, 0, 45, 75, 35), B(0, 5, 10, 30, 4, 6, 'Z'), ...[-10, 0, 10].map((x) => C(x, -6, -5, 2, 14, 2, 'A'))], { quota: 120 });
m('boiler', 'Boiler', 'struttura', '#f2f2f0', [C(0, 50, 0, 45, 100, 45), C(-8, -6, 0, 2, 14, 2, 'A'), C(8, -6, 0, 2, 14, 2, 'A')], { quota: 110, parole: 'scaldabagno' });
m('quadro-elettrico', 'Quadro elettrico', 'struttura', '#e7e5df', [B(0, 25, 0, 40, 50, 12), B(0, 25, 6.2, 34, 44, 0.5, 'T')], { quota: 150, parole: 'interruttori salvavita' });
m('contatore', 'Contatore', 'struttura', '#e7e5df', [RB(0, 15, 0, 20, 30, 15), B(0, 18, 7.6, 12, 6, 0.5, 'N')], { quota: 150, parole: 'contatore luce gas acqua' });
m('termosifone', 'Termosifone', 'struttura', '#ecebe7', [...Array.from({ length: 10 }, (_, i) => B(-36 + i * 8, 30, 0, 6, 60, 10, 'P'))], { quota: 15, parole: 'radiatore calorifero', mis: [89, 10, 61] });
m('tubo', 'Tubo / impianto', 'struttura', '#8a9099', [CX(0, 5, 0, 300, 10, 10)], { quota: 250, parole: 'conduttura', mis: [300, 10, 12] });
m('lavatrice', 'Lavatrice', 'casa', '#f4f4f2', [RB(0, 42, 0, 60, 85, 60), CZ(0, 42, 30, 34, 34, 1, '#2a3440'), TZ(0, 42, 30.5, 3, 38, 'Z'), B(0, 78, 30.2, 50, 8, 0.5, 'Z')], { cerca: true });
m('asciugatrice', 'Asciugatrice', 'casa', '#f4f4f2', [RB(0, 42, 0, 60, 85, 60), CZ(0, 42, 30, 36, 36, 1, '#9aa1a8'), B(0, 78, 30.2, 50, 8, 0.5, 'Z')]);
m('frigorifero', 'Frigorifero', 'casa', '#e9e9e7', [RB(0, 90, 0, 60, 180, 65), B(0, 130, 33, 56, 1, 0.5, 'Z'), B(24, 150, 33.5, 2, 30, 2, 'Z'), B(24, 80, 33.5, 2, 40, 2, 'Z')], { cerca: true, parole: 'frigo' });
m('congelatore', 'Congelatore a pozzo', 'casa', '#f0f0ee', [RB(0, 42, 0, 110, 85, 65), B(0, 86, 0, 112, 3, 67, 'Z')], { cerca: true, parole: 'freezer' });
m('lavandino', 'Lavandino', 'struttura', '#dfe3e6', [B(0, 75, 0, 60, 20, 50), ...[[-25, -20], [25, -20], [-25, 20], [25, 20]].map(([x, z]) => C(x, 33, z, 4, 66, 4, 'A')), C(0, 95, -18, 3, 20, 3, 'A'), CZ(0, 104, -12, 3, 3, 14, 'A')], { parole: 'lavello vasca' });
m('generico', 'Altro (blocco)', 'struttura', '#9aa1a9', [B(0, 30, 0, 60, 60, 60)], { cerca: true });

// ---- misure tipiche dai pezzi ----------------------------------------------------------------------------
/** Ingombro (cm) di un pezzo, tenendo conto della sua rotazione. */
function ingombroPezzo(q: Parte): [number, number, number, number, number, number] {
  const [, x, y, z, w, h, d, , rx = 0, ry = 0, rz = 0] = q;
  const hx = w / 2, hy = h / 2, hz = d / 2;
  if (!rx && !ry && !rz) return [x - hx, x + hx, y - hy, y + hy, z - hz, z + hz];
  const [a, b, c] = [rx, ry, rz].map((g) => (g * Math.PI) / 180);
  const out = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    let px = sx * hx, py = sy * hy, pz = sz * hz;
    // ordine XYZ come in three.js (Euler 'XYZ': prima Z, poi Y, poi X applicate al vettore)
    [px, py] = [px * Math.cos(c) - py * Math.sin(c), px * Math.sin(c) + py * Math.cos(c)];
    [px, pz] = [px * Math.cos(b) + pz * Math.sin(b), -px * Math.sin(b) + pz * Math.cos(b)];
    [py, pz] = [py * Math.cos(a) - pz * Math.sin(a), py * Math.sin(a) + pz * Math.cos(a)];
    out[0] = Math.min(out[0], x + px); out[1] = Math.max(out[1], x + px);
    out[2] = Math.min(out[2], y + py); out[3] = Math.max(out[3], y + py);
    out[4] = Math.min(out[4], z + pz); out[5] = Math.max(out[5], z + pz);
  }
  return out as [number, number, number, number, number, number];
}
export function ingombroParti(parti: Parte[]) {
  const t = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const q of parti) {
    const b = ingombroPezzo(q);
    t[0] = Math.min(t[0], b[0]); t[1] = Math.max(t[1], b[1]); t[2] = Math.min(t[2], b[2]);
    t[3] = Math.max(t[3], b[3]); t[4] = Math.min(t[4], b[4]); t[5] = Math.max(t[5], b[5]);
  }
  return { l: Math.round(t[1] - t[0]), h: Math.round(t[3] - t[2]), p: Math.round(t[5] - t[4]) };
}

/** Modelli con la parte di sopra piatta: ci si può appoggiare sopra qualcosa. */
export const PIATTI_SOPRA = new Set(['pallet', 'balla-fieno', 'gomma', 'gomme-pila', 'cassetta-vendemmia', 'sacco-mangime', 'frigo-portatile', 'congelatore', 'lavatrice',
  'asciugatrice', 'frigorifero', 'cisternetta', 'cassetta-attrezzi', 'carrello-attrezzi', 'cavalletti-legno', 'borsone', 'acqua-cassa', 'birra-cassa', 'carta-igienica',
  'carta-cucina', 'tenda', 'generico', 'mangiatoia', 'batteria-auto', 'caricabatterie', 'canotto', 'materassino', 'vino-bottiglie', 'fusto-metallo', 'tino', 'pollaio',
  'conigliera', 'robot-aspirapolvere', 'stufetta', 'deumidificatore', 'gazebo', 'telo-rotolo', 'tappeto', 'legna', 'ceppo', 'fioriera']);

export const CATALOGO: Record<string, Modello> = Object.fromEntries(M.map(({ mis, ...x }) => [x.k, { ...x, ...(mis ? { l: mis[0], p: mis[1], h: mis[2] } : ingombroParti(x.parti)) }]));
export const MODELLI: Modello[] = Object.values(CATALOGO);

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Modelli che corrispondono a un testo (nome o parole in più). */
export function cercaModelli(testo: string, cat?: Categoria) {
  const q = norm(testo.trim());
  return MODELLI.filter((x) => (!cat || x.cat === cat) && (!q || norm(`${x.nome} ${x.parole ?? ''}`).includes(q)));
}

/** Di solito compare nella ricerca? (impianti e struttura no: caldaia, pilastri, muri…) */
export const cercabilePredefinito = (modello?: string) => (modello ? CATALOGO[modello]?.cerca ?? true : true);
/** L'oggetto compare nella ricerca? (scelta dell'utente, altrimenti quella del catalogo) */
export const inRicerca = (o: { cercabile?: boolean; modello?: string }) => o.cercabile ?? cercabilePredefinito(o.modello);
