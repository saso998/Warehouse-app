// Modello dei dati: Magazzino → Mobile → Vano → Scatola → Oggetto
// (vedi il documento di progetto, sezione "Modello dei dati")

export type ID = string;

export type Lato = 'sotto' | 'sopra' | 'sinistra' | 'destra';

export type TipoApertura =
  | 'porta-legno' | 'porta-metallo' | 'porta-vetro' | 'porta-scorrevole'
  | 'saracinesca' | 'basculante' | 'portone'
  | 'finestra' | 'finestra-vasistas' | 'varco';

/** Porta, finestra o saracinesca in un muro perimetrale. */
export interface Apertura {
  id: ID;
  tipo: TipoApertura;
  lato: Lato; // su quale muro (come appare nella pianta)
  pos: number; // cm dall'angolo: da sinistra per i muri sopra/sotto, dall'alto per quelli a sinistra/destra
  larghezza: number; // cm
  altezza: number; // cm
  quota: number; // cm da terra al bordo inferiore (0 per le porte, davanzale per le finestre)
  cardini?: 'sinistra' | 'destra'; // porte a battente, guardando il muro da dentro
}

export interface Magazzino {
  id: ID;
  nome: string;
  larghezza?: number; // cm (da sinistra a destra nella pianta)
  profondita?: number; // cm (dall'alto in basso nella pianta)
  altezza?: number; // cm, altezza del soffitto
  pavimento?: 'cemento' | 'piastrelle' | 'legno' | 'resina' | 'terra battuta';
  colorePavimento?: string;
  coloreMuri?: string;
  materialeMuri?: 'intonaco' | 'mattoni' | 'cemento' | 'pietra' | 'lamiera';
  aperture?: Apertura[];
  ingresso?: { lato: Lato; pos: number }; // vecchio formato (convertito in un'apertura al caricamento)
  note?: string;
  creato: number;
}

/** 'pavimento': mobile invisibile, uno per magazzino, grande quanto la stanza: serve a mettere scatole e oggetti a terra */
export type TipoMobile = 'scaffale' | 'cassettiera' | 'armadio' | 'mensola' | 'tavolo' | 'pannello' | 'zona' | 'pavimento';

/** Mobili "a colonne" (scaffale, cassettiera, armadio, mensola): struttura completa. */
export type TipoElemento = 'ripiano' | 'cassetto';
export interface ElementoColonna {
  tipo: TipoElemento;
  altezza: number; // cm: per un ripiano lo spazio utile sopra il piano, per un cassetto l'altezza del frontale
}
export type Ante = 'nessuna' | 'battente' | 'scorrevole' | 'ribalta';
export interface Colonna {
  larghezza: number; // cm, spazio interno
  ante: Ante;
  elementi: ElementoColonna[]; // dal basso verso l'alto
}

export interface Mobile {
  id: ID;
  magazzinoId: ID;
  tipo: TipoMobile;
  codice: string; // A, B, C… (solo interno: non si mostra più)
  nome?: string; // nome libero, es. "Scaffale degli attrezzi"
  nRipiani: number; // tavolo (1 = solo piano, 2 = piano + ripiano sotto); vecchi mobili
  nCassetti: number; // vecchi mobili (ora si usa `colonne`)
  colonne?: Colonna[]; // struttura dei mobili a colonne, da sinistra a destra
  zoccolo?: number; // cm dal fondo del mobile al primo piano (piedini, ruote, zoccolo)
  cima?: number; // cm di spazio libero sopra l'ultimo ripiano/cassetto (montanti e fianchi continuano fin lì)
  cappello?: boolean; // piano di chiusura in cima (se manca: sì per armadi, cassettiere, librerie; no per gli scaffali metallici aperti)
  spessore?: number; // cm, spessore dei piani
  fianchi?: 'aperti' | 'chiusi';
  schienale?: boolean;
  z?: number; // cm da terra (mensole e pensili appesi al muro)
  // Dimensioni e aspetto: usati dalla mappa 3D nelle fasi successive
  larghezza?: number; // cm
  profondita?: number; // cm
  altezza?: number; // cm
  materiale?: string;
  colore?: string;
  // Posizione nella pianta (cm dall'angolo in alto a sinistra al centro del mobile)
  x?: number;
  y?: number;
  rotazione?: 0 | 90 | 180 | 270; // 0 = il davanti guarda verso il basso della pianta
  note?: string;
  creato: number;
}

export type TipoVano = 'ripiano' | 'cassetto' | 'piano' | 'pannello' | 'zona' | 'sopra';

export interface Vano {
  id: ID;
  mobileId: ID;
  tipo: TipoVano;
  indice: number; // 1, 2, 3… (ripiani dal basso, cassetti dall'alto)
  colonna?: number; // 1, 2… per i mobili con più colonne (assente = 1)
  nome: string; // "3° ripiano", "1° cassetto", "Piano"…
}

export type FormaScatola = 'scatola' | 'cassetta' | 'cilindro' | 'sacco' | 'valigetta';
/* nota: la vecchia forma 'sacco' ora equivale a forma 'scatola' + sacco: true */
/** carta e tela sono per i sacchi (un sacco "di cartone" non esiste) */
export type MaterialeScatola = 'cartone' | 'plastica' | 'plastica trasparente' | 'legno' | 'metallo' | 'carta' | 'tela';

