import type { ID } from './types';

export type Vista =
  | { k: 'cerca' }
  | { k: 'esplora' }
  | { k: 'altro' }
  | { k: 'magazzino'; id: ID; focus?: ID };

export type Foglio =
  | { k: 'magazzino'; id?: ID }
  | { k: 'mobile'; id?: ID; magazzinoId?: ID; daMondo?: boolean }
  | { k: 'scatola'; id?: ID; vanoId?: ID; dentroScatolaId?: ID; scritta?: string; posizione?: { x: number; profondita: number } | { sopraId: ID }; daMondo?: boolean; /** si parte dal campo per aggiungere cose dentro */ aggiungi?: boolean }
  | { k: 'oggetto'; id?: ID; vanoId?: ID; scatolaId?: ID; posizione?: { x: number; profondita: number }; daMondo?: boolean }
  /** cosa c'è in un cassetto o su un pannello (lì le cose non si dispongono nel 3D: basta l'elenco) */
  | { k: 'elenco'; vanoId: ID; aggiungi?: boolean };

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
  selezione3d: null as null | { id: ID; sposta?: boolean },
  domanda: null as null | { testo: string; si: string; pericolo: boolean; no: string; risolvi: (ok: boolean) => void },
});

/** La scheda aperta: sa dire se c'è qualcosa di non salvato (vedi Scheda.svelte). */
export const guardia: { attuale: null | { sporca: () => boolean; salva: () => Promise<boolean>; chiedi: () => Promise<boolean> } } = { attuale: null };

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
    // tasto "indietro" con modifiche non salvate: si resta nella scheda e si chiede
    if (nav.foglio && guardia.attuale?.sporca() && !dopo) {
      spingi();
      if (!nav.domanda) void chiudi();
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
export async function apriSopra(f: Foglio) {
  // ciò che si stava cambiando nella scheda sotto si salva prima di aprirne un'altra
  if (guardia.attuale?.sporca() && !(await guardia.attuale.salva())) return;
  if (nav.foglio) { nav.sotto.push(nav.foglio); nav.foglio = f; } else apri(f);
}
export async function chiudi() {
  if (guardia.attuale && !(await guardia.attuale.chiedi())) return;
  guardia.attuale = null;
  if (nav.sotto.length) { nav.foglio = nav.sotto.pop()!; return; }
  if (nav.foglio) torna(1);
}
/** Da fare appena la scheda che si sta chiudendo è chiusa. */
export function alTermine(f: () => void) { dopo = f; }
/** Chiude il foglio e poi apre una nuova schermata (es. il mobile appena creato). */
export function chiudiEVai(v: Vista) { guardia.attuale = null; dopo = () => vai(v); if (nav.foglio) torna(1); else eseguiDopo(); }
/** Dopo un'eliminazione: chiude il foglio e torna indietro dalla schermata dell'elemento eliminato. */
export function chiudiETorna() {
  guardia.attuale = null;
  if (nav.sotto.length) { nav.foglio = nav.sotto.pop()!; return; }
  torna(nav.foglio ? 2 : 1);
}

export function scheda(k: Scheda) {
  const d = dCorrente();
  if (d > 0) { schedaInAttesa = k; history.go(-d); }
  else { nav.pila = [{ k }]; nav.foglio = null; nav.sotto = []; scrollTo(0, 0); }
}

/** Chiude tutti i fogli aperti. */
export function chiudiTutto() { guardia.attuale = null; nav.sotto = []; if (nav.foglio) torna(1); }

/** "Taglia": la scatola o l'oggetto restano in mano finché non si tocca nel 3D dove metterli
 *  (anche in un altro magazzino). Se non si è già nel 3D, si apre il magazzino `magId`. */
export async function tagliaPer(tipo: 'scatola' | 'oggetto', id: ID, magId?: ID) {
  if (guardia.attuale?.sporca() && !(await guardia.attuale.salva())) return;
  nav.appunti = { tipo, id };
  const v = vistaCorrente();
  if (v.k === 'magazzino' || !magId) { chiudiTutto(); return; }
  nav.sotto = [];
  chiudiEVai({ k: 'magazzino', id: magId });
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function avvisa(testo: string) {
  nav.avviso = testo;
  clearTimeout(timer);
  timer = setTimeout(() => (nav.avviso = ''), 2600);
}

/** Finestra di conferma dentro l'app (al posto di confirm(), più leggibile e sempre disponibile). */
export function chiedi(testo: string, si = 'Conferma', pericolo = true, no = 'Annulla'): Promise<boolean> {
  return new Promise((risolvi) => {
    nav.domanda = { testo, si, pericolo, no, risolvi: (ok) => { nav.domanda = null; risolvi(ok); } };
  });
}
