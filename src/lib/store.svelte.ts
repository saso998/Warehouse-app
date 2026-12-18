import Dexie, { type Table } from 'dexie';
import {
  DIM_MAGAZZINO, TIPI_APERTURA, aColonne, ingombroOggetto, chiaveVano, dimMagazzino, dimMobile, improntaDi, improntaArredo, strutturaDaVecchio, vaniPrevisti,
} from './geometria';
import type {
  Arredo, Backup, Evento, Foto, ID, Magazzino, Mobile, Oggetto, Scatola, TipoMobile, Vano,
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
  arredi!: Table<Arredo, ID>;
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
    this.version(2).stores({ arredi: 'id, magazzinoId' });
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
  arredi: [] as Arredo[],
  ultimoBackup: 0,
  modalitaSemplice: false,
  esempi: false, // gli esempi sono già stati caricati una volta
  rotazioneInvertita: true, // 3D: trascinando a destra la scena gira verso sinistra (come richiesto)
  verticaleInvertita: false, // 3D: verso della rotazione su/giù (separato da quello orizzontale)
  tema: 'auto' as 'auto' | 'chiaro' | 'scuro', // aspetto: segue il telefono, oppure fisso
  persistente: false,
});

export async function carica() {
  try {
    const [g, m, v, s, o, imp, ar] = await Promise.all([
      db.magazzini.toArray(), db.mobili.toArray(), db.vani.toArray(), db.scatole.toArray(),
      db.oggetti.toArray(), db.impostazioni.toArray(), db.arredi.toArray(),
    ]);
    g.sort((a, b) => a.creato - b.creato);
    S.magazzini = g; S.mobili = m; S.vani = v; S.scatole = s; S.oggetti = o; S.arredi = ar;
    const imps = Object.fromEntries(imp.map((x) => [x.k, x.v]));
    S.ultimoBackup = (imps.ultimoBackup as number) ?? 0;
    S.modalitaSemplice = (imps.modalitaSemplice as boolean) ?? false;
    S.esempi = (imps.esempi as boolean) ?? false;
    S.rotazioneInvertita = (imps.rotazioneInvertita as boolean) ?? true;
    S.verticaleInvertita = (imps.verticaleInvertita as boolean) ?? false;
    S.tema = (imps.tema as 'auto' | 'chiaro' | 'scuro') ?? 'auto';
    try {
      // Chiede al browser di non cancellare i dati per liberare spazio
      S.persistente = (await navigator.storage?.persist?.()) ?? false;
    } catch { /* non supportato */ }
    // Dati creati con versioni precedenti dell'app
    for (const gg of S.magazzini.filter((x) => x.ingresso && !x.aperture)) {
      const d = dimMagazzino(gg), lung = gg.ingresso!.lato === 'sotto' || gg.ingresso!.lato === 'sopra' ? d.l : d.p;
      const t = TIPI_APERTURA['porta-metallo'];
      gg.aperture = [{ id: uid(), tipo: 'porta-metallo', lato: gg.ingresso!.lato, pos: Math.max(0, Math.round(gg.ingresso!.pos * lung - t.l / 2)), larghezza: t.l, altezza: t.h, quota: 0 }];
      delete gg.ingresso;
      await db.magazzini.put(plain(gg));
    }
    for (const mm of S.mobili.filter((x) => aColonne(x) && !x.colonne?.length)) {
      mm.colonne = strutturaDaVecchio(mm);
      await db.mobili.put(plain(mm));
    }
    // Vani mancanti (es. "Sopra" ai mobili, aggiunto dopo): si creano
    for (const mm of S.mobili) {
      const es = new Set(S.vani.filter((v) => v.mobileId === mm.id).map(chiaveVano));
      const nuovi: Vano[] = vaniPrevisti(mm).filter((p) => !es.has(chiaveVano(p))).map((p) => ({ ...p, id: uid(), mobileId: mm.id }));
      if (nuovi.length) { await db.vani.bulkPut(nuovi); S.vani.push(...nuovi); }
    }
    // ogni magazzino ha il suo "pavimento" (invisibile): scatole e oggetti si possono mettere a terra
    for (const gg of S.magazzini) await allineaPavimento(gg);
    // Mobili creati prima che esistesse la pianta: diamo loro un posto
    for (const mm of S.mobili.filter((x) => x.tipo !== 'pavimento' && (x.x == null || x.y == null))) {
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

export async function setImpostazione(k: 'ultimoBackup' | 'modalitaSemplice' | 'esempi' | 'rotazioneInvertita' | 'verticaleInvertita' | 'tema', v: number | boolean | string) {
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
  scaffale: 'Scaffale', cassettiera: 'Cassettiera', armadio: 'Armadio', mensola: 'Mensola',
  tavolo: 'Tavolo', pannello: 'Pannello', zona: 'Zona a terra', pavimento: 'Pavimento',
};

export const mag = (id?: ID) => S.magazzini.find((x) => x.id === id);
export const mob = (id?: ID) => S.mobili.find((x) => x.id === id);
export const vano = (id?: ID) => S.vani.find((x) => x.id === id);
export const scat = (id?: ID) => S.scatole.find((x) => x.id === id);
export const ogg = (id?: ID) => S.oggetti.find((x) => x.id === id);

/** Nome di un mobile: quello dato dall'utente, altrimenti il tipo (niente più lettere A, B, C). */
export const nomeMobile = (m: Mobile) => m.nome?.trim() || ETICHETTA_TIPO[m.tipo];
export const nomeScatola = (s: Scatola) => `Scatola ${s.numero}${s.scritta ? ' · ' + s.scritta : ''}`;

/** Mobili veri del magazzino (senza il pavimento). */
export const mobiliDi = (magazzinoId: ID) =>
  S.mobili.filter((m) => m.magazzinoId === magazzinoId && m.tipo !== 'pavimento')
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
export const pavimentoDi = (magazzinoId: ID) => S.mobili.find((m) => m.magazzinoId === magazzinoId && m.tipo === 'pavimento');
/** Vani dove le cose non si dispongono nel 3D ma si elencano (cassetti, pannelli forati). */
export const soloElenco = (vanoId?: ID) => { const v = vano(vanoId); return v?.tipo === 'cassetto' || v?.tipo === 'pannello'; };
export const senzaPosto = () => ({
  scatole: S.scatole.filter((s) => !s.vanoId && !s.dentroScatolaId),
  oggetti: S.oggetti.filter((o) => !o.vanoId && !o.scatolaId),
});

// Ripiani elencati dall'alto verso il basso (come li vedi davanti allo scaffale)
function ordineVano(v: Vano) {
  const base = { cassetto: 0, piano: 100, ripiano: 200, pannello: 300, zona: 400, sopra: 500 }[v.tipo];
  return v.tipo === 'ripiano' ? base - v.indice : base + v.indice;
}

/** Dove si trova, in poche parole (niente "scaffale A, ripiano 3": il posto vero si vede nel 3D). */
export function doveBreve(id: ID): string {
  const magId = magazzinoDi(id);
  if (!magId) return 'Senza posto';
  const parti = [mag(magId)?.nome ?? ''];
  const o = ogg(id);
  const s = o ? scat(o.scatolaId) : scat(id)?.dentroScatolaId ? scat(scat(id)!.dentroScatolaId) : undefined;
  if (s) parti.push(`nella scatola ${s.numero}`);
  const vId = s ? s.vanoId : o ? o.vanoId : scat(id)?.vanoId;
  const v = vano(vId);
  if (v?.tipo === 'cassetto') parti.push('in un cassetto');
  else if (v?.tipo === 'pannello') parti.push('appeso al pannello');
  return parti.filter(Boolean).join(' · ');
}

/** Magazzino in cui si trova un elemento (scatola, oggetto, mobile, vano o elemento d'arredo); undefined se non ha un posto. */
export function magazzinoDi(id?: ID): ID | undefined {
  if (!id) return undefined;
  const m0 = mob(id); if (m0) return m0.magazzinoId;
  const a = S.arredi.find((x) => x.id === id); if (a) return a.magazzinoId;
  const v0 = vano(id); if (v0) return mob(v0.mobileId)?.magazzinoId;
  const o = ogg(id);
  let s = o ? scat(o.scatolaId) : scat(id);
  for (let g = 0; s?.dentroScatolaId && g < 20; g++) s = scat(s.dentroScatolaId);
  const vId = s ? s.vanoId : o?.vanoId;
  return mob(vano(vId)?.mobileId)?.magazzinoId;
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
  await allineaPavimento(g);
  S.rev++;
}
/** Crea (o ridimensiona) il pavimento invisibile del magazzino, grande quanto la stanza. */
async function allineaPavimento(g: Magazzino) {
  const d = dimMagazzino(g);
  const es = pavimentoDi(g.id);
  if (es && es.larghezza === d.l && es.profondita === d.p && es.x === d.l / 2 && es.y === d.p / 2) return;
  const pav: Mobile = plain({ ...(es ?? { id: uid(), magazzinoId: g.id, tipo: 'pavimento', codice: '', nRipiani: 0, nCassetti: 0, creato: Date.now() }),
    larghezza: d.l, profondita: d.p, altezza: 1, x: d.l / 2, y: d.p / 2, rotazione: 0, z: 0 });
  await db.mobili.put(pav); upsert(S.mobili, pav);
  if (!S.vani.some((v) => v.mobileId === pav.id)) {
    const v: Vano = { id: uid(), mobileId: pav.id, tipo: 'zona', indice: 1, nome: 'A terra' };
    await db.vani.put(v); S.vani.push(v);
  }
}

export async function eliminaMagazzino(id: ID) {
  if (mobiliDi(id).length) throw new Error('Il magazzino contiene ancora dei mobili: spostali o eliminali prima.');
  const pav = pavimentoDi(id);
  if (pav) {
    const vs = S.vani.filter((v) => v.mobileId === pav.id);
    if (vs.some((v) => !vanoVuoto(v.id))) throw new Error('A terra ci sono ancora scatole o oggetti: spostali prima.');
    await db.vani.bulkDelete(vs.map((v) => v.id)); vs.forEach((v) => remove(S.vani, v.id));
    await db.mobili.delete(pav.id); remove(S.mobili, pav.id);
  }
  const ar = S.arredi.filter((a) => a.magazzinoId === id);
  await db.arredi.bulkDelete(ar.map((a) => a.id));
  ar.forEach((a) => remove(S.arredi, a.id));
  await db.magazzini.delete(id);
  remove(S.magazzini, id);
  S.rev++;
}

// ---------------------------------------------------------------------------
// Mobili e vani (i vani si generano dai numeri di ripiani/cassetti)
// ---------------------------------------------------------------------------
export const vanoVuoto = (vanoId: ID) =>
  !S.scatole.some((s) => s.vanoId === vanoId) && !S.oggetti.some((o) => o.vanoId === vanoId && !o.scatolaId);

export async function salvaMobile(m: Mobile) {
  m = plain(m);
  if (m.x == null || m.y == null) Object.assign(m, posizioneLibera(m.magazzinoId, m));
  const previsti = vaniPrevisti(m);
  const esistenti = S.vani.filter((v) => v.mobileId === m.id);
  const chiave = chiaveVano;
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
  const usati = new Set(mobiliDi(magazzinoId).map((m) => (m.codice ?? '').toUpperCase()));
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
  const [magazzini, mobili, vani, scatole, oggetti, foto, arredi] = await Promise.all([
    db.magazzini.toArray(), db.mobili.toArray(), db.vani.toArray(), db.scatole.toArray(),
    db.oggetti.toArray(), db.foto.toArray(), db.arredi.toArray(),
  ]);
  return { app: 'magazzini', versione: 1, creato: new Date().toISOString(), magazzini, mobili, vani, scatole, oggetti, arredi, foto };
}

export function validaBackup(x: unknown): Backup {
  const b = x as Backup;
  if (!b || b.app !== 'magazzini' || b.versione !== 1) throw new Error('Questo file non è un backup di questa app.');
  for (const k of ['magazzini', 'mobili', 'vani', 'scatole', 'oggetti', 'foto'] as const)
    if (!Array.isArray(b[k])) throw new Error(`Backup incompleto: manca "${k}".`);
  return b;
}

export async function ripristinaBackup(b: Backup) {
  await db.transaction('rw', [db.magazzini, db.mobili, db.vani, db.scatole, db.oggetti, db.eventi, db.foto, db.arredi], async () => {
    await Promise.all([db.magazzini.clear(), db.mobili.clear(), db.vani.clear(), db.scatole.clear(), db.oggetti.clear(), db.eventi.clear(), db.foto.clear(), db.arredi.clear()]);
    await db.magazzini.bulkPut(b.magazzini); await db.mobili.bulkPut(b.mobili); await db.vani.bulkPut(b.vani);
    await db.scatole.bulkPut(b.scatole); await db.oggetti.bulkPut(b.oggetti);
    await db.foto.bulkPut(b.foto);
    await db.arredi.bulkPut(b.arredi ?? []);
  });
  cacheFoto.clear();
  await carica();
}

// ---------------------------------------------------------------------------
// Geometria per i disegni (pianta e vista frontale). Misure in cm.
// Quando una misura manca si usano valori tipici, così il disegno è sempre leggibile.
// ---------------------------------------------------------------------------
export const DIM_SCATOLA = { l: 40, p: 40, h: 30 };

/** Ingombro sulla pianta, tenendo conto della rotazione. */
export function impronta(m: Mobile) {
  const { l, p } = dimMobile(m);
  return improntaDi(l, p, m.rotazione ?? 0);
}
export { DIM_MAGAZZINO, dimMagazzino, dimMobile, vaniPrevisti };

/** Primo posto libero nella pianta, scorrendo dall'alto a sinistra (con 40 cm di corridoio). */
export function posizioneLibera(magazzinoId: ID, m: Mobile | { id: string; w: number; h: number }): { x: number; y: number } {
  const { l: W, p: D } = dimMagazzino(mag(magazzinoId));
  const f = 'w' in m ? m : impronta(m);
  const altri = [
    ...S.mobili.filter((o) => o.magazzinoId === magazzinoId && o.tipo !== 'pavimento' && o.id !== m.id && o.x != null && o.y != null).map((o) => ({ x: o.x!, y: o.y!, ...impronta(o) })),
    ...S.arredi.filter((a) => a.magazzinoId === magazzinoId && a.id !== m.id).map((a) => ({ x: a.x, y: a.y, ...improntaArredo(a) })),
  ];
  const margine = 40;
  const libera = (x: number, y: number) => altri.every((o) =>
    Math.abs(x - o.x) >= (f.w + o.w) / 2 + margine || Math.abs(y - o.y) >= (f.h + o.h) / 2 + margine);
  for (let y = f.h / 2 + 10; y <= D - f.h / 2; y += 20)
    for (let x = f.w / 2 + 10; x <= W - f.w / 2; x += 20)
      if (libera(x, y)) return { x, y };
  return { x: W / 2, y: D / 2 };
}

export interface BoxDisegno {
  s: Scatola;
  x: number; // cm dal bordo sinistro del vano
  z: number; // cm dal bordo davanti (0 = prima fila)
  y: number; // cm sopra il piano (> 0 se impilata)
  w: number; h: number; d: number;
  fuori: boolean; // sporge dal vano
  dietro: boolean; // non è in prima fila
}
/**
 * Scatole di un vano: quelle con una posizione salvata stanno lì, le altre vanno in prima fila
 * da sinistra; quelle impilate stanno centrate sopra la scatola che le regge.
 */
export function layoutVano(vanoId: ID, larghezzaUtile: number, extra?: Scatola, profonditaUtile = 60): BoxDisegno[] {
  const lista = S.scatole.filter((s) => s.vanoId === vanoId && !s.dentroScatolaId && s.id !== extra?.id);
  if (extra) lista.push(extra);
  const dim = (s: Scatola) => ({ w: s.larghezza || DIM_SCATOLA.l, h: s.altezza || DIM_SCATOLA.h, d: Math.min(s.profondita || DIM_SCATOLA.p, profonditaUtile) });
  const ids = new Set(lista.map((s) => s.id));
  const impilata = (s: Scatola) => !!s.posizione?.sopraId && ids.has(s.posizione.sopraId) && s.posizione.sopraId !== s.id;
  const out = new Map<string, BoxDisegno>();
  const base = lista.filter((s) => !impilata(s));
  const conPos = base.filter((s) => s.posizione?.x != null);
  const senza = base.filter((s) => s.posizione?.x == null).sort((a, b) => a.numero - b.numero);
  for (const s of conPos) {
    const d = dim(s);
    out.set(s.id, { s, ...d, x: s.posizione!.x!, z: Math.max(0, Math.min(profonditaUtile - d.d, s.posizione!.profondita ?? 0)), y: 0, fuori: false, dietro: false });
  }
  // le scatole senza posizione vanno nel primo spazio libero: prima fila, poi più dietro; mai sovrapposte
  const rett = [...out.values()].map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d }));
  const libero = (x: number, z: number, w: number, d: number) => rett.every((r) => x + w <= r.x + 0.5 || r.x + r.w <= x + 0.5 || z + d <= r.z + 0.5 || r.z + r.d <= z + 0.5);
  const primoLibero = (w: number, d: number): [number, number] | null => {
    for (let z = 0; z <= Math.max(0, profonditaUtile - d); z += 5)
      for (let x = 2; x + w <= larghezzaUtile + 0.5; x += 1) if (libero(x, z, w, d)) return [x, z];
    return null;
  };
  const occupati: [number, number][] = [];
  let oltre = Math.max(2, ...rett.map((r) => r.x + r.w + 3));
  for (const s of senza) {
    const d = dim(s);
    const p = primoLibero(d.w, d.d);
    const [x, z] = p ?? [oltre, 0];
    if (!p) oltre += d.w + 3;
    out.set(s.id, { s, ...d, x, z, y: 0, fuori: false, dietro: false });
    rett.push({ x, z, w: d.w, d: d.d });
    occupati.push([x, x + d.w]);
  }
  let cursore = Math.max(2, ...occupati.map(([, b]) => b + 3));
  // pile: ogni scatola sopra quella che la regge (più giri per le pile alte)
  let restanti = lista.filter(impilata);
  for (let giro = 0; giro < 10 && restanti.length; giro++) {
    restanti = restanti.filter((s) => {
      const sotto = out.get(s.posizione!.sopraId!);
      if (!sotto) return true;
      const d = dim(s);
      const dx = s.posizione?.dx ?? 0, dz = s.posizione?.dz ?? 0;
      out.set(s.id, { s, ...d, x: sotto.x + (sotto.w - d.w) / 2 + dx, z: Math.max(0, sotto.z + (sotto.d - d.d) / 2 + dz), y: sotto.y + sotto.h, fuori: false, dietro: false });
      return false;
    });
  }
  for (const s of restanti) { const d = dim(s); out.set(s.id, { s, ...d, x: cursore, z: 0, y: 0, fuori: false, dietro: false }); cursore += d.w + 3; }
  return [...out.values()].map((b) => ({ ...b, fuori: b.x < -0.5 || b.x + b.w > larghezzaUtile + 0.5, dietro: b.z >= 10 }))
    .sort((a, b) => b.z - a.z || a.y - b.y); // prima quelle dietro e in basso (ordine di disegno)
}

