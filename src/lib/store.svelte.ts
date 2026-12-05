import Dexie, { type Table } from 'dexie';
import type {
  Backup, Evento, Foto, ID, Magazzino, Mobile, Oggetto, Scatola, TipoMobile, TipoVano, Vano,
} from './types';

// ---------------------------------------------------------------------------
// Database locale (IndexedDB). Tutti i dati restano sul telefono.
// ---------------------------------------------------------------------------
class DB extends Dexie {
  magazzini!: Table<Magazzino, ID>;
  mobili!: Table<Mobile, ID>;
  vani!: Table<Vano, ID>;
  scatole!: Table<Scatola, ID>;
  oggetti!: Table<Oggetto, ID>;
  eventi!: Table<Evento, ID>; // non più usata (lo storico è stato tolto)
  foto!: Table<Foto, ID>;
  impostazioni!: Table<{ k: string; v: unknown }, string>;
  constructor() {
    super('magazzini');
    this.version(1).stores({
      magazzini: 'id',
      mobili: 'id, magazzinoId',
      vani: 'id, mobileId',
      scatole: 'id, &numero, vanoId, dentroScatolaId',
      oggetti: 'id, scatolaId, vanoId',
      eventi: 'id, ts, rifId',
      foto: 'id',
      impostazioni: 'k',
    });
  }
}
export const db = new DB();

// ---------------------------------------------------------------------------
// Stato in memoria (centinaia di elementi: tutto sta comodamente in RAM).
// Le foto restano nel database e si caricano solo quando servono.
// ---------------------------------------------------------------------------
export const S = $state({
  pronto: false,
  errore: '' as string,
  rev: 0, // aumenta a ogni modifica (serve a ricostruire l'indice di ricerca)
  magazzini: [] as Magazzino[],
  mobili: [] as Mobile[],
  vani: [] as Vano[],
  scatole: [] as Scatola[],
  oggetti: [] as Oggetto[],
  ultimoBackup: 0,
  modalitaSemplice: false,
  persistente: false,
});

export async function carica() {
  try {
    const [g, m, v, s, o, imp] = await Promise.all([
      db.magazzini.toArray(), db.mobili.toArray(), db.vani.toArray(), db.scatole.toArray(),
      db.oggetti.toArray(), db.impostazioni.toArray(),
    ]);
    g.sort((a, b) => a.creato - b.creato);
    S.magazzini = g; S.mobili = m; S.vani = v; S.scatole = s; S.oggetti = o;
    const imps = Object.fromEntries(imp.map((x) => [x.k, x.v]));
    S.ultimoBackup = (imps.ultimoBackup as number) ?? 0;
    S.modalitaSemplice = (imps.modalitaSemplice as boolean) ?? false;
    try {
      // Chiede al browser di non cancellare i dati per liberare spazio
      S.persistente = (await navigator.storage?.persist?.()) ?? false;
    } catch { /* non supportato */ }
    // Mobili creati prima che esistesse la pianta: diamo loro un posto
    for (const mm of S.mobili.filter((x) => x.x == null || x.y == null)) {
      const pos = posizioneLibera(mm.magazzinoId, mm);
      mm.x = pos.x; mm.y = pos.y;
      await db.mobili.put(plain(mm));
    }
    S.rev++;
    S.pronto = true;
  } catch (err) {
    S.errore = 'Impossibile aprire il database: ' + (err as Error).message;
  }
}

export async function setImpostazione(k: 'ultimoBackup' | 'modalitaSemplice', v: number | boolean) {
  await db.impostazioni.put({ k, v });
  (S as Record<string, unknown>)[k] = v;
}

// ---------------------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------------------
export const uid = (): ID =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

/** Copia "pulita" (senza proxy di Svelte), necessaria per salvare in IndexedDB. */
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export const ETICHETTA_TIPO: Record<TipoMobile, string> = {
  scaffale: 'Scaffale', cassettiera: 'Cassettiera', armadio: 'Armadio',
  tavolo: 'Tavolo', pannello: 'Pannello', zona: 'Zona',
};

export const mag = (id?: ID) => S.magazzini.find((x) => x.id === id);
export const mob = (id?: ID) => S.mobili.find((x) => x.id === id);
export const vano = (id?: ID) => S.vani.find((x) => x.id === id);
export const scat = (id?: ID) => S.scatole.find((x) => x.id === id);
export const ogg = (id?: ID) => S.oggetti.find((x) => x.id === id);

