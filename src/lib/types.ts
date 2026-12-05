// Modello dei dati: Magazzino → Mobile → Vano → Scatola → Oggetto
// (vedi il documento di progetto, sezione "Modello dei dati")

export type ID = string;

export type Lato = 'sotto' | 'sopra' | 'sinistra' | 'destra';

export interface Magazzino {
  id: ID;
  nome: string;
  larghezza?: number; // cm (da sinistra a destra nella pianta)
  profondita?: number; // cm (dall'alto in basso nella pianta)
  ingresso?: { lato: Lato; pos: number }; // pos = 0..1 lungo il muro
  note?: string;
  creato: number;
}

export type TipoMobile = 'scaffale' | 'cassettiera' | 'armadio' | 'tavolo' | 'pannello' | 'zona';

export interface Mobile {
  id: ID;
  magazzinoId: ID;
  tipo: TipoMobile;
  codice: string; // A, B, C… (mostrato come "Scaffale A")
  nome?: string; // descrizione libera, es. "vicino alla finestra"
  nRipiani: number; // scaffale, armadio, tavolo (1 = solo piano, 2 = piano + ripiano sotto)
  nCassetti: number; // cassettiera, armadio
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

export type TipoVano = 'ripiano' | 'cassetto' | 'piano' | 'pannello' | 'zona';

export interface Vano {
  id: ID;
  mobileId: ID;
  tipo: TipoVano;
  indice: number; // 1, 2, 3… (ripiani dal basso, cassetti dall'alto)
  nome: string; // "3° ripiano", "1° cassetto", "Piano"…
}

export type FormaScatola = 'scatola' | 'cassetta' | 'cilindro' | 'sacco' | 'valigetta';
export type MaterialeScatola = 'cartone' | 'plastica' | 'plastica trasparente' | 'legno' | 'metallo';

/** Posizione fisica sul ripiano: usata dalla vista frontale (fase 3). */
export interface PosizioneScatola {
  x?: number; // cm dal bordo sinistro della fila
  profondita?: number; // cm dal bordo davanti
  rotazione?: 0 | 90;
  sopraId?: ID; // scatola su cui è impilata
}

export interface Scatola {
  id: ID;
  numero: number; // unico per tutti i magazzini
  scritta?: string; // es. "Natale"
  vanoId?: ID; // dove si trova…
  dentroScatolaId?: ID; // …oppure dentro un'altra scatola
  forma: FormaScatola;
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

export interface Prestito {
  a: string; // a chi
  data: string; // YYYY-MM-DD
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
  prestito?: Prestito;
  aggiornato: number;
}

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

export interface Backup {
  app: 'magazzini';
  versione: 1;
  creato: string;
  magazzini: Magazzino[];
  mobili: Mobile[];
  vani: Vano[];
  scatole: Scatola[];
  oggetti: Oggetto[];
  eventi?: Evento[]; // storico (non più usato, ignorato nei backup vecchi)
  foto: Foto[];
}