/** Oggetti sciolti di un vano con la loro posizione (quelli senza vanno a destra delle scatole). */
export function layoutOggetti(vanoId: ID, larghezzaUtile: number, dopo: number): { o: Oggetto; x: number; z: number }[] {
  let cursore = Math.max(2, dopo + 4);
  return S.oggetti.filter((o) => o.vanoId === vanoId && !o.scatolaId).map((o) => {
    if (o.posizione?.x != null) return { o, x: o.posizione.x, z: o.posizione.profondita ?? 0 };
    const l = ingombroOggetto(o).l;
    const x = Math.min(cursore, Math.max(0, larghezzaUtile - l));
    cursore += l + 4;
    return { o, x, z: 0 };
  });
}

/** Sposta una scatola sul ripiano (o su un ripiano vicino della stessa fila); quelle impilate sopra la seguono. */
export async function posizionaScatola(id: ID, vanoId: ID, pos: { x?: number; profondita?: number; sopraId?: ID; dx?: number; dz?: number }) {
  const s = scat(id); if (!s) return;
  if (pos.sopraId && (pos.sopraId === id || sopraCatena(pos.sopraId).includes(id))) pos = { ...pos, sopraId: undefined };
  const nuova = plain({ ...s, vanoId, dentroScatolaId: undefined, posizione: pos.sopraId ? { sopraId: pos.sopraId, dx: pos.dx ? Math.round(pos.dx) : undefined, dz: pos.dz ? Math.round(pos.dz) : undefined } : { x: Math.round(pos.x ?? 0), profondita: Math.round(pos.profondita ?? 0) }, aggiornato: Date.now() });
  await db.scatole.put(nuova); upsert(S.scatole, nuova);
  // le scatole impilate sopra cambiano vano insieme a questa
  const segui = async (sottoId: ID) => {
    for (const x of S.scatole.filter((q) => q.posizione?.sopraId === sottoId)) {
      if (x.vanoId !== vanoId) { const n = plain({ ...x, vanoId }); await db.scatole.put(n); upsert(S.scatole, n); }
      await segui(x.id);
    }
  };
  await segui(id);
  S.rev++;
}
/** Salva la posizione attuale di più scatole in una volta (senza toccare "aggiornato": non è una modifica dell'utente). */
export async function salvaPosizioni(lista: Scatola[]) {
  const pulite = lista.map((x) => plain(x));
  await db.scatole.bulkPut(pulite);
  for (const n of pulite) upsert(S.scatole, n);
}