export const nomeMobile = (m: Mobile) => `${ETICHETTA_TIPO[m.tipo]} ${m.codice}`.trim();
export const nomeScatola = (s: Scatola) => `Scatola ${s.numero}${s.scritta ? ' · ' + s.scritta : ''}`;

export const mobiliDi = (magazzinoId: ID) =>
  S.mobili.filter((m) => m.magazzinoId === magazzinoId)
    .sort((a, b) => a.codice.localeCompare(b.codice, 'it', { numeric: true }));
export const vaniDi = (mobileId: ID) =>
  S.vani.filter((v) => v.mobileId === mobileId).sort((a, b) => ordineVano(a) - ordineVano(b));
export const scatoleIn = (vanoId: ID) =>
  S.scatole.filter((s) => s.vanoId === vanoId && !s.dentroScatolaId).sort((a, b) => a.numero - b.numero);
export const scatoleDentro = (scatolaId: ID) =>
  S.scatole.filter((s) => s.dentroScatolaId === scatolaId).sort((a, b) => a.numero - b.numero);
export const oggettiIn = (where: { scatolaId?: ID; vanoId?: ID }) =>
  S.oggetti.filter((o) => (where.scatolaId ? o.scatolaId === where.scatolaId : !o.scatolaId && o.vanoId === where.vanoId))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
export const senzaPosto = () => ({
  scatole: S.scatole.filter((s) => !s.vanoId && !s.dentroScatolaId),
  oggetti: S.oggetti.filter((o) => !o.vanoId && !o.scatolaId),
});

// Ripiani elencati dall'alto verso il basso (come li vedi davanti allo scaffale)
function ordineVano(v: Vano) {
  const base = { cassetto: 0, piano: 100, ripiano: 200, pannello: 300, zona: 400 }[v.tipo];
  return v.tipo === 'ripiano' ? base - v.indice : base + v.indice;
}

/** Percorso leggibile: ["Magazzino 2", "Scaffale C", "3° ripiano", "Scatola 47"] */
export function percorsoVano(vanoId?: ID): string[] {
  const v = vano(vanoId); if (!v) return ['Senza posto'];
  const m = mob(v.mobileId); const g = mag(m?.magazzinoId);
  return [g?.nome ?? '?', m ? nomeMobile(m) : '?', v.nome];
}
export function percorsoScatola(s: Scatola, depth = 0): string[] {
  if (s.dentroScatolaId && depth < 10) {
    const p = scat(s.dentroScatolaId);
    if (p) return [...percorsoScatola(p, depth + 1), `Scatola ${p.numero}`];
  }
  return percorsoVano(s.vanoId);
}
export function percorsoOggetto(o: Oggetto): string[] {
  if (o.scatolaId) {
    const s = scat(o.scatolaId);
    if (s) return [...percorsoScatola(s), `Scatola ${s.numero}`];
  }
  return percorsoVano(o.vanoId);
}

