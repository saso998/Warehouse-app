import type { ID } from './types';

export type Vista =
  | { k: 'cerca' }
  | { k: 'esplora' }
  | { k: 'altro' }
  | { k: 'magazzino'; id: ID; focus?: ID }
  | { k: 'mobile'; id: ID }
  | { k: 'vano'; id: ID }
  | { k: 'scatola'; id: ID }
  | { k: 'oggetto'; id: ID }
  | { k: 'senzaPosto' };

export type Foglio =
  | { k: 'magazzino'; id?: ID }
  | { k: 'mobile'; id?: ID; magazzinoId?: ID; daMondo?: boolean }
  | { k: 'scatola'; id?: ID; vanoId?: ID; dentroScatolaId?: ID; posizione?: { x: number; profondita: number }; daMondo?: boolean }
  | { k: 'oggetto'; id?: ID; vanoId?: ID; scatolaId?: ID; posizione?: { x: number; profondita: number }; daMondo?: boolean }
  | { k: 'sposta'; cosa: 'oggetto' | 'scatola'; id: ID }
  | { k: 'prestito'; id: ID }
  | { k: 'arredo'; id?: ID; magazzinoId?: ID; daMondo?: boolean }
  /** il contenuto di una scatola, aperto sopra il 3D */
  | { k: 'contenuto'; id: ID; inMondo?: boolean };

type Scheda = 'cerca' | 'esplora' | 'altro';

export const nav = $state({
  pila: [{ k: 'cerca' }] as Vista[],
  foglio: null as Foglio | null,
  /** fogli rimasti sotto quello aperto (es. il contenuto della scatola sotto la modifica di un oggetto) */
  sotto: [] as Foglio[],
  /** "taglia e incolla" nel 3D: la scatola (o l'oggetto) tagliata, in attesa di un posto. Resta anche cambiando magazzino. */
  appunti: null as null | { tipo: 'scatola' | 'oggetto'; id: string },
  avviso: '' as string,
  q: '' as string, // testo della ricerca (resta quando si torna indietro)
  /** elemento da selezionare nel mondo 3D (dopo averlo creato da lì) */
  selezione3d: null as null | { id: ID },
  domanda: null as null | { testo: string; si: string; pericolo: boolean; risolvi: (ok: boolean) => void },
});

export const vistaCorrente = () => nav.pila[nav.pila.length - 1];

// ---------------------------------------------------------------------------
// Cronologia del browser: così il tasto "indietro" di Android chiude il foglio
// aperto o torna alla schermata precedente. Ogni voce ricorda la "profondità".
// ---------------------------------------------------------------------------
const profondita = () => nav.pila.length - 1 + (nav.foglio ? 1 : 0);
const dCorrente = (): number => (history.state && typeof history.state.d === 'number' ? history.state.d : 0);
let schedaInAttesa: Scheda | null = null;
let dopo: (() => void) | null = null; // azione da fare quando la cronologia ha finito di tornare indietro
const eseguiDopo = () => { const f = dopo; dopo = null; f?.(); };

function spingi() {
  try { history.pushState({ d: profondita() }, ''); } catch { /* ambiente senza cronologia */ }
}

export function installaIndietro() {
  try { history.replaceState({ d: 0 }, ''); } catch { /* */ }
  addEventListener('popstate', () => {
    if (schedaInAttesa) {
      nav.pila = [{ k: schedaInAttesa }]; nav.foglio = null; nav.sotto = []; schedaInAttesa = null; scrollTo(0, 0);
      return;
    }
    const obiettivo = dCorrente();
    while (profondita() > obiettivo) {
      if (nav.foglio) { nav.foglio = null; nav.sotto = []; } else nav.pila.pop();
    }
    eseguiDopo();
  });
}

function torna(passi: number) {
  if (dCorrente() >= passi) history.go(-passi);
  else { for (let i = 0; i < passi; i++) { if (nav.foglio) { nav.foglio = null; nav.sotto = []; } else if (nav.pila.length > 1) nav.pila.pop(); } eseguiDopo(); }
}

export function vai(v: Vista) { nav.pila.push(v); spingi(); scrollTo(0, 0); }
export function indietro() { torna(1); }
export function apri(f: Foglio) {
  const giaAperto = !!nav.foglio;
  nav.foglio = f;
  if (!giaAperto) spingi();
}
/** Apre un foglio sopra quello attuale: chiudendolo si torna a quello di sotto. */
export function apriSopra(f: Foglio) {
  if (nav.foglio) { nav.sotto.push(nav.foglio); nav.foglio = f; } else apri(f);
}
export function chiudi() {
  if (nav.sotto.length) { nav.foglio = nav.sotto.pop()!; return; }
  if (nav.foglio) torna(1);
}
/** Chiude il foglio e poi apre una nuova schermata (es. il mobile appena creato). */
export function chiudiEVai(v: Vista) { dopo = () => vai(v); if (nav.foglio) torna(1); else eseguiDopo(); }
/** Dopo un'eliminazione: chiude il foglio e torna indietro dalla schermata dell'elemento eliminato. */
export function chiudiETorna() {
  if (nav.sotto.length) { nav.foglio = nav.sotto.pop()!; return; }
  torna(nav.foglio ? 2 : 1);
}

export function scheda(k: Scheda) {
  const d = dCorrente();
  if (d > 0) { schedaInAttesa = k; history.go(-d); }
  else { nav.pila = [{ k }]; nav.foglio = null; nav.sotto = []; scrollTo(0, 0); }
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function avvisa(testo: string) {
  nav.avviso = testo;
  clearTimeout(timer);
  timer = setTimeout(() => (nav.avviso = ''), 2600);
}

/** Finestra di conferma dentro l'app (al posto di confirm(), più leggibile e sempre disponibile). */
export function chiedi(testo: string, si = 'Conferma', pericolo = true): Promise<boolean> {
  return new Promise((risolvi) => {
    nav.domanda = { testo, si, pericolo, risolvi: (ok) => { nav.domanda = null; risolvi(ok); } };
  });
}
