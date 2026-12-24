import Dexie, { type Table } from 'dexie';
import { CATALOGO } from './catalogo';
import {
  DIM_MAGAZZINO, TIPI_APERTURA, aColonne, ingombroOggetto, chiaveVano, dimMagazzino, dimMobile, improntaDi, strutturaDaVecchio, vaniPrevisti,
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
  nascondi: true, // 3D: ciò che sta dalla parte di chi guarda sparisce (false = resta trasparente)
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
    S.nascondi = (imps.nascondi as boolean) ?? true;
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
    // Gli "elementi" (pilastri, caldaia, auto…) ora sono oggetti come gli altri, appoggiati a terra
    if (S.arredi.length) {
      const nuovi = S.arredi.map(arredoInOggetto).filter((o): o is Oggetto => !!o);
      await db.oggetti.bulkPut(nuovi); S.oggetti.push(...nuovi);
      await db.arredi.clear(); S.arredi = [];
    }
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

/** Un vecchio "elemento" diventa un oggetto del catalogo a terra, nello stesso punto e con le stesse misure. */
function arredoInOggetto(a: Arredo): Oggetto | null {
  const g = mag(a.magazzinoId), pav = pavimentoDi(a.magazzinoId);
  const v = pav && S.vani.find((x) => x.mobileId === pav.id);
  if (!g || !v) return null;
  const modello = CATALOGO[a.tipo] ? a.tipo : 'generico';
  const o: Oggetto = {
    id: a.id, nome: a.nome?.trim() || CATALOGO[modello].nome, note: a.note, vanoId: v.id, modello,
    misure: { l: a.larghezza, p: a.profondita, h: a.altezza }, colore: a.colore,
    rotazione: a.rotazione || undefined, rotX: a.rotX || undefined, rotZ: a.rotZ || undefined,
    quota: a.z ? a.z : undefined, aggiornato: a.creato,
  };
  const f = ingombroOggetto(o), P = dimMagazzino(g).p;
  o.posizione = { x: Math.round(a.x - f.l / 2), profondita: Math.max(0, Math.round(P - a.y - f.p / 2)) };
  return plain(o);
}

export async function setImpostazione(k: 'ultimoBackup' | 'modalitaSemplice' | 'esempi' | 'rotazioneInvertita' | 'verticaleInvertita' | 'tema' | 'nascondi', v: number | boolean | string) {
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
export const nomeMobile = (m: Mobile) => (m.nome?.trim() ? `${ETICHETTA_TIPO[m.tipo]} · ${m.nome.trim()}` : ETICHETTA_TIPO[m.tipo]);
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

/** Magazzino in cui si trova un elemento (scatola, oggetto, mobile o vano); undefined se non ha un posto. */
export function magazzinoDi(id?: ID): ID | undefined {
  if (!id) return undefined;
  const m0 = mob(id); if (m0) return m0.magazzinoId;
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

/** Tutto ciò che sta in un magazzino: mobili (anche il pavimento), vani, scatole (anche quelle dentro altre) e oggetti. */
export function contenutoMagazzino(id: ID) {
  const mobili = S.mobili.filter((m) => m.magazzinoId === id);
  const idMob = new Set(mobili.map((m) => m.id));
  const vani = S.vani.filter((v) => idMob.has(v.mobileId));
  const idVani = new Set(vani.map((v) => v.id));
  const scatole = S.scatole.filter((x) => !!x.vanoId && idVani.has(x.vanoId));
  const idScat = new Set(scatole.map((x) => x.id));
  const oggetti = S.oggetti.filter((o) => (o.vanoId && idVani.has(o.vanoId)) || (o.scatolaId && idScat.has(o.scatolaId)));
  return { mobili, vani, scatole, oggetti };
}

export type ContenutoMagazzino = { magazzino: Magazzino } & ReturnType<typeof contenutoMagazzino>;
/** Rimette un magazzino da una copia, senza toccare gli altri. Se c'è già, viene sostituito. */
export async function ripristinaMagazzino(c: ContenutoMagazzino, fotoPresenti: Set<ID>) {
  const id = c.magazzino.id, via = contenutoMagazzino(id);
  const tolte = new Set(via.scatole.map((x) => x.id));
  // i numeri delle scatole sono unici: se uno è già usato altrove, si prende il primo libero
  const usati = new Set(S.scatole.filter((x) => !tolte.has(x.id)).map((x) => x.numero));
  for (const x of c.scatole) { let n = x.numero; if (usati.has(n)) { n = 1; while (usati.has(n) || c.scatole.some((y) => y.numero === n)) n++; } x.numero = n; usati.add(n); }
  for (const x of [...c.scatole, ...c.oggetti]) if (x.fotoId && !fotoPresenti.has(x.fotoId)) delete x.fotoId;
  await db.transaction('rw', [db.magazzini, db.mobili, db.vani, db.scatole, db.oggetti], async () => {
    await db.oggetti.bulkDelete(via.oggetti.map((x) => x.id)); await db.scatole.bulkDelete(via.scatole.map((x) => x.id));
    await db.vani.bulkDelete(via.vani.map((x) => x.id)); await db.mobili.bulkDelete(via.mobili.map((x) => x.id));
    await db.magazzini.put(c.magazzino); await db.mobili.bulkPut(c.mobili); await db.vani.bulkPut(c.vani);
    await db.scatole.bulkPut(c.scatole); await db.oggetti.bulkPut(c.oggetti);
  });
  await carica();
}

/** Elimina un magazzino con tutto quello che contiene (mobili, scatole, oggetti e le loro foto). */
export async function eliminaMagazzino(id: ID) {
  const c = contenutoMagazzino(id);
  const foto = [...c.scatole, ...c.oggetti].map((x) => x.fotoId).filter((f): f is ID => !!f);
  await db.transaction('rw', [db.magazzini, db.mobili, db.vani, db.scatole, db.oggetti, db.foto], async () => {
    await db.oggetti.bulkDelete(c.oggetti.map((x) => x.id));
    await db.scatole.bulkDelete(c.scatole.map((x) => x.id));
    await db.vani.bulkDelete(c.vani.map((x) => x.id));
    await db.mobili.bulkDelete(c.mobili.map((x) => x.id));
    await db.foto.bulkDelete(foto);
    await db.magazzini.delete(id);
  });
  const via = (lista: { id: ID }[], tolti: { id: ID }[]) => { const t = new Set(tolti.map((x) => x.id)); for (let k = lista.length - 1; k >= 0; k--) if (t.has(lista[k].id)) lista.splice(k, 1); };
  via(S.oggetti, c.oggetti); via(S.scatole, c.scatole); via(S.vani, c.vani); via(S.mobili, c.mobili);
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
  await togliDallaPila(id, null); // ciò che aveva sopra resta dov'era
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
  await togliDallaPila(id, null); // ciò che aveva sopra resta dov'era
  await salvaOggetto({ ...o, scatolaId: dest.scatolaId, vanoId: dest.scatolaId ? undefined : dest.vanoId, posizione: undefined });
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
  await db.transaction('rw', [db.magazzini, db.mobili, db.vani, db.scatole, db.oggetti, db.eventi, db.foto, db.arredi], async () => {
    await Promise.all([db.magazzini.clear(), db.mobili.clear(), db.vani.clear(), db.scatole.clear(), db.oggetti.clear(), db.eventi.clear(), db.foto.clear(), db.arredi.clear()]);
    await db.magazzini.bulkPut(b.magazzini); await db.mobili.bulkPut(b.mobili); await db.vani.bulkPut(b.vani);
    await db.scatole.bulkPut(b.scatole); await db.oggetti.bulkPut(b.oggetti);
    await db.foto.bulkPut(b.foto);
    await db.arredi.bulkPut(b.arredi ?? []); // backup vecchi: diventano oggetti in carica()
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

/** Oggetti appoggiati a terra (o appesi al muro) di un magazzino, con il loro ingombro nella pianta (centro, cm). */
export function oggettiATerra(magazzinoId: ID) {
  const g = mag(magazzinoId), pav = pavimentoDi(magazzinoId);
  if (!g || !pav) return [];
  const v = S.vani.find((x) => x.mobileId === pav.id);
  if (!v) return [];
  const P = dimMagazzino(g).p;
  return layoutPezzi(v.id, dimMagazzino(g).l, undefined, P).filter((b) => b.o && b.y === (b.o.quota ?? 0))
    .map((b) => ({ o: b.o!, x: b.x + b.w / 2, y: P - b.z - b.d / 2, w: b.w, h: b.d }));
}
/** Primo posto libero nella pianta, scorrendo dall'alto a sinistra (con 40 cm di corridoio). */
export function posizioneLibera(magazzinoId: ID, m: Mobile | { id: string; w: number; h: number }): { x: number; y: number } {
  const { l: W, p: D } = dimMagazzino(mag(magazzinoId));
  const f = 'w' in m ? m : impronta(m);
  const altri = [
    ...S.mobili.filter((o) => o.magazzinoId === magazzinoId && o.tipo !== 'pavimento' && o.id !== m.id && o.x != null && o.y != null).map((o) => ({ x: o.x!, y: o.y!, ...impronta(o) })),
    ...oggettiATerra(magazzinoId).filter((x) => x.o.id !== m.id),
  ];
  const margine = 40;
  const libera = (x: number, y: number) => altri.every((o) =>
    Math.abs(x - o.x) >= (f.w + o.w) / 2 + margine || Math.abs(y - o.y) >= (f.h + o.h) / 2 + margine);
  for (let y = f.h / 2 + 10; y <= D - f.h / 2; y += 20)
    for (let x = f.w / 2 + 10; x <= W - f.w / 2; x += 20)
      if (libera(x, y)) return { x, y };
  return { x: W / 2, y: D / 2 };
}

/** Una cosa appoggiata su un piano: una scatola (s) o un oggetto sciolto (o). */
export interface Pezzo {
  tipo: 'scatola' | 'oggetto';
  id: ID;
  s?: Scatola;
  o?: Oggetto;
  x: number; // cm dal bordo sinistro del vano
  z: number; // cm dal bordo davanti (0 = prima fila)
  y: number; // cm sopra il piano (> 0 se impilata)
  w: number; h: number; d: number;
  fuori: boolean; // sporge dal vano
  dietro: boolean; // non è in prima fila
}
export type BoxDisegno = Pezzo & { s: Scatola };
/** Misure (cm) di una scatola o di un oggetto (com'è girato). */
export function misurePezzo(id: ID): { w: number; h: number; d: number } {
  const s = scat(id);
  if (s) return { w: s.larghezza || DIM_SCATOLA.l, h: s.altezza || DIM_SCATOLA.h, d: s.profondita || DIM_SCATOLA.p };
  const o = ogg(id);
  const g = o ? ingombroOggetto(o) : { l: 10, p: 10, h: 10 };
  return { w: g.l, h: g.h, d: g.p };
}
/** Nome breve per i messaggi: "la scatola 12" / "il trapano". */
export const nomePezzo = (id: ID) => { const s = scat(id); return s ? `la scatola ${s.numero}` : `"${ogg(id)?.nome ?? '?'}"`; };
/** Dove può stare in profondità (cm dal bordo davanti) una cosa profonda `d` su un piano profondo `prof`.
 *  Tra `dentro` e `fondo` non sporge (se è più profonda del piano: contro il fondo, sporge davanti); fino a `min` e `oltre` sporge apposta, col centro sul piano. */
export const limitiZ = (d: number, prof: number) => ({ min: Math.min(-d / 2, prof - d), dentro: Math.min(0, prof - d), fondo: prof - d, oltre: Math.max(prof - d, prof - d / 2) });
/** Ciò che sta appoggiato direttamente sopra `id` (scatole e oggetti). */
/** Quanto (cm) può spostarsi dal centro una cosa larga `b` posata su una larga `a`, toccandola ancora di almeno 3 cm. */
export const sporgenzaMax = (a: number, b: number) => (a + b) / 2 - Math.min(3, a / 2, b / 2);
export const sopraA = (id: ID): (Scatola | Oggetto)[] => [...S.scatole.filter((q) => q.posizione?.sopraId === id), ...S.oggetti.filter((q) => !q.scatolaId && q.posizione?.sopraId === id)];

/**
 * Scatole e oggetti sciolti di un vano. Chi ha una posizione salvata sta lì; gli altri vanno nel primo
 * spazio libero (prima fila, poi più dietro). Le pile possono mescolare scatole e oggetti.
 */
export function layoutPezzi(vanoId: ID, larghezzaUtile: number, extra?: Scatola, profonditaUtile = 60): Pezzo[] {
  const scatole = S.scatole.filter((s) => s.vanoId === vanoId && !s.dentroScatolaId && s.id !== extra?.id);
  if (extra) scatole.push(extra);
  const oggetti = S.oggetti.filter((o) => o.vanoId === vanoId && !o.scatolaId);
  type Voce = { tipo: 'scatola' | 'oggetto'; id: ID; s?: Scatola; o?: Oggetto; pos?: Scatola['posizione']; w: number; h: number; d: number };
  const voci: Voce[] = [
    ...scatole.sort((a, b) => a.numero - b.numero).map((s): Voce => ({ tipo: 'scatola', id: s.id, s, pos: s.posizione, w: s.larghezza || DIM_SCATOLA.l, h: s.altezza || DIM_SCATOLA.h, d: s.profondita || DIM_SCATOLA.p })),
    ...oggetti.map((o): Voce => { const g = ingombroOggetto(o); return { tipo: 'oggetto', id: o.id, o, pos: o.posizione, w: g.l, h: g.h, d: g.p }; }),
  ];
  const ids = new Set(voci.map((v) => v.id));
  const impilata = (v: Voce) => !!v.pos?.sopraId && ids.has(v.pos.sopraId) && v.pos.sopraId !== v.id;
  const out = new Map<string, Pezzo>();
  const metti = (v: Voce, x: number, z: number, y: number) => out.set(v.id, { tipo: v.tipo, id: v.id, s: v.s, o: v.o, w: v.w, h: v.h, d: v.d, x, z, y, fuori: false, dietro: false });
  const base = voci.filter((v) => !impilata(v));
  for (const v of base.filter((q) => q.pos?.x != null)) {
    const l = limitiZ(v.d, profonditaUtile);
    metti(v, v.pos!.x!, Math.max(l.min, Math.min(v.pos!.oltre ? l.oltre : l.fondo, v.pos!.profondita ?? 0)), v.o?.quota ?? 0);
  }
  // chi non ha posizione va nel primo spazio libero: prima fila, poi più dietro; mai sovrapposti
  const rett = [...out.values()].map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d }));
  const libero = (x: number, z: number, w: number, d: number) => rett.every((r) => x + w <= r.x + 0.5 || r.x + r.w <= x + 0.5 || z + d <= r.z + 0.5 || r.z + r.d <= z + 0.5);
  const primoLibero = (w: number, d: number): [number, number] | null => {
    const l = limitiZ(d, profonditaUtile);
    for (let z = l.dentro; z <= l.fondo; z += 5)
      for (let x = 2; x + w <= larghezzaUtile + 0.5; x += 1) if (libero(x, z, w, d)) return [x, z];
    return null;
  };
  let oltre = Math.max(2, ...rett.map((r) => r.x + r.w + 3));
  for (const v of base.filter((q) => q.pos?.x == null)) {
    const p = primoLibero(v.w, v.d);
    // senza posto: dopo tutto ciò che è già sistemato (sporge dal ripiano, si vede che non ci sta)
    if (!p) oltre = Math.max(oltre, ...rett.map((r) => r.x + r.w + 3));
    const [x, z] = p ?? [oltre, limitiZ(v.d, profonditaUtile).dentro];
    if (!p) oltre += v.w + 3;
    metti(v, x, z, v.o?.quota ?? 0);
    rett.push({ x, z, w: v.w, d: v.d });
  }
  // pile: ciascuno sopra chi lo regge (più giri per le pile alte)
  let restanti = voci.filter(impilata);
  for (let giro = 0; giro < 12 && restanti.length; giro++) {
    restanti = restanti.filter((v) => {
      const sotto = out.get(v.pos!.sopraId!);
      if (!sotto) return true;
      // girando o cambiando misure non deve restare per aria: ne tocca sempre almeno un bordo
      const mx = sporgenzaMax(sotto.w, v.w), mz = sporgenzaMax(sotto.d, v.d);
      const dx = Math.max(-mx, Math.min(mx, v.pos?.dx ?? 0)), dz = Math.max(-mz, Math.min(mz, v.pos?.dz ?? 0));
      metti(v, sotto.x + (sotto.w - v.w) / 2 + dx, sotto.z + (sotto.d - v.d) / 2 + dz, sotto.y + sotto.h);
      return false;
    });
  }
  oltre = Math.max(oltre, ...rett.map((r) => r.x + r.w + 3));
  for (const v of restanti) { metti(v, oltre, 0, 0); oltre += v.w + 3; } // pile "rotte" (giro chiuso): in fondo a destra
  return [...out.values()].map((b) => ({ ...b, fuori: b.x < -0.5 || b.x + b.w > larghezzaUtile + 0.5, dietro: b.z >= 10 }))
    .sort((a, b) => b.z - a.z || a.y - b.y); // prima quelli dietro e in basso (ordine di disegno)
}
/** Solo le scatole di un vano (per le viste che disegnano le scatole). */
export const layoutVano = (vanoId: ID, larghezzaUtile: number, extra?: Scatola, profonditaUtile = 60) =>
  layoutPezzi(vanoId, larghezzaUtile, extra, profonditaUtile).filter((b): b is BoxDisegno => !!b.s);
/** Solo gli oggetti sciolti di un vano, con la loro posizione. */
export const layoutOggetti = (vanoId: ID, larghezzaUtile: number) =>
  layoutPezzi(vanoId, larghezzaUtile).filter((b) => !!b.o).map((b) => ({ o: b.o!, x: b.x, z: b.z, y: b.y }));

/** Mette una scatola o un oggetto su un piano (o sopra un'altra cosa); ciò che ha sopra lo segue. */
export async function posizionaPezzo(id: ID, vanoId: ID, pos: { x?: number; profondita?: number; oltre?: boolean; sopraId?: ID; dx?: number; dz?: number }) {
  if (pos.sopraId && (pos.sopraId === id || sopraCatena(pos.sopraId).includes(id))) pos = { ...pos, sopraId: undefined };
  const posizione = pos.sopraId ? { sopraId: pos.sopraId, dx: pos.dx ? Math.round(pos.dx) : undefined, dz: pos.dz ? Math.round(pos.dz) : undefined } : { x: Math.round(pos.x ?? 0), profondita: Math.round(pos.profondita ?? 0), oltre: pos.oltre || undefined };
  const s = scat(id), o = ogg(id);
  if (s) { const n = plain({ ...s, vanoId, dentroScatolaId: undefined, posizione, aggiornato: Date.now() }); await db.scatole.put(n); upsert(S.scatole, n); }
  else if (o) { const n = plain({ ...o, vanoId, scatolaId: undefined, posizione, aggiornato: Date.now() }); await db.oggetti.put(n); upsert(S.oggetti, n); }
  else return;
  // chi è impilato sopra cambia vano insieme
  const segui = async (sottoId: ID, g = 0) => {
    for (const x of sopraA(sottoId)) {
      if (x.vanoId !== vanoId) {
        const n = plain({ ...x, vanoId });
        if ('numero' in x) { await db.scatole.put(n as Scatola); upsert(S.scatole, n as Scatola); } else { await db.oggetti.put(n as Oggetto); upsert(S.oggetti, n as Oggetto); }
      }
      if (g < 30) await segui(x.id, g + 1);
    }
  };
  await segui(id);
  S.rev++;
}

export const posizionaScatola = posizionaPezzo;
/** Salva la posizione attuale di più scatole in una volta (senza toccare "aggiornato": non è una modifica dell'utente). */
export async function salvaPosizioni(lista: Scatola[], oggetti: Oggetto[] = []) {
  const pulite = lista.map((x) => plain(x));
  await db.scatole.bulkPut(pulite);
  for (const n of pulite) upsert(S.scatole, n);
  const po = oggetti.map((x) => plain(x));
  await db.oggetti.bulkPut(po);
  for (const n of po) upsert(S.oggetti, n);
}

type Dove = { vanoId: ID; x: number; profondita: number } | { vanoId: ID; sopraId: ID } | null;
/** Ciò che sta appoggiato sopra `id` "cade" nel posto che lui occupava (`vecchia`): così `id` si può portare via da solo.
 *  Con `vecchia` null (es. finisce in un cassetto) chi stava sopra prende il suo posto com'è. */
export async function togliDallaPila(id: ID, vecchia: Dove) {
  const sopra = sopraA(id);
  if (!sopra.length) return [];
  const me = misurePezzo(id);
  const mio = scat(id)?.posizione ?? ogg(id)?.posizione;
  const vanoMio = scat(id)?.vanoId ?? ogg(id)?.vanoId;
  const dove: Dove = vecchia ?? (mio?.sopraId && vanoMio ? { vanoId: vanoMio, sopraId: mio.sopraId } : vanoMio ? { vanoId: vanoMio, x: mio?.x ?? 0, profondita: mio?.profondita ?? 0 } : null);
  if (!dove) return [];
  const cadute: ID[] = [];
  let prima: ID | null = null;
  for (const q of sopra) {
    // il primo prende il posto lasciato libero, centrato; gli altri (rari) gli si appoggiano sopra
    const lui = misurePezzo(q.id);
    const cx = Math.round('x' in dove ? dove.x + (me.w - lui.w) / 2 : 0);
    const cz = Math.round('x' in dove ? dove.profondita + (me.d - lui.d) / 2 : 0);
    const posizione = prima ? { sopraId: prima } : 'sopraId' in dove ? { sopraId: dove.sopraId } : { x: cx, profondita: cz };
    const n = plain({ ...q, vanoId: dove.vanoId, posizione, aggiornato: Date.now() });
    if ('numero' in q) { await db.scatole.put(n as Scatola); upsert(S.scatole, n as Scatola); } else { await db.oggetti.put(n as Oggetto); upsert(S.oggetti, n as Oggetto); }
    cadute.push(q.id);
    prima ??= q.id;
  }
  return cadute;
}
/** Sposta una sola scatola: quelle appoggiate sopra restano e cadono nel posto che si libera. */
export async function spostaSoloScatola(id: ID, vanoId: ID, pos: { x?: number; profondita?: number; oltre?: boolean; sopraId?: ID; dx?: number; dz?: number }, vecchia: Dove) {
  const cadute = await togliDallaPila(id, vecchia);
  await posizionaPezzo(id, vanoId, pos);
  return cadute;
}
function sopraCatena(id: ID): ID[] {
  const out: ID[] = []; let cur: Scatola | Oggetto | undefined = scat(id) ?? ogg(id), g = 0;
  while (cur?.posizione?.sopraId && g++ < 30) { out.push(cur.posizione.sopraId); cur = scat(cur.posizione.sopraId) ?? ogg(cur.posizione.sopraId); }
  return out;
}
export const posizionaOggetto = (id: ID, vanoId: ID, x: number, profondita: number) => posizionaPezzo(id, vanoId, { x, profondita });

// ---------------------------------------------------------------------------