function upsert<T extends { id: ID }>(arr: T[], obj: T) {
  const i = arr.findIndex((x) => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
}
function remove<T extends { id: ID }>(arr: T[], id: ID) {
  const i = arr.findIndex((x) => x.id === id);
  if (i >= 0) arr.splice(i, 1);
}

// ---------------------------------------------------------------------------
// Magazzini
// ---------------------------------------------------------------------------
export async function salvaMagazzino(g: Magazzino) {
  g = plain(g);
  await db.magazzini.put(g);
  upsert(S.magazzini, g);
  S.rev++;
}

export async function eliminaMagazzino(id: ID) {
  if (mobiliDi(id).length) throw new Error('Il magazzino contiene ancora dei mobili: spostali o eliminali prima.');
  await db.magazzini.delete(id);
  remove(S.magazzini, id);
  S.rev++;
}

// ---------------------------------------------------------------------------
// Mobili e vani (i vani si generano dai numeri di ripiani/cassetti)
// ---------------------------------------------------------------------------
export function vaniPrevisti(m: Mobile): { tipo: TipoVano; indice: number; nome: string }[] {
  const out: { tipo: TipoVano; indice: number; nome: string }[] = [];
  const rip = (n: number) => { for (let i = 1; i <= n; i++) out.push({ tipo: 'ripiano', indice: i, nome: `${i}° ripiano` }); };
  const cas = (n: number) => { for (let i = 1; i <= n; i++) out.push({ tipo: 'cassetto', indice: i, nome: `${i}° cassetto` }); };
  switch (m.tipo) {
    case 'scaffale': rip(Math.max(1, m.nRipiani)); break;
    case 'cassettiera': cas(Math.max(1, m.nCassetti)); break;
    case 'armadio': rip(m.nRipiani); cas(m.nCassetti); if (!m.nRipiani && !m.nCassetti) rip(1); break;
    case 'tavolo':
      out.push({ tipo: 'piano', indice: 1, nome: 'Piano' });
      if (m.nRipiani >= 2) out.push({ tipo: 'piano', indice: 2, nome: 'Ripiano sotto' });
      break;
    case 'pannello': out.push({ tipo: 'pannello', indice: 1, nome: 'Pannello' }); break;
    case 'zona': out.push({ tipo: 'zona', indice: 1, nome: 'Zona' }); break;
  }
  return out;
}

export const vanoVuoto = (vanoId: ID) =>
  !S.scatole.some((s) => s.vanoId === vanoId) && !S.oggetti.some((o) => o.vanoId === vanoId && !o.scatolaId);

export async function salvaMobile(m: Mobile) {
  m = plain(m);
  if (m.x == null || m.y == null) Object.assign(m, posizioneLibera(m.magazzinoId, m));
  const previsti = vaniPrevisti(m);
  const esistenti = S.vani.filter((v) => v.mobileId === m.id);
  const chiave = (v: { tipo: TipoVano; indice: number }) => `${v.tipo}:${v.indice}`;
  const prevKeys = new Set(previsti.map(chiave));
  const daTogliere = esistenti.filter((v) => !prevKeys.has(chiave(v)));
  const pieno = daTogliere.find((v) => !vanoVuoto(v.id));
  if (pieno) throw new Error(`Il ${pieno.nome} non è vuoto: sposta prima il suo contenuto.`);
  const esKeys = new Set(esistenti.map(chiave));
  const daAggiungere: Vano[] = previsti.filter((p) => !esKeys.has(chiave(p))).map((p) => ({ ...p, id: uid(), mobileId: m.id }));
  // aggiorna i nomi (es. tavolo "Piano"/"Ripiano sotto")
  const daRinominare = esistenti.filter((v) => prevKeys.has(chiave(v))).map((v) => ({ ...plain(v), nome: previsti.find((p) => chiave(p) === chiave(v))!.nome }));

  await db.transaction('rw', db.mobili, db.vani, async () => {
    await db.mobili.put(m);
    await db.vani.bulkDelete(daTogliere.map((v) => v.id));
    await db.vani.bulkPut([...daAggiungere, ...daRinominare]);
  });
  upsert(S.mobili, m);
  daTogliere.forEach((v) => remove(S.vani, v.id));
  [...daAggiungere, ...daRinominare].forEach((v) => upsert(S.vani, v));
  S.rev++;
}

export async function eliminaMobile(id: ID) {
  const vs = S.vani.filter((v) => v.mobileId === id);
  if (vs.some((v) => !vanoVuoto(v.id))) throw new Error('Il mobile contiene ancora scatole o oggetti: spostali prima.');
  await db.transaction('rw', db.mobili, db.vani, async () => {
    await db.mobili.delete(id);
    await db.vani.bulkDelete(vs.map((v) => v.id));
  });
  remove(S.mobili, id);
  vs.forEach((v) => remove(S.vani, v.id));
  S.rev++;
}

/** Prossimo codice libero: A, B, C… Z, AA… */
export function prossimoCodice(magazzinoId: ID) {
  const usati = new Set(mobiliDi(magazzinoId).map((m) => m.codice.toUpperCase()));
  for (let i = 0; i < 702; i++) {
    const c = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    if (!usati.has(c)) return c;
  }
  return '';
}

// ---------------------------------------------------------------------------
// Scatole
// ---------------------------------------------------------------------------
/** Primo numero libero (le scatole sono numerate in modo unico in tutti i magazzini). */
export function primoNumeroLibero() {
  const usati = new Set(S.scatole.map((s) => s.numero));
  let n = 1; while (usati.has(n)) n++;
  return n;
}

export async function salvaScatola(s: Scatola) {
  const doppia = S.scatole.find((x) => x.numero === s.numero && x.id !== s.id);
  if (doppia) throw new Error(`Esiste già la scatola ${s.numero}${doppia.scritta ? ' (' + doppia.scritta + ')' : ''}.`);
  if (!Number.isInteger(s.numero) || s.numero < 1) throw new Error('Il numero deve essere un intero positivo.');
  s = plain({ ...s, aggiornato: Date.now() });
  await db.scatole.put(s);
  upsert(S.scatole, s);
  S.rev++;
}

/** Vero se `candidataId` è la scatola stessa o sta dentro di lei (evita cicli). */
export function contieneScatola(scatolaId: ID, candidataId: ID): boolean {
  let cur = scat(candidataId); let guard = 0;
  while (cur && guard++ < 50) {
    if (cur.id === scatolaId) return true;
    cur = scat(cur.dentroScatolaId);
  }
  return false;
}

export async function spostaScatola(id: ID, dest: { vanoId?: ID; dentroScatolaId?: ID }) {
  const s = scat(id); if (!s) return;
  if (dest.dentroScatolaId && contieneScatola(id, dest.dentroScatolaId)) throw new Error('Una scatola non può stare dentro sé stessa.');
  const parent = scat(dest.dentroScatolaId);
  await salvaScatolaEFigli({ ...s, vanoId: parent ? parent.vanoId : dest.vanoId, dentroScatolaId: dest.dentroScatolaId, posizione: undefined });
}

export async function eliminaScatola(id: ID) {
  if (S.oggetti.some((o) => o.scatolaId === id) || S.scatole.some((x) => x.dentroScatolaId === id))
    throw new Error('La scatola non è vuota: sposta o elimina prima il contenuto.');
  const s = scat(id);
  await db.scatole.delete(id);
  if (s?.fotoId) await db.foto.delete(s.fotoId);
  remove(S.scatole, id);
  S.rev++;
}

// Le scatole dentro altre scatole seguono il vano del contenitore
async function allineaVanoFigli(scatolaId: ID) {
  const s = scat(scatolaId); if (!s) return;
  for (const f of scatoleDentro(scatolaId)) {
    if (f.vanoId !== s.vanoId) {
      const nf = plain({ ...f, vanoId: s.vanoId });
      await db.scatole.put(nf); upsert(S.scatole, nf);
    }
    await allineaVanoFigli(f.id);
  }
}
export async function salvaScatolaEFigli(s: Scatola) {
  await salvaScatola(s);
  await allineaVanoFigli(s.id);
}

// ---------------------------------------------------------------------------
// Oggetti
// ---------------------------------------------------------------------------
export async function salvaOggetto(o: Oggetto) {
  o = plain({ ...o, aggiornato: Date.now() });
  if (!o.nome.trim()) throw new Error('Serve almeno il nome.');
  await db.oggetti.put(o);
  upsert(S.oggetti, o);
  S.rev++;
}

export async function spostaOggetto(id: ID, dest: { vanoId?: ID; scatolaId?: ID }) {
  const o = ogg(id); if (!o) return;
  await salvaOggetto({ ...o, scatolaId: dest.scatolaId, vanoId: dest.scatolaId ? undefined : dest.vanoId });
}

export async function eliminaOggetto(id: ID) {
  const o = ogg(id);
  await db.oggetti.delete(id);
  if (o?.fotoId) await db.foto.delete(o.fotoId);
  remove(S.oggetti, id);
  S.rev++;
}

// ---------------------------------------------------------------------------
// Foto: ridimensionate a max 1024 px e compresse in JPEG prima di salvarle
// ---------------------------------------------------------------------------
const cacheFoto = new Map<ID, string>();

export async function salvaFotoDaFile(file: File): Promise<ID> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Immagine non leggibile')); i.src = url;
    });
    const max = 1024, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.75);
    const id = uid();
    await db.foto.put({ id, data });
    cacheFoto.set(id, data);
    return id;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function leggiFoto(id?: ID): Promise<string | undefined> {
  if (!id) return undefined;
  if (cacheFoto.has(id)) return cacheFoto.get(id);
  const f = await db.foto.get(id);
  if (f) cacheFoto.set(id, f.data);
  return f?.data;
}