type Dove = { vanoId: ID; x: number; profondita: number } | { vanoId: ID; sopraId: ID } | null;
/** Le scatole appoggiate sopra `id` "cadono" nel posto che lei occupava (`vecchia`): così `id` si può portare via da sola. */
export async function togliDallaPila(id: ID, vecchia: Dove) {
  const s = scat(id); if (!s || !vecchia) return [];
  const sopra = S.scatole.filter((q) => q.posizione?.sopraId === id);
  const cadute: ID[] = [];
  let prima: ID | null = null;
  for (const q of sopra) {
    // la prima prende il posto lasciato libero, centrata; le altre (rare) le si appoggiano sopra
    const cx = Math.round('x' in vecchia ? vecchia.x + ((s.larghezza || DIM_SCATOLA.l) - (q.larghezza || DIM_SCATOLA.l)) / 2 : 0);
    const cz = Math.max(0, Math.round('x' in vecchia ? vecchia.profondita + ((s.profondita || DIM_SCATOLA.p) - (q.profondita || DIM_SCATOLA.p)) / 2 : 0));
    const posizione = prima ? { sopraId: prima } : 'sopraId' in vecchia ? { sopraId: vecchia.sopraId } : { x: cx, profondita: cz };
    const n = plain({ ...q, vanoId: vecchia.vanoId, posizione, aggiornato: Date.now() });
    await db.scatole.put(n); upsert(S.scatole, n);
    cadute.push(q.id);
    prima ??= q.id;
  }
  return cadute;
}
/** Sposta una sola scatola: quelle appoggiate sopra restano e cadono nel posto che si libera. */
export async function spostaSoloScatola(id: ID, vanoId: ID, pos: { x?: number; profondita?: number; sopraId?: ID; dx?: number; dz?: number }, vecchia: Dove) {
  const cadute = await togliDallaPila(id, vecchia);
  await posizionaScatola(id, vanoId, pos);
  return cadute;
}
function sopraCatena(id: ID): ID[] {
  const out: ID[] = []; let cur = scat(id), g = 0;
  while (cur?.posizione?.sopraId && g++ < 30) { out.push(cur.posizione.sopraId); cur = scat(cur.posizione.sopraId); }
  return out;
}
export async function posizionaOggetto(id: ID, vanoId: ID, x: number, profondita: number) {
  const o = ogg(id); if (!o) return;
  const n = plain({ ...o, vanoId, scatolaId: undefined, posizione: { x: Math.round(x), profondita: Math.round(profondita) }, aggiornato: Date.now() });
  await db.oggetti.put(n); upsert(S.oggetti, n);
  S.rev++;
}

// ---------------------------------------------------------------------------
// Elementi d'arredo (pilastri, caldaia, auto…): servono solo a riconoscere il posto
// ---------------------------------------------------------------------------
export const arredo = (id?: ID) => S.arredi.find((x) => x.id === id);
export const arrediDi = (magazzinoId: ID) => S.arredi.filter((a) => a.magazzinoId === magazzinoId);

export async function salvaArredo(a: Arredo) {
  a = plain(a);
  await db.arredi.put(a);
  upsert(S.arredi, a);
  S.rev++;
}
export async function eliminaArredo(id: ID) {
  await db.arredi.delete(id);
  remove(S.arredi, id);
  S.rev++;
}