/** Posizione sul ripiano (cm). Senza posizione la scatola va in prima fila, da sinistra. */
export interface PosizioneScatola {
  x?: number; // cm dal bordo sinistro della fila
  profondita?: number; // cm dal bordo davanti (negativa: sporge fuori davanti)
  oltre?: boolean; // messa apposta a sporgere dal dietro di uno scaffale aperto
  rotazione?: 0 | 90;
  sopraId?: ID; // scatola su cui è impilata (allora x e profondità seguono quella sotto)
  dx?: number; // impilata: spostamento (cm) rispetto al centro della scatola sotto, verso destra
  dz?: number; // impilata: spostamento (cm) rispetto al centro della scatola sotto, verso il fondo
}

export interface Scatola {
  id: ID;
  numero: number; // unico per tutti i magazzini
  scritta?: string; // es. "Natale"
  vanoId?: ID; // dove si trova…
  dentroScatolaId?: ID; // …oppure dentro un'altra scatola
  forma: FormaScatola;
  /** è un sacco (di qualunque forma): superficie morbida e ondulata */
  sacco?: boolean;
  materiale: MaterialeScatola;
  colore?: string;
  larghezza?: number; // cm
  profondita?: number;
  altezza?: number;
  categoria?: string;
  note?: string;
  fotoId?: ID;
  posizione?: PosizioneScatola;
  aggiornato: number;
}

export interface Oggetto {
  id: ID;
  nome: string;
  quantita?: number; // facoltativa
  paroleChiave?: string; // sinonimi e parole per la ricerca
  note?: string;
  fotoId?: ID;
  scatolaId?: ID; // dentro una scatola…
  vanoId?: ID; // …oppure direttamente in un vano (cassetto, pannello, zona)
  posizione?: PosizioneScatola; // oggetti sciolti: su un piano (cm) o sopra una scatola/un altro oggetto
  /** forma base nel 3D (se manca: un cubetto di 10 cm) e misure in cm */
  forma?: FormaOggetto;
  misure?: { l: number; p: number; h: number };
  /** è un sacco: nel 3D ha una superficie morbida e ondulata, qualunque sia la forma */
  sacco?: boolean;
  /** modello del catalogo (es. 'tosaerba', 'bicicletta'); se manca è una forma base */
  modello?: string;
  /** cm da terra, per le cose appese al muro (caldaia, quadro elettrico…) */
  quota?: number;
  /** compare nella ricerca? (se manca: sì, tranne impianti e struttura) */
  cercabile?: boolean;
  /** colore nel 3D (se manca: uno a caso, sempre lo stesso per quell'oggetto) */
  colore?: string;
  /** orientamento: girato (asse verticale), coricato in avanti (rotX) o sul fianco (rotZ) */
  rotazione?: 0 | 90 | 180 | 270;
  rotX?: 0 | 90 | 180 | 270;
  rotZ?: 0 | 90 | 180 | 270;
  aggiornato: number;
}
export type FormaOggetto = 'cubo' | 'parallelepipedo' | 'cilindro' | 'sfera' | 'ovale' | 'cono';

export type TipoEvento = 'creato' | 'modificato' | 'spostato' | 'eliminato' | 'prestito' | 'restituito';

export interface Evento {
  id: ID;
  ts: number;
  tipo: TipoEvento;
  cosa: 'magazzino' | 'mobile' | 'scatola' | 'oggetto';
  rifId: ID;
  testo: string;
}

export interface Foto {
  id: ID;
  data: string; // data URL JPEG già ridimensionata
}

/** Vecchi "elementi" (pilastri, caldaia, auto…): ora sono oggetti del catalogo. Restano solo per leggere i backup vecchi. */
export type TipoArredo =
  | 'pilastro' | 'muro' | 'gradini' | 'scala-pioli' | 'caldaia' | 'quadro-elettrico' | 'termosifone'
  | 'lavatrice' | 'frigorifero' | 'congelatore' | 'lavandino' | 'tubo'
  | 'auto' | 'moto' | 'bicicletta' | 'botte' | 'damigiana' | 'generico';

export interface Arredo {
  id: ID;
  magazzinoId: ID;
  tipo: TipoArredo;
  nome?: string;
  x: number; // cm, centro nella pianta
  y: number;
  z?: number; // cm da terra
  larghezza: number;
  profondita: number;
  altezza: number;
  rotazione: 0 | 90 | 180 | 270;
  /** inclinazioni: ribaltato in avanti (asse x) e coricato sul fianco (asse z) */
  rotX?: 0 | 90 | 180 | 270;
  rotZ?: 0 | 90 | 180 | 270;
  colore?: string;
  note?: string;
  creato: number;
}

export interface Backup {
  app: 'magazzini';
  versione: 1;
  creato: string;
  magazzini: Magazzino[];
  mobili: Mobile[];
  vani: Vano[];
  scatole: Scatola[];
  oggetti: Oggetto[];
  arredi?: Arredo[];
  eventi?: Evento[]; // storico (non più usato, ignorato nei backup vecchi)
  foto: Foto[];
}