export async function eliminaFoto(id?: ID) {
  if (!id) return;
  cacheFoto.delete(id);
  await db.foto.delete(id);
}

// ---------------------------------------------------------------------------
// Backup su file
// ---------------------------------------------------------------------------
export async function creaBackup(): Promise<Backup> {
  const [magazzini, mobili, vani, scatole, oggetti, foto] = await Promise.all([
    db.magazzini.toArray(), db.mobili.toArray(), db.vani.toArray(), db.scatole.toArray(),
    db.oggetti.toArray(), db.foto.toArray(),
  ]);
  return { app: 'magazzini', versione: 1, creato: new Date().toISOString(), magazzini, mobili, vani, scatole, oggetti, foto };
}

export function validaBackup(x: unknown): Backup {
  const b = x as Backup;
  if (!b || b.app !== 'magazzini' || b.versione !== 1) throw new Error('Questo file non è un backup di questa app.');
  for (const k of ['magazzini', 'mobili', 'vani', 'scatole', 'oggetti', 'foto'] as const)
    if (!Array.isArray(b[k])) throw new Error(`Backup incompleto: manca "${k}".`);
  return b;
}

export async function ripristinaBackup(b: Backup) {
  await db.transaction('rw', [db.magazzini, db.mobili, db.vani, db.scatole, db.oggetti, db.eventi, db.foto], async () => {
    await Promise.all([db.magazzini.clear(), db.mobili.clear(), db.vani.clear(), db.scatole.clear(), db.oggetti.clear(), db.eventi.clear(), db.foto.clear()]);
    await db.magazzini.bulkPut(b.magazzini); await db.mobili.bulkPut(b.mobili); await db.vani.bulkPut(b.vani);
    await db.scatole.bulkPut(b.scatole); await db.oggetti.bulkPut(b.oggetti);
    await db.foto.bulkPut(b.foto);
  });
  cacheFoto.clear();
  await carica();
}

