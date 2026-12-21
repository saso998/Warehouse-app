// SOLO ANTEPRIMA (artefatto): copia di sicurezza automatica di ogni magazzino nel database privato dell'artefatto.
// La memoria del telefono di quella pagina può sparire; queste copie no. L'app vera non usa niente di questo file.
// Regole: non si cancella MAI una copia (nemmeno eliminando il magazzino) e si tiene anche la versione di prima.
import { S, db, contenutoMagazzino, ripristinaMagazzino, type ContenutoMagazzino } from './store.svelte';
import { avvisa } from './nav.svelte';
import esempi from './esempi.json';
import type { ID } from './types';

type Versione = { slot: number; n: number; ts: number; mobili: number; scatole: number; oggetti: number; impronta: string };
export type Copia = { id: ID; nome: string; ora: Versione; prima?: Versione };
type Doc = { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>): Promise<void> };
type Archivio = { doc(p: string): Doc; collection(p: string): { limit(n: number): { get(): Promise<{ docs: { id: string; data(): Record<string, unknown> }[] }> } } };
type Claude = { use(n: string): Promise<unknown> };

export const inAnteprima = import.meta.env.MODE === 'anteprima';
export const claude = () => (window as unknown as { claude?: Claude }).claude;
export const copie = $state({ stato: 'attesa' as 'attesa' | 'pronto' | 'errore' | 'assente', ultima: 0, lista: [] as Copia[] });

const DEGLI_ESEMPI = new Set((esempi as { magazzini: { id: string }[] }).magazzini.map((g) => g.id));
const PEZZO = 100_000; // caratteri per documento (il limite è 256 KB)
let arch: Archivio | null = null;
const viste = new Set<ID>(); // magazzini già copiati in questa apertura: la prima volta si conserva la versione che c'era

const entro = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('nessuna risposta')), ms))]);
function impronta(t: string) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${t.length}-${h.toString(36)}`; }

/** Si collega all'archivio e legge le copie che ci sono. false = non raggiungibile. */
export async function collegaCopie(ms = 10_000): Promise<boolean> {
  if (!inAnteprima) return false;
  try {
    if (!claude()?.use) { copie.stato = 'assente'; return false; }
    arch ??= (await entro(claude()!.use('db'), ms)) as Archivio | null;
    if (!arch) { copie.stato = 'assente'; return false; }
    const r = await entro(arch.collection('copie').limit(1000).get(), ms);
    copie.lista = r.docs.map((d) => ({ ...(d.data() as unknown as Copia), id: d.id }));
    copie.stato = 'pronto';
    return true;
  } catch { copie.stato = 'errore'; return false; }
}

async function copia(id: ID) {
  const magazzino = S.magazzini.find((g) => g.id === id);
  if (!magazzino || !arch) return;
  const c = contenutoMagazzino(id);
  const testo = JSON.stringify({ magazzino, ...c });
  const imp = impronta(testo);
  const vecchia = copie.lista.find((x) => x.id === id);
  if (vecchia?.ora.impronta === imp) { viste.add(id); return; }
  // la versione trovata all'apertura si tiene da parte; poi si alternano gli altri due posti
  const prima = vecchia && !viste.has(id) ? vecchia.ora : vecchia?.prima;
  const slot = [0, 1, 2].find((k) => k !== prima?.slot && k !== vecchia?.ora.slot)!;
  const n = Math.ceil(testo.length / PEZZO);
  for (let i = 0; i < n; i++) await arch.doc(`copie-parti/${id}~${slot}~${i}`).set({ t: testo.slice(i * PEZZO, (i + 1) * PEZZO) });
  // l'indice per ultimo: se ci si ferma a metà resta valida la copia di prima
  const nuova: Copia = { id, nome: magazzino.nome, prima,
    ora: { slot, n, ts: Date.now(), mobili: c.mobili.filter((m) => m.tipo !== 'pavimento').length, scatole: c.scatole.length, oggetti: c.oggetti.length, impronta: imp } };
  await arch.doc(`copie/${id}`).set(JSON.parse(JSON.stringify(nuova)));
  viste.add(id);
  copie.lista = [...copie.lista.filter((x) => x.id !== id), nuova];
}

let lavora = false, ancora = false, avvisato = false;
/** Copia i magazzini cambiati (gli esempi no). */
export async function copiaTutto() {
  if (!inAnteprima || !S.pronto || S.errore) return;
  if (lavora) { ancora = true; return; }
  const miei = S.magazzini.filter((g) => !DEGLI_ESEMPI.has(g.id)).map((g) => g.id);
  if (!miei.length) return;
  lavora = true;
  try {
    if (copie.stato !== 'pronto' && !(await collegaCopie())) throw new Error('archivio non raggiungibile');
    for (const id of miei) await copia(id);
    copie.stato = 'pronto'; copie.ultima = Date.now(); avvisato = false;
  } catch {
    if (copie.stato === 'pronto') copie.stato = 'errore';
    if (!avvisato) { avvisato = true; avvisa('Copia di sicurezza non riuscita: fai un backup da Altro'); }
    setTimeout(copiaTutto, 30_000);
  } finally {
    lavora = false;
    if (ancora) { ancora = false; void copiaTutto(); }
  }
}

export async function recupera(c: Copia, quale: 'ora' | 'prima' = 'ora') {
  const v = c[quale];
  if (!v || !arch) throw new Error('Copia non disponibile');
  let testo = '';
  for (let i = 0; i < v.n; i++) {
    const d = await arch.doc(`copie-parti/${c.id}~${v.slot}~${i}`).get();
    if (!d.exists) throw new Error('Copia incompleta');
    testo += (d.data() as { t: string }).t;
  }
  if (impronta(testo) !== v.impronta) throw new Error('Copia incompleta');
  await ripristinaMagazzino(JSON.parse(testo) as ContenutoMagazzino, new Set((await db.foto.toCollection().primaryKeys()) as ID[]));
}