// ---------------------------------------------------------------------------
// Geometria per i disegni (pianta e vista frontale). Misure in cm.
// Quando una misura manca si usano valori tipici, così il disegno è sempre leggibile.
// ---------------------------------------------------------------------------
export const DIM_MAGAZZINO = { larghezza: 1000, profondita: 800 };
const DIM_TIPO: Record<TipoMobile, { l: number; p: number; h: number }> = {
  scaffale: { l: 120, p: 50, h: 200 },
  cassettiera: { l: 60, p: 50, h: 100 },
  armadio: { l: 120, p: 60, h: 200 },
  tavolo: { l: 150, p: 75, h: 80 },
  pannello: { l: 120, p: 10, h: 100 },
  zona: { l: 150, p: 150, h: 60 },
};
export const DIM_SCATOLA = { l: 40, p: 40, h: 30 };

export function dimMagazzino(g?: Magazzino) {
  return { l: g?.larghezza || DIM_MAGAZZINO.larghezza, p: g?.profondita || DIM_MAGAZZINO.profondita };
}
export function dimMobile(m: Pick<Mobile, 'tipo' | 'larghezza' | 'profondita' | 'altezza'>) {
  const d = DIM_TIPO[m.tipo];
  return { l: m.larghezza || d.l, p: m.profondita || d.p, h: m.altezza || d.h };
}
/** Ingombro sulla pianta, tenendo conto della rotazione. */
export function impronta(m: Mobile) {
  const { l, p } = dimMobile(m);
  const r = m.rotazione ?? 0;
  return r === 90 || r === 270 ? { w: p, h: l } : { w: l, h: p };
}

/** Primo posto libero nella pianta, scorrendo dall'alto a sinistra (con 40 cm di corridoio). */
export function posizioneLibera(magazzinoId: ID, m: Mobile): { x: number; y: number } {
  const { l: W, p: D } = dimMagazzino(mag(magazzinoId));
  const f = impronta(m);
  const altri = S.mobili.filter((o) => o.magazzinoId === magazzinoId && o.id !== m.id && o.x != null && o.y != null);
  const margine = 40;
  const libera = (x: number, y: number) => altri.every((o) => {
    const g = impronta(o);
    return Math.abs(x - o.x!) >= (f.w + g.w) / 2 + margine || Math.abs(y - o.y!) >= (f.h + g.h) / 2 + margine;
  });
  for (let y = f.h / 2 + 10; y <= D - f.h / 2; y += 20)
    for (let x = f.w / 2 + 10; x <= W - f.w / 2; x += 20)
      if (libera(x, y)) return { x, y };
  return { x: W / 2, y: D / 2 };
}

export interface BoxDisegno { s: Scatola; x: number; w: number; h: number; fuori: boolean }
/** Scatole di un vano disposte da sinistra a destra (posizione salvata, oppure in ordine di numero). */
export function layoutVano(vanoId: ID, larghezzaUtile: number, extra?: Scatola): BoxDisegno[] {
  const lista = S.scatole.filter((s) => s.vanoId === vanoId && !s.dentroScatolaId && s.id !== extra?.id);
  if (extra) lista.push(extra);
  lista.sort((a, b) => (a.posizione?.x ?? 1e9) - (b.posizione?.x ?? 1e9) || a.numero - b.numero);
  const out: BoxDisegno[] = [];
  let cursore = 4;
  for (const s of lista) {
    const w = s.larghezza || DIM_SCATOLA.l, h = s.altezza || DIM_SCATOLA.h;
    const x = s.posizione?.x ?? cursore;
    out.push({ s, x, w, h, fuori: x + w > larghezzaUtile });
    cursore = Math.max(cursore, x + w + 3);
  }
  return out;
}
